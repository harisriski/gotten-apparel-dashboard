import { NextResponse } from 'next/server';
import getDb from '@/lib/db';
import { requireSuperadmin } from '@/lib/auth';
import { requireAuthUser, computeEventTotals } from '@/lib/bazaar';

export async function GET(request) {
    try {
        const { errorResponse } = requireAuthUser(request);
        if (errorResponse) return errorResponse;

        const db = getDb();
        const { searchParams } = new URL(request.url);
        const eventId = parseInt(searchParams.get('id'), 10);

        if (!eventId) {
            const rawEvents = db.prepare(`
                SELECT * FROM bazaar_events
                ORDER BY CASE WHEN status = 'active' THEN 0 ELSE 1 END, id DESC
            `).all();

            const events = rawEvents.map((ev) => ({
                ...ev,
                summary: computeEventTotals(db, ev.id),
            }));

            return NextResponse.json({ events }, { headers: { 'Cache-Control': 'no-store' } });
        }

        const event = db.prepare('SELECT * FROM bazaar_events WHERE id = ?').get(eventId);
        if (!event) {
            return NextResponse.json({ error: 'Event Bazaar tidak ditemukan.' }, { status: 404 });
        }

        const summary = computeEventTotals(db, eventId);

        const rawItems = db.prepare(`
            SELECT
                bi.*,
                COALESCE((SELECT SUM(bs.qty) FROM bazaar_sales bs WHERE bs.item_id = bi.id), 0) AS sold_qty,
                COALESCE((SELECT SUM(bs.total_amount) FROM bazaar_sales bs WHERE bs.item_id = bi.id), 0) AS sold_amount,
                COALESCE((SELECT SUM(CASE WHEN bs.payment_method = 'cash' THEN bs.total_amount ELSE 0 END) FROM bazaar_sales bs WHERE bs.item_id = bi.id), 0) AS cash_sold_amount,
                COALESCE((SELECT SUM(CASE WHEN bs.payment_method = 'transfer' THEN bs.total_amount ELSE 0 END) FROM bazaar_sales bs WHERE bs.item_id = bi.id), 0) AS transfer_sold_amount
            FROM bazaar_items bi
            WHERE bi.event_id = ?
            ORDER BY bi.id ASC
        `).all(eventId);

        const items = rawItems.map((it) => {
            const initialQty = Number(it.initial_qty) || 0;
            const price = Number(it.price) || 0;
            const soldQty = Number(it.sold_qty) || 0;
            return {
                ...it,
                initial_qty: initialQty,
                price,
                potential: initialQty * price,
                sold_qty: soldQty,
                remaining_qty: Math.max(0, initialQty - soldQty),
                sold_amount: Number(it.sold_amount) || 0,
                cash_sold_amount: Number(it.cash_sold_amount) || 0,
                transfer_sold_amount: Number(it.transfer_sold_amount) || 0,
            };
        });

        const sales = db.prepare(`
            SELECT bs.*, bi.name AS item_name
            FROM bazaar_sales bs
            LEFT JOIN bazaar_items bi ON bs.item_id = bi.id
            WHERE bs.event_id = ?
            ORDER BY bs.date DESC, bs.id DESC
        `).all(eventId);

        const expenses = db.prepare(`
            SELECT * FROM bazaar_expenses
            WHERE event_id = ?
            ORDER BY date DESC, id DESC
        `).all(eventId);

        // Build daily recap grouped by date DESC
        const dailyMap = new Map();
        const ensureDaily = (d) => {
            if (!dailyMap.has(d)) {
                dailyMap.set(d, {
                    date: d,
                    soldQty: 0,
                    cashSales: 0,
                    transferSales: 0,
                    totalSales: 0,
                    totalExpenses: 0,
                    netDaily: 0,
                });
            }
            return dailyMap.get(d);
        };

        for (const s of sales) {
            const d = ensureDaily(s.date);
            const amt = Number(s.total_amount) || 0;
            d.soldQty += Number(s.qty) || 0;
            d.totalSales += amt;
            if (s.payment_method === 'cash') d.cashSales += amt;
            else d.transferSales += amt;
        }
        for (const e of expenses) {
            const d = ensureDaily(e.date);
            d.totalExpenses += Number(e.amount) || 0;
        }

        const dailySummary = Array.from(dailyMap.values())
            .map((d) => ({ ...d, netDaily: d.totalSales - d.totalExpenses }))
            .sort((a, b) => b.date.localeCompare(a.date));

        const settings = db.prepare('SELECT starting_date FROM expense_settings WHERE id = 1').get();
        const startingDate = settings?.starting_date || '1970-01-01';

        return NextResponse.json({
            event,
            summary,
            items,
            sales,
            expenses,
            dailySummary,
            startingDate,
        }, { headers: { 'Cache-Control': 'no-store' } });
    } catch (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}

export async function POST(request) {
    try {
        const { user, errorResponse } = requireSuperadmin(request);
        if (errorResponse) return errorResponse;

        const db = getDb();
        const body = await request.json();
        const name = String(body.name || '').trim();
        const startDate = String(body.start_date || new Date().toISOString().split('T')[0]).trim();
        const endDate = String(body.end_date || '').trim();
        const location = String(body.location || '').trim();
        const notes = String(body.notes || '').trim();

        if (!name) {
            return NextResponse.json({ error: 'Nama event wajib diisi.' }, { status: 400 });
        }

        const res = db.prepare(`
            INSERT INTO bazaar_events (name, start_date, end_date, location, notes, status, created_by)
            VALUES (?, ?, ?, ?, ?, 'active', ?)
        `).run(name, startDate, endDate, location, notes, user.display_name || user.username);

        const created = db.prepare('SELECT * FROM bazaar_events WHERE id = ?').get(res.lastInsertRowid);
        return NextResponse.json(created, { status: 201 });
    } catch (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}

export async function PUT(request) {
    try {
        const { errorResponse } = requireSuperadmin(request);
        if (errorResponse) return errorResponse;

        const db = getDb();
        const body = await request.json();
        const id = parseInt(body.id, 10);
        if (!id) {
            return NextResponse.json({ error: 'ID event tidak valid.' }, { status: 400 });
        }

        const existing = db.prepare('SELECT * FROM bazaar_events WHERE id = ?').get(id);
        if (!existing) {
            return NextResponse.json({ error: 'Event Bazaar tidak ditemukan.' }, { status: 404 });
        }

        // Reopen action: revert event back to active and delete linked Biaya transfer row
        if (body.action === 'reopen') {
            if (existing.status === 'active') {
                return NextResponse.json({ error: 'Event sudah dalam status aktif.' }, { status: 400 });
            }

            const runReopenTx = db.transaction(() => {
                if (existing.transfer_id) {
                    db.prepare('DELETE FROM expense_transfers WHERE id = ?').run(existing.transfer_id);
                }
                db.prepare(`
                    UPDATE bazaar_events
                    SET status = 'active', settled_cash = 0, settled_bank = 0,
                        settled_date = '', settlement_note = '', transfer_id = NULL,
                        updated_at = datetime('now')
                    WHERE id = ?
                `).run(id);
            });
            runReopenTx();

            const updated = db.prepare('SELECT * FROM bazaar_events WHERE id = ?').get(id);
            return NextResponse.json(updated);
        }

        // Settlement action: close outside OR deposit/update net result in Cash/Bank balances
        if (body.action === 'settle') {
            const mode = body.mode; // 'cash_bank' | 'outside'
            const settledDate = String(body.date || new Date().toISOString().split('T')[0]).trim();
            const settlementNote = String(body.note || '').trim();

            if (mode === 'outside') {
                if (!settlementNote) {
                    return NextResponse.json(
                        { error: 'Catatan penutupan wajib diisi saat memilih tutup di luar kas.' },
                        { status: 400 }
                    );
                }

                const runOutsideTx = db.transaction(() => {
                    if (existing.transfer_id) {
                        db.prepare('DELETE FROM expense_transfers WHERE id = ?').run(existing.transfer_id);
                    }
                    db.prepare(`
                        UPDATE bazaar_events
                        SET status = 'closed_outside', settled_cash = 0, settled_bank = 0,
                            settled_date = ?, settlement_note = ?, transfer_id = NULL,
                            updated_at = datetime('now')
                        WHERE id = ?
                    `).run(settledDate, settlementNote, id);
                });
                runOutsideTx();

                const updated = db.prepare('SELECT * FROM bazaar_events WHERE id = ?').get(id);
                return NextResponse.json(updated);
            }

            if (mode === 'cash_bank') {
                const summary = computeEventTotals(db, id);
                if (summary.netProfit <= 0) {
                    return NextResponse.json(
                        { error: 'Hasil bersih event ≤ Rp 0 sehingga tidak dapat disetor ke saldo Cash/Bank.' },
                        { status: 400 }
                    );
                }

                const cashAmt = parseInt(body.cash_amount, 10) || 0;
                const bankAmt = parseInt(body.bank_amount, 10) || 0;
                if (cashAmt < 0 || bankAmt < 0 || (cashAmt + bankAmt) <= 0) {
                    return NextResponse.json(
                        { error: 'Masukkan nominal Cash dan/atau Bank lebih dari Rp 0.' },
                        { status: 400 }
                    );
                }
                if ((cashAmt + bankAmt) > summary.netProfit) {
                    return NextResponse.json(
                        { error: `Total setor (Rp ${(cashAmt + bankAmt).toLocaleString('id-ID')}) melebihi Hasil Bersih Event (Rp ${summary.netProfit.toLocaleString('id-ID')}).` },
                        { status: 400 }
                    );
                }

                const settings = db.prepare('SELECT starting_date FROM expense_settings WHERE id = 1').get();
                const startingDate = settings?.starting_date || '1970-01-01';
                if (settledDate < startingDate) {
                    return NextResponse.json(
                        { error: `Tanggal setor tidak boleh sebelum tanggal mulai saldo (${startingDate}).` },
                        { status: 400 }
                    );
                }

                const transferNote = `Hasil Bazaar: ${existing.name}${settlementNote ? ` — ${settlementNote}` : ''}`;

                const runSettleTx = db.transaction(() => {
                    let transferId = existing.transfer_id ? Number(existing.transfer_id) : null;
                    const existingTransfer = transferId
                        ? db.prepare('SELECT id FROM expense_transfers WHERE id = ?').get(transferId)
                        : null;

                    if (existingTransfer) {
                        db.prepare(`
                            UPDATE expense_transfers
                            SET date = ?, bank_delta = ?, cash_delta = ?, note = ?
                            WHERE id = ?
                        `).run(settledDate, bankAmt, cashAmt, transferNote, transferId);
                    } else {
                        const trRes = db.prepare(`
                            INSERT INTO expense_transfers (date, type, bank_delta, cash_delta, note)
                            VALUES (?, 'bazaar_income', ?, ?, ?)
                        `).run(settledDate, bankAmt, cashAmt, transferNote);
                        transferId = trRes.lastInsertRowid;
                    }

                    db.prepare(`
                        UPDATE bazaar_events
                        SET status = 'settled', settled_cash = ?, settled_bank = ?,
                            settled_date = ?, settlement_note = ?, transfer_id = ?, updated_at = datetime('now')
                        WHERE id = ?
                    `).run(cashAmt, bankAmt, settledDate, settlementNote, transferId, id);
                });
                runSettleTx();

                const updated = db.prepare('SELECT * FROM bazaar_events WHERE id = ?').get(id);
                return NextResponse.json(updated);
            }

            return NextResponse.json({ error: 'Mode penutupan event tidak valid.' }, { status: 400 });
        }

        // Standard metadata update (allowed in any status; syncs transfer note if settled)
        const name = String(body.name || '').trim();
        if (!name) {
            return NextResponse.json({ error: 'Nama event wajib diisi.' }, { status: 400 });
        }

        const runUpdateTx = db.transaction(() => {
            db.prepare(`
                UPDATE bazaar_events
                SET name = ?, start_date = ?, end_date = ?, location = ?, notes = ?, updated_at = datetime('now')
                WHERE id = ?
            `).run(
                name,
                String(body.start_date || '').trim(),
                String(body.end_date || '').trim(),
                String(body.location || '').trim(),
                String(body.notes || '').trim(),
                id
            );

            if (existing.status === 'settled' && existing.transfer_id) {
                const syncedNote = `Hasil Bazaar: ${name}${existing.settlement_note ? ` — ${existing.settlement_note}` : ''}`;
                db.prepare('UPDATE expense_transfers SET note = ? WHERE id = ?').run(syncedNote, existing.transfer_id);
            }
        });
        runUpdateTx();

        const updated = db.prepare('SELECT * FROM bazaar_events WHERE id = ?').get(id);
        return NextResponse.json(updated);
    } catch (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}

export async function DELETE(request) {
    try {
        const { errorResponse } = requireSuperadmin(request);
        if (errorResponse) return errorResponse;

        const db = getDb();
        const { searchParams } = new URL(request.url);
        const id = parseInt(searchParams.get('id'), 10);
        if (!id) {
            return NextResponse.json({ error: 'ID event tidak valid.' }, { status: 400 });
        }

        const existing = db.prepare('SELECT * FROM bazaar_events WHERE id = ?').get(id);
        if (!existing) {
            return NextResponse.json({ error: 'Event Bazaar tidak ditemukan.' }, { status: 404 });
        }

        const runDeleteTx = db.transaction(() => {
            if (existing.transfer_id) {
                db.prepare('DELETE FROM expense_transfers WHERE id = ?').run(existing.transfer_id);
            }
            db.prepare('DELETE FROM bazaar_sales WHERE event_id = ?').run(id);
            db.prepare('DELETE FROM bazaar_expenses WHERE event_id = ?').run(id);
            db.prepare('DELETE FROM bazaar_items WHERE event_id = ?').run(id);
            db.prepare('DELETE FROM bazaar_events WHERE id = ?').run(id);
        });
        runDeleteTx();

        return NextResponse.json({
            success: true,
            deletedId: id,
            reversedTransferId: existing.transfer_id ? Number(existing.transfer_id) : null,
        });
    } catch (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}
