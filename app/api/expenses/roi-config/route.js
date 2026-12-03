import getDb from '@/lib/db';
import { getRoiConfig } from '@/lib/roi';
import { requireSuperadmin } from '@/lib/auth';
import { NextResponse } from 'next/server';

function parseNonNegativeRate(val) {
    const n = parseInt(val, 10);
    if (isNaN(n) || n < 0) return 0;
    return Math.min(n, 999999999);
}

export async function GET() {
    try {
        const db = getDb();
        return NextResponse.json(getRoiConfig(db));
    } catch (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}

export async function POST(request) {
    try {
        const { errorResponse } = requireSuperadmin(request);
        if (errorResponse) return errorResponse;

        const db = getDb();
        const body = await request.json();
        const action = body.action || '';

        if (action === 'add_machine') {
            const investorName = String(body.investor_name || '').trim();
            const machineName = String(body.machine_name || '').trim();
            const rateMap = body.rates && typeof body.rates === 'object' ? body.rates : {};

            if (!investorName) {
                return NextResponse.json({ error: 'Nama investor wajib diisi.' }, { status: 400 });
            }
            if (!machineName) {
                return NextResponse.json({ error: 'Nama mesin wajib diisi.' }, { status: 400 });
            }

            db.transaction(() => {
                const maxOrder = db.prepare('SELECT COALESCE(MAX(sort_order), 0) as max_ord FROM roi_machines').get();
                const nextOrder = (Number(maxOrder?.max_ord) || 0) + 1;
                const res = db.prepare(`
                    INSERT INTO roi_machines (investor_name, machine_name, is_active, sort_order)
                    VALUES (?, ?, 1, ?)
                `).run(investorName, machineName, nextOrder);
                const newMachineId = Number(res.lastInsertRowid);

                const garments = db.prepare('SELECT id FROM roi_garment_types').all();
                const insertRate = db.prepare(`
                    INSERT INTO roi_rates (machine_id, garment_type_id, rate)
                    VALUES (?, ?, ?)
                `);
                for (const gt of garments) {
                    const rawRate = rateMap[gt.id] ?? rateMap[String(gt.id)] ?? 0;
                    insertRate.run(newMachineId, gt.id, parseNonNegativeRate(rawRate));
                }
            })();

            return NextResponse.json({ success: true, config: getRoiConfig(db) }, { status: 201 });
        }

        if (action === 'add_garment_type') {
            const name = String(body.name || '').trim();
            const rateMap = body.rates && typeof body.rates === 'object' ? body.rates : {};

            if (!name) {
                return NextResponse.json({ error: 'Nama jenis jahitan wajib diisi.' }, { status: 400 });
            }

            const existing = db.prepare('SELECT id FROM roi_garment_types WHERE LOWER(name) = LOWER(?)').get(name);
            if (existing) {
                return NextResponse.json({ error: `Jenis jahitan "${name}" sudah ada.` }, { status: 400 });
            }

            db.transaction(() => {
                const maxOrder = db.prepare('SELECT COALESCE(MAX(sort_order), 0) as max_ord FROM roi_garment_types').get();
                const nextOrder = (Number(maxOrder?.max_ord) || 0) + 1;
                const res = db.prepare(`
                    INSERT INTO roi_garment_types (name, is_active, sort_order)
                    VALUES (?, 1, ?)
                `).run(name, nextOrder);
                const newGarmentId = Number(res.lastInsertRowid);

                const machines = db.prepare('SELECT id FROM roi_machines').all();
                const insertRate = db.prepare(`
                    INSERT INTO roi_rates (machine_id, garment_type_id, rate)
                    VALUES (?, ?, ?)
                `);
                for (const m of machines) {
                    const rawRate = rateMap[m.id] ?? rateMap[String(m.id)] ?? 0;
                    insertRate.run(m.id, newGarmentId, parseNonNegativeRate(rawRate));
                }
            })();

            return NextResponse.json({ success: true, config: getRoiConfig(db) }, { status: 201 });
        }

        return NextResponse.json({ error: 'Aksi tidak valid.' }, { status: 400 });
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
        const action = body.action || '';

        if (action === 'update_rates') {
            const updates = Array.isArray(body.updates) ? body.updates : [];
            if (updates.length === 0) {
                return NextResponse.json({ error: 'Tidak ada perubahan tarif untuk disimpan.' }, { status: 400 });
            }

            const upsertStmt = db.prepare(`
                INSERT INTO roi_rates (machine_id, garment_type_id, rate)
                VALUES (?, ?, ?)
                ON CONFLICT(machine_id, garment_type_id) DO UPDATE SET rate = excluded.rate
            `);

            db.transaction(() => {
                for (const u of updates) {
                    const machineId = parseInt(u.machine_id, 10);
                    const garmentTypeId = parseInt(u.garment_type_id, 10);
                    if (!machineId || !garmentTypeId) continue;
                    upsertStmt.run(machineId, garmentTypeId, parseNonNegativeRate(u.rate));
                }
            })();

            return NextResponse.json({ success: true, config: getRoiConfig(db) });
        }

        if (action === 'update_machine') {
            const id = parseInt(body.id, 10);
            if (!id) {
                return NextResponse.json({ error: 'ID mesin tidak valid.' }, { status: 400 });
            }
            const existing = db.prepare('SELECT * FROM roi_machines WHERE id = ?').get(id);
            if (!existing) {
                return NextResponse.json({ error: 'Data mesin tidak ditemukan.' }, { status: 404 });
            }

            const investorName = body.investor_name !== undefined
                ? String(body.investor_name).trim()
                : existing.investor_name;
            const machineName = body.machine_name !== undefined
                ? String(body.machine_name).trim()
                : existing.machine_name;
            const isActive = body.is_active !== undefined
                ? (Number(body.is_active) === 1 ? 1 : 0)
                : existing.is_active;

            if (!investorName || !machineName) {
                return NextResponse.json({ error: 'Nama investor dan nama mesin tidak boleh kosong.' }, { status: 400 });
            }

            db.prepare(`
                UPDATE roi_machines
                SET investor_name = ?, machine_name = ?, is_active = ?
                WHERE id = ?
            `).run(investorName, machineName, isActive, id);

            return NextResponse.json({ success: true, config: getRoiConfig(db) });
        }

        if (action === 'update_garment_type') {
            const id = parseInt(body.id, 10);
            if (!id) {
                return NextResponse.json({ error: 'ID jenis jahitan tidak valid.' }, { status: 400 });
            }
            const existing = db.prepare('SELECT * FROM roi_garment_types WHERE id = ?').get(id);
            if (!existing) {
                return NextResponse.json({ error: 'Data jenis jahitan tidak ditemukan.' }, { status: 404 });
            }

            const name = body.name !== undefined ? String(body.name).trim() : existing.name;
            const isActive = body.is_active !== undefined
                ? (Number(body.is_active) === 1 ? 1 : 0)
                : existing.is_active;

            if (!name) {
                return NextResponse.json({ error: 'Nama jenis jahitan tidak boleh kosong.' }, { status: 400 });
            }

            const duplicate = db.prepare('SELECT id FROM roi_garment_types WHERE LOWER(name) = LOWER(?) AND id != ?').get(name, id);
            if (duplicate) {
                return NextResponse.json({ error: `Jenis jahitan "${name}" sudah ada.` }, { status: 400 });
            }

            db.prepare(`
                UPDATE roi_garment_types
                SET name = ?, is_active = ?
                WHERE id = ?
            `).run(name, isActive, id);

            return NextResponse.json({ success: true, config: getRoiConfig(db) });
        }

        return NextResponse.json({ error: 'Aksi tidak valid.' }, { status: 400 });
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
        const type = searchParams.get('type') || '';
        const id = parseInt(searchParams.get('id'), 10);

        if (!id || (type !== 'machine' && type !== 'garment_type')) {
            return NextResponse.json({ error: 'Parameter penghapusan tidak valid.' }, { status: 400 });
        }

        if (type === 'machine') {
            const existing = db.prepare('SELECT id FROM roi_machines WHERE id = ?').get(id);
            if (!existing) {
                return NextResponse.json({ error: 'Data mesin tidak ditemukan.' }, { status: 404 });
            }
            db.transaction(() => {
                db.prepare('DELETE FROM roi_rates WHERE machine_id = ?').run(id);
                db.prepare('DELETE FROM roi_machines WHERE id = ?').run(id);
            })();
            return NextResponse.json({ success: true, config: getRoiConfig(db) });
        }

        const existing = db.prepare('SELECT id FROM roi_garment_types WHERE id = ?').get(id);
        if (!existing) {
            return NextResponse.json({ error: 'Data jenis jahitan tidak ditemukan.' }, { status: 404 });
        }
        db.transaction(() => {
            db.prepare('DELETE FROM roi_rates WHERE garment_type_id = ?').run(id);
            db.prepare('DELETE FROM roi_garment_types WHERE id = ?').run(id);
        })();
        return NextResponse.json({ success: true, config: getRoiConfig(db) });
    } catch (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}
