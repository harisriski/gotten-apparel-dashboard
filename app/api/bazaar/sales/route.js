import { NextResponse } from 'next/server';
import getDb from '@/lib/db';
import { requireAuthUser, requireActiveBazaarEvent } from '@/lib/bazaar';

export async function POST(request) {
    try {
        const { user, errorResponse } = requireAuthUser(request);
        if (errorResponse) return errorResponse;

        const db = getDb();
        const body = await request.json();
        const eventId = parseInt(body.event_id, 10);
        const itemId = parseInt(body.item_id, 10);
        const date = String(body.date || new Date().toISOString().split('T')[0]).trim();
        const qty = parseInt(body.qty, 10);
        const unitPrice = parseInt(body.unit_price, 10);
        const totalAmount = body.total_amount !== undefined && body.total_amount !== ''
            ? parseInt(body.total_amount, 10)
            : qty * unitPrice;
        const paymentMethod = body.payment_method === 'transfer' ? 'transfer' : 'cash';
        const notes = String(body.notes || '').trim();

        if (!eventId || !itemId) {
            return NextResponse.json({ error: 'Event dan barang wajib dipilih.' }, { status: 400 });
        }

        const { errorResponse: eventErr } = requireActiveBazaarEvent(db, eventId);
        if (eventErr) return eventErr;

        const item = db.prepare('SELECT * FROM bazaar_items WHERE id = ? AND event_id = ?').get(itemId, eventId);
        if (!item) {
            return NextResponse.json({ error: 'Barang tidak ditemukan di event ini.' }, { status: 404 });
        }

        if (isNaN(qty) || qty < 1) {
            return NextResponse.json({ error: 'Qty laku minimal 1 pcs.' }, { status: 400 });
        }
        if (isNaN(unitPrice) || unitPrice < 0 || isNaN(totalAmount) || totalAmount < 0) {
            return NextResponse.json({ error: 'Nominal harga/total tidak valid.' }, { status: 400 });
        }

        const soldRow = db.prepare('SELECT COALESCE(SUM(qty), 0) AS sold_qty FROM bazaar_sales WHERE item_id = ?').get(itemId);
        const currentSold = Number(soldRow?.sold_qty) || 0;
        const remaining = (Number(item.initial_qty) || 0) - currentSold;
        if (qty > remaining) {
            return NextResponse.json(
                { error: `Qty laku (${qty} pcs) melebihi sisa stok "${item.name}" yang tersedia (${remaining} pcs).` },
                { status: 400 }
            );
        }

        const res = db.prepare(`
            INSERT INTO bazaar_sales (event_id, item_id, date, qty, unit_price, total_amount, payment_method, notes, created_by)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(eventId, itemId, date, qty, unitPrice, totalAmount, paymentMethod, notes, user.display_name || user.username);

        const created = db.prepare('SELECT * FROM bazaar_sales WHERE id = ?').get(res.lastInsertRowid);
        return NextResponse.json(created, { status: 201 });
    } catch (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}

export async function PUT(request) {
    try {
        const { errorResponse } = requireAuthUser(request);
        if (errorResponse) return errorResponse;

        const db = getDb();
        const body = await request.json();
        const id = parseInt(body.id, 10);
        if (!id) {
            return NextResponse.json({ error: 'ID catatan penjualan tidak valid.' }, { status: 400 });
        }

        const existing = db.prepare('SELECT * FROM bazaar_sales WHERE id = ?').get(id);
        if (!existing) {
            return NextResponse.json({ error: 'Catatan penjualan tidak ditemukan.' }, { status: 404 });
        }

        const { errorResponse: eventErr } = requireActiveBazaarEvent(db, existing.event_id);
        if (eventErr) return eventErr;

        const item = db.prepare('SELECT * FROM bazaar_items WHERE id = ?').get(existing.item_id);
        if (!item) {
            return NextResponse.json({ error: 'Barang terkait tidak ditemukan.' }, { status: 404 });
        }

        const date = String(body.date || existing.date).trim();
        const qty = parseInt(body.qty, 10);
        const unitPrice = parseInt(body.unit_price, 10);
        const totalAmount = body.total_amount !== undefined && body.total_amount !== ''
            ? parseInt(body.total_amount, 10)
            : qty * unitPrice;
        const paymentMethod = body.payment_method === 'transfer' ? 'transfer' : 'cash';
        const notes = String(body.notes || '').trim();

        if (isNaN(qty) || qty < 1) {
            return NextResponse.json({ error: 'Qty laku minimal 1 pcs.' }, { status: 400 });
        }
        if (isNaN(unitPrice) || unitPrice < 0 || isNaN(totalAmount) || totalAmount < 0) {
            return NextResponse.json({ error: 'Nominal harga/total tidak valid.' }, { status: 400 });
        }

        const otherSoldRow = db.prepare(
            'SELECT COALESCE(SUM(qty), 0) AS sold_qty FROM bazaar_sales WHERE item_id = ? AND id != ?'
        ).get(existing.item_id, id);
        const otherSold = Number(otherSoldRow?.sold_qty) || 0;
        const maxAllowed = (Number(item.initial_qty) || 0) - otherSold;
        if (qty > maxAllowed) {
            return NextResponse.json(
                { error: `Qty laku (${qty} pcs) melebihi kapasitas sisa stok "${item.name}" (maks ${maxAllowed} pcs).` },
                { status: 400 }
            );
        }

        db.prepare(`
            UPDATE bazaar_sales
            SET date = ?, qty = ?, unit_price = ?, total_amount = ?, payment_method = ?, notes = ?
            WHERE id = ?
        `).run(date, qty, unitPrice, totalAmount, paymentMethod, notes, id);

        const updated = db.prepare('SELECT * FROM bazaar_sales WHERE id = ?').get(id);
        return NextResponse.json(updated);
    } catch (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}

export async function DELETE(request) {
    try {
        const { errorResponse } = requireAuthUser(request);
        if (errorResponse) return errorResponse;

        const db = getDb();
        const { searchParams } = new URL(request.url);
        const id = parseInt(searchParams.get('id'), 10);
        if (!id) {
            return NextResponse.json({ error: 'ID catatan penjualan tidak valid.' }, { status: 400 });
        }

        const existing = db.prepare('SELECT * FROM bazaar_sales WHERE id = ?').get(id);
        if (!existing) {
            return NextResponse.json({ error: 'Catatan penjualan tidak ditemukan.' }, { status: 404 });
        }

        const { errorResponse: eventErr } = requireActiveBazaarEvent(db, existing.event_id);
        if (eventErr) return eventErr;

        db.prepare('DELETE FROM bazaar_sales WHERE id = ?').run(id);
        return NextResponse.json({ success: true, deletedId: id });
    } catch (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}
