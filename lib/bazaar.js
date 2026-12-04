import { NextResponse } from 'next/server';
import { getRequestUser } from '@/lib/auth';

export function requireAuthUser(request) {
    const user = getRequestUser(request);
    if (!user) {
        return {
            user: null,
            errorResponse: NextResponse.json({ error: 'Sesi tidak valid. Silakan login kembali.' }, { status: 401 }),
        };
    }
    return { user, errorResponse: null };
}

export function requireActiveBazaarEvent(db, eventId) {
    const event = db.prepare('SELECT * FROM bazaar_events WHERE id = ?').get(eventId);
    if (!event) {
        return {
            event: null,
            errorResponse: NextResponse.json({ error: 'Event Bazaar tidak ditemukan.' }, { status: 404 }),
        };
    }
    if (event.status !== 'active') {
        return {
            event,
            errorResponse: NextResponse.json(
                { error: 'Event sudah ditutup. Catatan stok, penjualan, dan pengeluaran terkunci.' },
                { status: 400 }
            ),
        };
    }
    return { event, errorResponse: null };
}

export function computeEventTotals(db, eventId) {
    const itemStats = db.prepare(`
        SELECT
            COUNT(*) AS item_count,
            COALESCE(SUM(initial_qty), 0) AS total_initial_qty,
            COALESCE(SUM(initial_qty * price), 0) AS total_potential
        FROM bazaar_items
        WHERE event_id = ?
    `).get(eventId);

    const salesStats = db.prepare(`
        SELECT
            COALESCE(SUM(qty), 0) AS total_sold_qty,
            COALESCE(SUM(total_amount), 0) AS total_sales,
            COALESCE(SUM(CASE WHEN payment_method = 'cash' THEN total_amount ELSE 0 END), 0) AS cash_sales,
            COALESCE(SUM(CASE WHEN payment_method = 'transfer' THEN total_amount ELSE 0 END), 0) AS transfer_sales
        FROM bazaar_sales
        WHERE event_id = ?
    `).get(eventId);

    const expStats = db.prepare(`
        SELECT
            COALESCE(SUM(amount), 0) AS total_expenses,
            COALESCE(SUM(CASE WHEN source = 'cash' THEN amount ELSE 0 END), 0) AS cash_expenses,
            COALESCE(SUM(CASE WHEN source = 'transfer' THEN amount ELSE 0 END), 0) AS transfer_expenses
        FROM bazaar_expenses
        WHERE event_id = ?
    `).get(eventId);

    const totalInitialQty = Number(itemStats?.total_initial_qty) || 0;
    const totalSoldQty = Number(salesStats?.total_sold_qty) || 0;
    const totalSales = Number(salesStats?.total_sales) || 0;
    const cashSales = Number(salesStats?.cash_sales) || 0;
    const transferSales = Number(salesStats?.transfer_sales) || 0;
    const totalExpenses = Number(expStats?.total_expenses) || 0;
    const cashExpenses = Number(expStats?.cash_expenses) || 0;
    const transferExpenses = Number(expStats?.transfer_expenses) || 0;

    return {
        itemCount: Number(itemStats?.item_count) || 0,
        totalInitialQty,
        totalPotential: Number(itemStats?.total_potential) || 0,
        totalSoldQty,
        totalRemainingQty: Math.max(0, totalInitialQty - totalSoldQty),
        totalSales,
        cashSales,
        transferSales,
        totalExpenses,
        cashExpenses,
        transferExpenses,
        netProfit: totalSales - totalExpenses,
        netCashReceipt: cashSales - cashExpenses,
        netTransferReceipt: transferSales - transferExpenses,
    };
}
