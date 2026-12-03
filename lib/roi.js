/**
 * Reads full ROI Mesin configuration (garment types, machines, and rate matrix)
 * from SQLite for both calculator UI and admin settings modal.
 */
export function getRoiConfig(db) {
    const garmentTypes = db.prepare(`
        SELECT id, name, is_active, sort_order
        FROM roi_garment_types
        ORDER BY sort_order ASC, id ASC
    `).all().map((row) => ({
        id: Number(row.id),
        name: row.name,
        is_active: Number(row.is_active) === 1 ? 1 : 0,
        sort_order: Number(row.sort_order) || 0,
    }));

    const machines = db.prepare(`
        SELECT id, investor_name, machine_name, is_active, sort_order
        FROM roi_machines
        ORDER BY sort_order ASC, id ASC
    `).all().map((row) => ({
        id: Number(row.id),
        investor_name: row.investor_name,
        machine_name: row.machine_name,
        is_active: Number(row.is_active) === 1 ? 1 : 0,
        sort_order: Number(row.sort_order) || 0,
    }));

    const rateRows = db.prepare(`
        SELECT machine_id, garment_type_id, rate
        FROM roi_rates
    `).all();

    const rates = {};
    for (const m of machines) {
        rates[String(m.id)] = {};
        for (const gt of garmentTypes) {
            rates[String(m.id)][String(gt.id)] = 0;
        }
    }
    for (const r of rateRows) {
        const mKey = String(Number(r.machine_id));
        const gKey = String(Number(r.garment_type_id));
        if (!rates[mKey]) rates[mKey] = {};
        rates[mKey][gKey] = Math.max(0, Number(r.rate) || 0);
    }

    return { garmentTypes, machines, rates };
}
