import getDb from '@/lib/db';
import { NextResponse } from 'next/server';
import { requireSuperadmin } from '@/lib/auth';

export async function PUT(request) {
    try {
        const { errorResponse } = requireSuperadmin(request);
        if (errorResponse) return errorResponse;

        const db = getDb();
        const body = await request.json();

        const startingBank = parseInt(body.starting_bank, 10);
        const startingCash = parseInt(body.starting_cash, 10);
        const startingDate = (body.starting_date || '').trim();

        if (isNaN(startingBank) || startingBank < 0 || startingBank > 999999999999999) {
            return NextResponse.json({ error: 'Saldo awal Bank tidak valid.' }, { status: 400 });
        }
        if (isNaN(startingCash) || startingCash < 0 || startingCash > 999999999999999) {
            return NextResponse.json({ error: 'Saldo awal Cash tidak valid.' }, { status: 400 });
        }
        if (!startingDate || !/^\d{4}-\d{2}-\d{2}$/.test(startingDate)) {
            return NextResponse.json({ error: 'Tanggal mulai wajib diisi dengan format YYYY-MM-DD.' }, { status: 400 });
        }

        const existing = db.prepare('SELECT id FROM expense_settings WHERE id = 1').get();
        if (existing) {
            db.prepare(`
                UPDATE expense_settings
                SET starting_bank = ?, starting_cash = ?, starting_date = ?, updated_at = datetime('now')
                WHERE id = 1
            `).run(startingBank, startingCash, startingDate);
        } else {
            db.prepare(`
                INSERT INTO expense_settings (id, starting_bank, starting_cash, starting_date)
                VALUES (1, ?, ?, ?)
            `).run(startingBank, startingCash, startingDate);
        }

        const updated = db.prepare('SELECT * FROM expense_settings WHERE id = 1').get();
        return NextResponse.json(updated);
    } catch (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}
