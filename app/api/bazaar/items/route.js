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
        if (!eventId) {
            return NextResponse.json({ error: 'ID event wajib diisi.' }, { status: 400 });
        }

        const { errorResponse: eventErr } = requireActiveBazaarEvent(db, eventId);
        if (eventErr) return eventErr;

        const name = String(body.name || '').trim();
        const initialQty = parseInt(body.initial_qty, 10);
        const price = parseInt(body.price, 10);
        const notes = String(body.notes || '').trim();

        if (!name) {
            return NextResponse.json({ error: 'Nama barang wajib diisi.' }, { status: 400 });
        }
        if (isNaN(initialQty) || initialQty < 1) {
            return NextResponse.json({ error: 'Stok awal minimal 1 pcs.' }, { status: 400 });
        }
        if (isNaN(price) || price < 0) {
            return NextResponse.json({ error: 'Harga jual tidak valid.' }, { status: 400 });
        }

        const res = db.prepare(`
            INSERT INTO bazaar_items (event_id, name, initial_qty, price, notes, created_by)
            VALUES (?, ?, ?, ?, ?, ?)
        `).run(eventId, name, initialQty, price, notes, user.display_name || user.username);

        const created = db.prepare('SELECT * FROM bazaar_items WHERE id = ?').get(res.lastInsertRowid);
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
            return NextResponse.json({ error: 'ID barang tidak valid.' }, { status: 400 });
        }

        const existing = db.prepare('SELECT * FROM bazaar_items WHERE id = ?').get(id);
        if (!existing) {
            return NextResponse.json({ error: 'Barang bazaar tidak ditemukan.' }, { status: 404 });
        }

        const { errorResponse: eventErr } = requireActiveBazaarEvent(db, existing.event_id);
        if (eventErr) return eventErr;

        const name = String(body.name || '').trim();
        const initialQty = parseInt(body.initial_qty, 10);
        const price = parseInt(body.price, 10);
        const notes = String(body.notes || '').trim();

        if (!name) {
            return NextResponse.json({ error: 'Nama barang wajib diisi.' }, { status: 400 });
        }
        if (isNaN(initialQty) || initialQty < 1) {
            return NextResponse.json({ error: 'Stok awal minimal 1 pcs.' }, { status: 400 });
        }
        if (isNaN(price) || price < 0) {
            return NextResponse.json({ error: 'Harga jual tidak valid.' }, { status: 400 });
        }

        const soldRow = db.prepare('SELECT COALESCE(SUM(qty), 0) AS sold_qty FROM bazaar_sales WHERE item_id = ?').get(id);
        const soldQty = Number(soldRow?.sold_qty) || 0;
        if (initialQty < soldQty) {
            return NextResponse.json(
                { error: `Stok awal (${initialQty} pcs) tidak boleh kurang dari jumlah yang sudah terjual (${soldQty} pcs).` },
                { status: 400 }
            );
        }

        db.prepare(`
            UPDATE bazaar_items
            SET name = ?, initial_qty = ?, price = ?, notes = ?
            WHERE id = ?
        `).run(name, initialQty, price, notes, id);

        const updated = db.prepare('SELECT * FROM bazaar_items WHERE id = ?').get(id);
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
            return NextResponse.json({ error: 'ID barang tidak valid.' }, { status: 400 });
        }

        const existing = db.prepare('SELECT * FROM bazaar_items WHERE id = ?').get(id);
        if (!existing) {
            return NextResponse.json({ error: 'Barang bazaar tidak ditemukan.' }, { status: 404 });
        }

        const { errorResponse: eventErr } = requireActiveBazaarEvent(db, existing.event_id);
        if (eventErr) return eventErr;

        const runDelTx = db.transaction(() => {
            db.prepare('DELETE FROM bazaar_sales WHERE item_id = ?').run(id);
            db.prepare('DELETE FROM bazaar_items WHERE id = ?').run(id);
        });
        runDelTx();

        return NextResponse.json({ success: true, deletedId: id });
    } catch (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}
