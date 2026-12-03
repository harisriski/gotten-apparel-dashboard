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

/**
 * Synchronizes pending ('belum') ROI expense rows for an Internal Sewing HPP transaction.
 * Any investor row already marked 'sudah' is locked and never overwritten or duplicated.
 */
export function syncInternalHppRoiExpenses(db, { transactionId, orderId, date, internalDetails }) {
    if (!transactionId || !internalDetails || internalDetails.mode !== 'internal') {
        return 0;
    }

    const config = getRoiConfig(db);
    const machineMap = new Map(config.machines.map(m => [String(m.id), m]));
    const garmentIdStr = internalDetails.garmentTypeId ? String(internalDetails.garmentTypeId) : '';
    const garmentObj = config.garmentTypes.find(g => String(g.id) === garmentIdStr);
    const garmentType = garmentObj?.name || internalDetails.garmentType || 'Jersey';
    const note = String(internalDetails.note || '').trim();
    const useSnapshot = Boolean(internalDetails.useSnapshot);

    const inputMachines = Array.isArray(internalDetails.machines) ? internalDetails.machines : [];
    const investorGroups = new Map();

    for (const entry of inputMachines) {
        const mKey = String(entry.machine_id || '');
        const qty = Math.max(0, parseInt(entry.qty, 10) || 0);
        if (qty <= 0) continue;

        const dbMachine = machineMap.get(mKey);
        const machineName = dbMachine?.machine_name || entry.machine_name || 'Mesin';
        const investorName = dbMachine?.investor_name || entry.investor_name || 'Investor';
        const dbRate = garmentIdStr && dbMachine
            ? Math.max(0, Number(config.rates[mKey]?.[garmentIdStr] ?? 0))
            : null;
        const rate = useSnapshot
            ? Math.max(0, Number(entry.rate) || 0)
            : (dbRate !== null ? dbRate : Math.max(0, Number(entry.rate) || 0));

        if (rate <= 0) continue;

        const subtotal = qty * rate;
        if (!investorGroups.has(investorName)) {
            investorGroups.set(investorName, { investor: investorName, items: [], total: 0 });
        }
        const grp = investorGroups.get(investorName);
        grp.items.push({
            machine_id: dbMachine ? dbMachine.id : entry.machine_id,
            machine_name: machineName,
            rate,
            qty,
            subtotal,
        });
        grp.total += subtotal;
    }

    // Lock investors whose ROI for this transaction is already 'sudah'
    const existingRows = db.prepare(`
        SELECT id, setor_status, roi_details
        FROM expenses
        WHERE source_transaction_id = ?
    `).all(transactionId);

    const settledInvestors = new Set();
    for (const row of existingRows) {
        if (row.setor_status === 'sudah') {
            try {
                const parsed = typeof row.roi_details === 'string' ? JSON.parse(row.roi_details) : row.roi_details;
                if (parsed?.investor) settledInvestors.add(parsed.investor);
            } catch {
                // ignore malformed json
            }
        }
    }

    // Delete all 'belum' rows for this transaction before re-inserting updated ones
    db.prepare(`
        DELETE FROM expenses
        WHERE source_transaction_id = ? AND setor_status = 'belum'
    `).run(transactionId);

    const insertStmt = db.prepare(`
        INSERT INTO expenses (date, category, description, amount, source, setor_status, roi_details, source_transaction_id, source_order_id)
        VALUES (?, 'Biaya ROI Mesin', ?, ?, 'bank', 'belum', ?, ?, ?)
    `);

    let createdCount = 0;
    for (const grp of investorGroups.values()) {
        if (grp.total <= 0) continue;
        if (settledInvestors.has(grp.investor)) continue;

        const parts = grp.items
            .map(it => `${String(it.machine_name).replace(/^Mesin\s+/i, '')}: ${it.qty}`)
            .join(', ');
        const orderPart = orderId ? ` • #${orderId}` : '';
        const notePart = note ? ` • ${note}` : '';
        const description = `ROI Mesin (${garmentType}) → ${grp.investor} [${parts}]${orderPart}${notePart}`;

        const roiDetails = JSON.stringify({
            version: 2,
            investor: grp.investor,
            garmentTypeId: internalDetails.garmentTypeId || garmentObj?.id || null,
            garmentType,
            items: grp.items,
            order_id: orderId || null,
            transaction_id: transactionId,
            note,
        });

        insertStmt.run(
            date,
            description,
            grp.total,
            roiDetails,
            transactionId,
            orderId || null
        );
        createdCount++;
    }

    return createdCount;
}

export function deletePendingRoiForTransaction(db, transactionId) {
    if (!transactionId) return;
    db.prepare(`
        DELETE FROM expenses
        WHERE source_transaction_id = ? AND setor_status = 'belum'
    `).run(transactionId);
}

export function deletePendingRoiForOrder(db, orderId) {
    if (!orderId) return;
    db.prepare(`
        DELETE FROM expenses
        WHERE source_order_id = ? AND setor_status = 'belum'
    `).run(orderId);
}
