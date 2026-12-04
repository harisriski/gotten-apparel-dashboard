import getDb from '@/lib/db';
import { NextResponse } from 'next/server';
import { requireSuperadmin } from '@/lib/auth';

export async function POST(request) {
    try {
        const { errorResponse } = requireSuperadmin(request);
        if (errorResponse) return errorResponse;

        const db = getDb();
        const body = await request.json();

        const type = body.type; // 'allocation' | 'transfer'
        const date = (body.date || new Date().toISOString().split('T')[0]).trim();
        const note = (body.note || '').trim();

        if (type === 'allocation') {
            const bankAmount = parseInt(body.bank_amount, 10) || 0;
            const cashAmount = parseInt(body.cash_amount, 10) || 0;
            const totalAlloc = bankAmount + cashAmount;

            if (bankAmount === 0 && cashAmount === 0) {
                return NextResponse.json({ error: 'Nominal alokasi Bank atau Cash harus diisi.' }, { status: 400 });
            }

            // Validasi server terhadap sisa Laba Belum Dialokasikan terbaru
            const settings = db.prepare('SELECT starting_date FROM expense_settings WHERE id = 1').get();
            const startingDate = settings?.starting_date || '1970-01-01';
            const txSinceStart = db.prepare(`
                SELECT COALESCE(SUM(amount_in), 0) as total_in, COALESCE(SUM(amount_out), 0) as total_out
                FROM transactions WHERE deleted_at IS NULL AND date >= ?
            `).get(startingDate);
            const grossProfit = (txSinceStart.total_in || 0) - (txSinceStart.total_out || 0);
            const allocTotals = db.prepare(`
                SELECT COALESCE(SUM(bank_delta), 0) as b, COALESCE(SUM(cash_delta), 0) as c
                FROM expense_transfers WHERE type = 'allocation' AND date >= ?
            `).get(startingDate);
            const unallocated = grossProfit - ((allocTotals.b || 0) + (allocTotals.c || 0));

            if (unallocated > 0) {
                if (bankAmount < 0 || cashAmount < 0) {
                    return NextResponse.json({ error: 'Nominal Bank dan Cash tidak boleh bernilai negatif.' }, { status: 400 });
                }
                if (totalAlloc > unallocated) {
                    return NextResponse.json({
                        error: `Total alokasi (Rp ${totalAlloc.toLocaleString('id-ID')}) melebihi Laba Belum Dialokasikan (Rp ${unallocated.toLocaleString('id-ID')}).`,
                    }, { status: 400 });
                }
            } else if (unallocated < 0) {
                if (bankAmount > 0 || cashAmount > 0) {
                    return NextResponse.json({ error: 'Saat laba negatif, nominal pengurangan Bank dan Cash tidak boleh positif.' }, { status: 400 });
                }
                if (totalAlloc < unallocated) {
                    return NextResponse.json({
                        error: `Total alokasi pengurangan melebihi batas (Rp ${Math.abs(unallocated).toLocaleString('id-ID')}).`,
                    }, { status: 400 });
                }
            } else {
                return NextResponse.json({ error: 'Tidak ada Laba Belum Dialokasikan yang tersisa.' }, { status: 400 });
            }

            const result = db.prepare(`
                INSERT INTO expense_transfers (date, type, bank_delta, cash_delta, note)
                VALUES (?, 'allocation', ?, ?, ?)
            `).run(date, bankAmount, cashAmount, note || 'Alokasi Laba Baru ke Bank/Cash');

            const created = db.prepare('SELECT * FROM expense_transfers WHERE id = ?').get(result.lastInsertRowid);
            return NextResponse.json(created, { status: 201 });
        }

        if (type === 'transfer') {
            const direction = body.direction; // 'bank_to_cash' | 'cash_to_bank'
            const amount = parseInt(body.amount, 10);

            if (direction !== 'bank_to_cash' && direction !== 'cash_to_bank') {
                return NextResponse.json({ error: 'Arah pindah dana tidak valid.' }, { status: 400 });
            }
            if (isNaN(amount) || amount <= 0 || amount > 999999999999999) {
                return NextResponse.json({ error: 'Nominal pindah dana harus lebih dari 0.' }, { status: 400 });
            }

            const bankDelta = direction === 'bank_to_cash' ? -amount : amount;
            const cashDelta = direction === 'bank_to_cash' ? amount : -amount;
            const defaultNote = direction === 'bank_to_cash'
                ? 'Pindah Dana: Bank → Cash (Tarik Tunai)'
                : 'Pindah Dana: Cash → Bank (Setor Tunai)';

            const result = db.prepare(`
                INSERT INTO expense_transfers (date, type, bank_delta, cash_delta, note)
                VALUES (?, 'transfer', ?, ?, ?)
            `).run(date, bankDelta, cashDelta, note || defaultNote);

            const created = db.prepare('SELECT * FROM expense_transfers WHERE id = ?').get(result.lastInsertRowid);
            return NextResponse.json(created, { status: 201 });
        }

        return NextResponse.json({ error: 'Tipe transaksi saldo tidak valid.' }, { status: 400 });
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
            return NextResponse.json({ error: 'ID riwayat tidak valid.' }, { status: 400 });
        }

        const existing = db.prepare('SELECT * FROM expense_transfers WHERE id = ?').get(id);
        if (!existing) {
            return NextResponse.json({ error: 'Riwayat tidak ditemukan.' }, { status: 404 });
        }
        if (existing.type === 'bazaar_income') {
            return NextResponse.json(
                { error: 'Riwayat pemasukan dari Bazaar & Event terkunci agar saldo tetap sinkron.' },
                { status: 400 }
            );
        }

        db.prepare('DELETE FROM expense_transfers WHERE id = ?').run(id);
        return NextResponse.json({ success: true, deletedId: id });
    } catch (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}
