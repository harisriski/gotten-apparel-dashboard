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
        const date = String(body.date || new Date().toISOString().split('T')[0]).trim();
        const description = String(body.description || '').trim();
        const amount = parseInt(body.amount, 10);
        const source = body.source === 'transfer' ? 'transfer' : 'cash';
        const notes = String(body.notes || '').trim();

        if (!eventId) {
            return NextResponse.json({ error: 'ID event wajib diisi.' }, { status: 400 });
        }

        const { errorResponse: eventErr } = requireActiveBazaarEvent(db, eventId);
        if (eventErr) return eventErr;

        if (!description) {
            return NextResponse.json({ error: 'Keterangan pengeluaran wajib diisi.' }, { status: 400 });
        }
        if (isNaN(amount) || amount <= 0) {
            return NextResponse.json({ error: 'Nominal pengeluaran harus lebih dari 0.' }, { status: 400 });
        }

        const res = db.prepare(`
            INSERT INTO bazaar_expenses (event_id, date, description, amount, source, notes, created_by)
            VALUES (?, ?, ?, ?, ?, ?, ?)
        `).run(eventId, date, description, amount, source, notes, user.display_name || user.username);

        const created = db.prepare('SELECT * FROM bazaar_expenses WHERE id = ?').get(res.lastInsertRowid);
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
            return NextResponse.json({ error: 'ID pengeluaran tidak valid.' }, { status: 400 });
        }

        const existing = db.prepare('SELECT * FROM bazaar_expenses WHERE id = ?').get(id);
        if (!existing) {
            return NextResponse.json({ error: 'Pengeluaran event tidak ditemukan.' }, { status: 404 });
        }

        const { errorResponse: eventErr } = requireActiveBazaarEvent(db, existing.event_id);
        if (eventErr) return eventErr;

        const date = String(body.date || existing.date).trim();
        const description = String(body.description || '').trim();
        const amount = parseInt(body.amount, 10);
        const source = body.source === 'transfer' ? 'transfer' : 'cash';
        const notes = String(body.notes || '').trim();

        if (!description) {
            return NextResponse.json({ error: 'Keterangan pengeluaran wajib diisi.' }, { status: 400 });
        }
        if (isNaN(amount) || amount <= 0) {
            return NextResponse.json({ error: 'Nominal pengeluaran harus lebih dari 0.' }, { status: 400 });
        }

        db.prepare(`
            UPDATE bazaar_expenses
            SET date = ?, description = ?, amount = ?, source = ?, notes = ?
            WHERE id = ?
        `).run(date, description, amount, source, notes, id);

        const updated = db.prepare('SELECT * FROM bazaar_expenses WHERE id = ?').get(id);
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
            return NextResponse.json({ error: 'ID pengeluaran tidak valid.' }, { status: 400 });
        }

        const existing = db.prepare('SELECT * FROM bazaar_expenses WHERE id = ?').get(id);
        if (!existing) {
            return NextResponse.json({ error: 'Pengeluaran event tidak ditemukan.' }, { status: 404 });
        }

        const { errorResponse: eventErr } = requireActiveBazaarEvent(db, existing.event_id);
        if (eventErr) return eventErr;

        db.prepare('DELETE FROM bazaar_expenses WHERE id = ?').run(id);
        return NextResponse.json({ success: true, deletedId: id });
    } catch (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}
