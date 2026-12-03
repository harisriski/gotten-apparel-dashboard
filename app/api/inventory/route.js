import getDb from '@/lib/db';
import { getRequestUser } from '@/lib/auth';
import { INVENTORY_UNITS, TOKO_LOCATIONS } from '@/lib/inventoryDefaults';
import { NextResponse } from 'next/server';

function requireAuthenticated(request) {
    const user = getRequestUser(request);
    if (!user) {
        return {
            user: null,
            errorResponse: NextResponse.json(
                { error: 'Sesi tidak valid. Silakan login kembali.' },
                { status: 401 }
            ),
        };
    }
    return { user, errorResponse: null };
}

function parseQty(raw) {
    if (raw === '' || raw === null || raw === undefined) return NaN;
    const normalized = String(raw).trim().replace(',', '.');
    if (!/^-?\d+(\.\d+)?$/.test(normalized)) return NaN;
    const num = Number(normalized);
    if (!Number.isFinite(num) || num < 0) return NaN;
    return Math.round(num * 1000) / 1000;
}

function normalizeRow(row) {
    return {
        ...row,
        id: Number(row.id),
        qty: Math.round((Number(row.qty) || 0) * 1000) / 1000,
        sort_order: Number(row.sort_order) || 0,
    };
}

export async function GET(request) {
    try {
        const db = getDb();
        const { searchParams } = new URL(request.url);
        const storageType = searchParams.get('storage_type');

        let rows;
        if (storageType === 'kain' || storageType === 'toko') {
            rows = db.prepare(`
                SELECT * FROM inventory_items
                WHERE storage_type = ?
                ORDER BY sort_order ASC, id ASC
            `).all(storageType).map(normalizeRow);
        } else {
            rows = db.prepare(`
                SELECT * FROM inventory_items
                ORDER BY storage_type ASC, sort_order ASC, id ASC
            `).all().map(normalizeRow);
        }

        const kain = rows.filter(r => r.storage_type === 'kain');
        const toko = rows.filter(r => r.storage_type === 'toko');

        return NextResponse.json({
            kain,
            toko,
            items: rows,
            units: INVENTORY_UNITS,
            tokoLocations: TOKO_LOCATIONS,
        });
    } catch (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}

export async function POST(request) {
    try {
        const { errorResponse } = requireAuthenticated(request);
        if (errorResponse) return errorResponse;

        const db = getDb();
        const body = await request.json();

        const storageType = body.storage_type === 'toko' ? 'toko' : (body.storage_type === 'kain' ? 'kain' : '');
        if (!storageType) {
            return NextResponse.json({ error: 'Jenis penyimpanan harus Kain atau Toko.' }, { status: 400 });
        }

        const name = String(body.name || '').trim();
        if (!name) {
            return NextResponse.json({ error: 'Nama barang wajib diisi.' }, { status: 400 });
        }

        const qty = parseQty(body.qty ?? 0);
        if (Number.isNaN(qty)) {
            return NextResponse.json({ error: 'Jumlah (Banyak) harus berupa angka >= 0.' }, { status: 400 });
        }

        const unit = body.unit ? String(body.unit).trim() : 'Kg';
        if (!INVENTORY_UNITS.includes(unit)) {
            return NextResponse.json({ error: 'Satuan harus Kg, Meter, atau Pcs.' }, { status: 400 });
        }

        let note = String(body.note ?? '').trim();
        if (storageType === 'toko') {
            note = TOKO_LOCATIONS.includes(note) ? note : 'Toko';
        }

        const maxRow = db.prepare(`
            SELECT COALESCE(MAX(sort_order), 0) as max_order
            FROM inventory_items
            WHERE storage_type = ?
        `).get(storageType);
        const nextOrder = (Number(maxRow?.max_order) || 0) + 1;

        const result = db.prepare(`
            INSERT INTO inventory_items (storage_type, name, qty, unit, note, sort_order)
            VALUES (?, ?, ?, ?, ?, ?)
        `).run(storageType, name, qty, unit, note, nextOrder);

        const created = db.prepare('SELECT * FROM inventory_items WHERE id = ?').get(result.lastInsertRowid);
        return NextResponse.json(normalizeRow(created), { status: 201 });
    } catch (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}

export async function PUT(request) {
    try {
        const { errorResponse } = requireAuthenticated(request);
        if (errorResponse) return errorResponse;

        const db = getDb();
        const body = await request.json();
        const id = parseInt(body.id, 10);

        if (!id) {
            return NextResponse.json({ error: 'ID barang tidak valid.' }, { status: 400 });
        }

        const existing = db.prepare('SELECT * FROM inventory_items WHERE id = ?').get(id);
        if (!existing) {
            return NextResponse.json({ error: 'Barang tidak ditemukan.' }, { status: 404 });
        }

        const storageType = body.storage_type !== undefined
            ? (body.storage_type === 'toko' ? 'toko' : (body.storage_type === 'kain' ? 'kain' : existing.storage_type))
            : existing.storage_type;

        const name = body.name !== undefined ? String(body.name).trim() : existing.name;
        if (!name) {
            return NextResponse.json({ error: 'Nama barang tidak boleh kosong.' }, { status: 400 });
        }

        const qty = body.qty !== undefined ? parseQty(body.qty) : Number(existing.qty);
        if (Number.isNaN(qty)) {
            return NextResponse.json({ error: 'Jumlah (Banyak) harus berupa angka >= 0.' }, { status: 400 });
        }

        const unit = body.unit !== undefined ? String(body.unit).trim() : existing.unit;
        if (!INVENTORY_UNITS.includes(unit)) {
            return NextResponse.json({ error: 'Satuan harus Kg, Meter, atau Pcs.' }, { status: 400 });
        }

        let note = body.note !== undefined ? String(body.note).trim() : (existing.note || '');
        if (storageType === 'toko') {
            note = TOKO_LOCATIONS.includes(note) ? note : 'Toko';
        }

        db.prepare(`
            UPDATE inventory_items
            SET storage_type = ?, name = ?, qty = ?, unit = ?, note = ?, updated_at = datetime('now')
            WHERE id = ?
        `).run(storageType, name, qty, unit, note, id);

        const updated = db.prepare('SELECT * FROM inventory_items WHERE id = ?').get(id);
        return NextResponse.json(normalizeRow(updated));
    } catch (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}

export async function DELETE(request) {
    try {
        const { errorResponse } = requireAuthenticated(request);
        if (errorResponse) return errorResponse;

        const db = getDb();
        const { searchParams } = new URL(request.url);
        const id = parseInt(searchParams.get('id'), 10);

        if (!id) {
            return NextResponse.json({ error: 'ID barang tidak valid.' }, { status: 400 });
        }

        const existing = db.prepare('SELECT id FROM inventory_items WHERE id = ?').get(id);
        if (!existing) {
            return NextResponse.json({ error: 'Barang tidak ditemukan.' }, { status: 404 });
        }

        db.prepare('DELETE FROM inventory_items WHERE id = ?').run(id);
        return NextResponse.json({ success: true, deletedId: id });
    } catch (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}
