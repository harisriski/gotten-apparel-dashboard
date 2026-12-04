import { getOrderPaymentStatus } from '@/lib/paymentStatus';
import { getRoiConfig } from '@/lib/roi';

const MONTH_NAMES_ID = [
    '', 'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

const ORDER_STATUS_LABELS = {
    pending: 'Pending',
    baru: 'Baru',
    proses: 'Diproses',
    selesai: 'Selesai',
    dikirim: 'Dikirim',
};

const VISIBLE_EXPENSE_COND = "(COALESCE(e.setor_status, 'sudah') != 'belum' OR e.source_transaction_id IS NULL OR src_tx.deleted_at IS NULL)";

export function formatPeriodLabel(year = '', month = '', day = '') {
    const parts = [];
    if (day) parts.push(String(parseInt(day, 10) || day));
    if (month) {
        const idx = parseInt(month, 10);
        if (MONTH_NAMES_ID[idx]) parts.push(MONTH_NAMES_ID[idx]);
    }
    if (year) parts.push(year);
    if (parts.length === 0) return 'Semua Periode';
    if (!day && !month && year) return `Tahun ${year}`;
    return parts.join(' ');
}

export function buildPeriodSlug(year = '', month = '', day = '') {
    if (year && month && day) return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    if (year && month) return `${year}-${String(month).padStart(2, '0')}`;
    if (year) return year;
    if (month) return `Bulan_${String(month).padStart(2, '0')}`;
    return 'Semua_Periode';
}

export function formatPrintedAt(date = new Date()) {
    const d = new Date(date);
    const day = String(d.getDate()).padStart(2, '0');
    const monthName = MONTH_NAMES_ID[d.getMonth() + 1] || '';
    const yr = d.getFullYear();
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    return `${day} ${monthName} ${yr}, ${hh}:${mm} WIB`;
}

export function formatHppDetail(raw) {
    if (!raw) return '-';
    let parsed = raw;
    if (typeof raw === 'string') {
        try {
            parsed = JSON.parse(raw);
        } catch {
            return '-';
        }
    }
    if (!parsed || typeof parsed !== 'object') return '-';
    if (parsed.mode === 'external') {
        const qty = Number(parsed.qty) || 0;
        const tailor = parsed.tailor_name || '-';
        return `Eksternal: ${tailor} (${qty} pcs)`;
    }
    if (parsed.mode === 'internal') {
        const qty = Number(parsed.qty) || 0;
        const garment = parsed.garmentType || '-';
        return `Internal: ${garment} (${qty} pcs)`;
    }
    return '-';
}

export function getOrderQty(order) {
    if (!order) return 0;
    try {
        const items = typeof order.items === 'string' ? JSON.parse(order.items) : order.items;
        if (Array.isArray(items) && items.length > 0) {
            const sum = items.reduce((acc, item) => acc + (parseInt(item?.qty, 10) || 0), 0);
            if (sum > 0) return sum;
        }
    } catch {
        // Fallback to order.qty
    }
    return parseInt(order.qty, 10) || 0;
}

function buildCategoryPath(tx) {
    const parts = [tx.category_group, tx.category, tx.category_sub].filter(Boolean);
    return parts.join(' > ') || tx.category || '-';
}

function getTxTypeLabel(tx) {
    if (tx.type === 'dp') return 'DP / Cicilan';
    if (tx.type === 'pelunasan') return 'Pelunasan';
    if (tx.category_group === 'HPP') return 'HPP Produksi';
    return 'Manual';
}

function isOrderMatchDate(order, { year = '', month = '', day = '' }) {
    const rawDate = (order.tanggal && String(order.tanggal).trim()) || order.created_at || '';
    if (year && rawDate.slice(0, 4) !== year) return false;
    if (month && rawDate.slice(5, 7) !== String(month).padStart(2, '0')) return false;
    if (day && rawDate.slice(8, 10) !== String(day).padStart(2, '0')) return false;
    return true;
}

function computeOrderProfitEntry(db, order) {
    const orderTxs = db.prepare(`
        SELECT * FROM transactions
        WHERE order_id = ? AND deleted_at IS NULL
        ORDER BY date ASC, id ASC
    `).all(order.id);

    const totalHpp = orderTxs
        .filter(t => t.category_group === 'HPP')
        .reduce((sum, t) => sum + (Number(t.amount_out) || 0), 0);

    const txIncome = orderTxs.reduce((sum, t) => sum + (Number(t.amount_in) || 0), 0);
    const payStatus = getOrderPaymentStatus(order);
    const totalIncome = Math.max(txIncome, payStatus.totalPaid);
    const totalHarga = Number(order.price) || 0;
    const diikhlaskan = payStatus.diikhlaskan || 0;
    const sisaTagihan = payStatus.sisa || 0;
    const labaAktual = totalIncome - totalHpp;
    const margin = totalHarga > 0 ? Math.round((labaAktual / totalHarga) * 1000) / 10 : 0;

    return {
        order_id: order.id,
        tanggal: (order.tanggal && String(order.tanggal).trim()) || (order.created_at || '').slice(0, 10),
        customer: order.customer || '-',
        product: order.product || '-',
        qty: getOrderQty(order),
        totalHarga,
        totalIncome,
        sisaTagihan,
        diikhlaskan,
        totalHpp,
        labaAktual,
        margin,
        isLunas: payStatus.isLunas,
        paymentStatus: payStatus.status,
        paymentLabel: payStatus.label,
        created_at: order.created_at || '',
    };
}

/**
 * Queries and aggregates complete Executive Report data (Blok A Period Performance +
 * Blok B Cash Balances, Receivables & Investor ROI + Detailed tables for 5 Excel sheets).
 */
export function getExecutiveReportData(db, { year = '', month = '', user = null } = {}) {
    const paddedMonth = month ? String(month).padStart(2, '0') : '';

    // 1. Order filter
    let orderDateFilter = ' AND deleted_at IS NULL';
    const orderDateParams = [];
    if (year) {
        orderDateFilter += " AND substr(COALESCE(NULLIF(tanggal, ''), created_at), 1, 4) = ?";
        orderDateParams.push(year);
    }
    if (paddedMonth) {
        orderDateFilter += " AND substr(COALESCE(NULLIF(tanggal, ''), created_at), 6, 2) = ?";
        orderDateParams.push(paddedMonth);
    }

    const periodOrders = db.prepare(`
        SELECT * FROM orders
        WHERE 1=1${orderDateFilter}
        ORDER BY COALESCE(NULLIF(tanggal, ''), created_at) DESC, id DESC
    `).all(...orderDateParams);

    let totalQty = 0;
    let activeOrders = 0;
    let completedOrders = 0;
    let omzetTarget = 0;
    let lunasCount = 0;
    let belumLunasCount = 0;
    let totalBelumLunas = 0;
    let macetCount = 0;
    let totalPiutangMacet = 0;
    let diikhlaskanCount = 0;
    let totalPiutangDiikhlaskan = 0;
    const unpaidOrders = [];

    const enrichedOrders = periodOrders.map((o) => {
        const qty = getOrderQty(o);
        const payStatus = getOrderPaymentStatus(o);
        totalQty += qty;
        omzetTarget += Number(o.price) || 0;
        if (o.status === 'baru' || o.status === 'proses') activeOrders += 1;
        if (o.status === 'selesai' || o.status === 'dikirim') completedOrders += 1;

        if (payStatus.status === 'lunas') {
            lunasCount += 1;
        } else if (payStatus.status === 'diikhlaskan') {
            diikhlaskanCount += 1;
            totalPiutangDiikhlaskan += payStatus.diikhlaskan;
        } else if (payStatus.status === 'macet') {
            macetCount += 1;
            totalPiutangMacet += payStatus.sisa;
            unpaidOrders.push({
                id: o.id,
                tanggal: (o.tanggal && String(o.tanggal).trim()) || (o.created_at || '').slice(0, 10),
                customer: o.customer || '-',
                product: o.product || '-',
                totalHarga: Number(o.price) || 0,
                sudahBayar: payStatus.totalPaid,
                sisaTagihan: payStatus.sisa,
                statusLabel: payStatus.label,
            });
        } else {
            belumLunasCount += 1;
            totalBelumLunas += payStatus.sisa;
            unpaidOrders.push({
                id: o.id,
                tanggal: (o.tanggal && String(o.tanggal).trim()) || (o.created_at || '').slice(0, 10),
                customer: o.customer || '-',
                product: o.product || '-',
                totalHarga: Number(o.price) || 0,
                sudahBayar: payStatus.totalPaid,
                sisaTagihan: payStatus.sisa,
                statusLabel: payStatus.label,
            });
        }

        return {
            id: o.id,
            tanggal: (o.tanggal && String(o.tanggal).trim()) || (o.created_at || '').slice(0, 10),
            deadline: o.deadline || '-',
            customer: o.customer || '-',
            product: o.product || '-',
            qty,
            price: Number(o.price) || 0,
            dp: Number(o.dp) || 0,
            pelunasan: Number(o.pelunasan) || 0,
            sudahBayar: payStatus.totalPaid,
            sisaTagihan: payStatus.sisa,
            diikhlaskan: payStatus.diikhlaskan,
            paymentLabel: payStatus.label,
            statusLabel: ORDER_STATUS_LABELS[o.status] || o.status || '-',
        };
    });

    unpaidOrders.sort((a, b) => b.sisaTagihan - a.sisaTagihan);
    const omzetRealisasi = Math.max(0, omzetTarget - totalPiutangDiikhlaskan);

    // 2. Transactions in period
    let txFilter = ' AND t.deleted_at IS NULL';
    const txParams = [];
    if (year) {
        txFilter += ' AND substr(t.date, 1, 4) = ?';
        txParams.push(year);
    }
    if (paddedMonth) {
        txFilter += ' AND substr(t.date, 6, 2) = ?';
        txParams.push(paddedMonth);
    }

    const txRows = db.prepare(`
        SELECT t.*, o.customer AS order_customer, o.product AS order_product
        FROM transactions t
        LEFT JOIN orders o ON t.order_id = o.id
        WHERE 1=1${txFilter}
        ORDER BY t.date DESC, t.id DESC
    `).all(...txParams);

    let totalIn = 0;
    let totalOut = 0;
    const hppCatMap = new Map();

    const enrichedTransactions = txRows.map((t) => {
        const amtIn = Number(t.amount_in) || 0;
        const amtOut = Number(t.amount_out) || 0;
        totalIn += amtIn;
        totalOut += amtOut;

        if (amtOut > 0) {
            const label = t.category_group ? `${t.category_group} > ${t.category}` : (t.category || 'Lain-lain');
            const prev = hppCatMap.get(label) || { label, count: 0, total: 0 };
            prev.count += 1;
            prev.total += amtOut;
            hppCatMap.set(label, prev);
        }

        return {
            id: t.id,
            date: t.date || '-',
            order_id: t.order_id || '-',
            customer: t.customer || t.order_customer || '-',
            type_label: getTxTypeLabel(t),
            category_path: buildCategoryPath(t),
            hpp_detail_text: formatHppDetail(t.hpp_details),
            description: t.description || '-',
            amount_in: amtIn,
            amount_out: amtOut,
        };
    });

    const grossProfit = totalIn - totalOut;
    const hppBreakdown = Array.from(hppCatMap.values())
        .sort((a, b) => b.total - a.total)
        .map((item) => ({
            ...item,
            pct: totalOut > 0 ? Math.round((item.total / totalOut) * 1000) / 10 : 0,
        }));

    // 3. Visible expenses in period
    let expPeriodFilter = ` WHERE ${VISIBLE_EXPENSE_COND}`;
    const expPeriodParams = [];
    if (year) {
        expPeriodFilter += ' AND substr(e.date, 1, 4) = ?';
        expPeriodParams.push(year);
    }
    if (paddedMonth) {
        expPeriodFilter += ' AND substr(e.date, 6, 2) = ?';
        expPeriodParams.push(paddedMonth);
    }

    const expRows = db.prepare(`
        SELECT e.*
        FROM expenses e
        LEFT JOIN transactions src_tx ON e.source_transaction_id = src_tx.id
        ${expPeriodFilter}
        ORDER BY e.date DESC, e.id DESC
    `).all(...expPeriodParams);

    let settledExpensesTotal = 0;
    let settledBank = 0;
    let settledCash = 0;
    let pendingRoiPeriodTotal = 0;
    let pendingRoiPeriodCount = 0;
    const expCatMap = new Map();

    const enrichedExpenses = expRows.map((e) => {
        const amt = Number(e.amount) || 0;
        const isPending = e.setor_status === 'belum';
        let parsedRoi = null;
        if (e.roi_details) {
            try {
                parsedRoi = typeof e.roi_details === 'string' ? JSON.parse(e.roi_details) : e.roi_details;
            } catch {
                parsedRoi = null;
            }
        }

        if (isPending) {
            pendingRoiPeriodTotal += amt;
            pendingRoiPeriodCount += 1;
        } else {
            settledExpensesTotal += amt;
            if (e.source === 'bank') settledBank += amt;
            else settledCash += amt;

            const catLabel = e.category || 'Lain-lain';
            const prev = expCatMap.get(catLabel) || { category: catLabel, count: 0, total: 0 };
            prev.count += 1;
            prev.total += amt;
            expCatMap.set(catLabel, prev);
        }

        return {
            id: e.id,
            date: e.date || '-',
            category: e.category || '-',
            description: e.description || '-',
            source_label: e.source === 'bank' ? 'Bank' : 'Cash',
            status_label: isPending ? 'Belum Setor' : 'Sudah Setor',
            roi_investor: parsedRoi?.investor || '-',
            amount: amt,
        };
    });

    const netProfit = grossProfit - settledExpensesTotal;
    const expenseBreakdown = Array.from(expCatMap.values())
        .sort((a, b) => b.total - a.total)
        .map((item) => ({
            ...item,
            pct: settledExpensesTotal > 0 ? Math.round((item.total / settledExpensesTotal) * 1000) / 10 : 0,
        }));

    // 4. Blok B — Cumulative Cash & Bank Balances (identical formula to /api/expenses)
    const settings = db.prepare('SELECT * FROM expense_settings WHERE id = 1').get();
    const startingDate = settings?.starting_date || '1970-01-01';
    const startingBank = Number(settings?.starting_bank) || 0;
    const startingCash = Number(settings?.starting_cash) || 0;

    const txSinceStart = db.prepare(`
        SELECT COALESCE(SUM(amount_in), 0) AS total_in, COALESCE(SUM(amount_out), 0) AS total_out
        FROM transactions
        WHERE deleted_at IS NULL AND date >= ?
    `).get(startingDate);
    const grossProfitSinceStart = (txSinceStart.total_in || 0) - (txSinceStart.total_out || 0);

    const expSinceStart = db.prepare(`
        SELECT
            COALESCE(SUM(CASE WHEN e.source = 'bank' THEN e.amount ELSE 0 END), 0) AS bank_out,
            COALESCE(SUM(CASE WHEN e.source = 'cash' THEN e.amount ELSE 0 END), 0) AS cash_out
        FROM expenses e
        LEFT JOIN transactions src_tx ON e.source_transaction_id = src_tx.id
        WHERE e.date >= ? AND COALESCE(e.setor_status, 'sudah') = 'sudah'
    `).get(startingDate);

    const allocTotals = db.prepare(`
        SELECT COALESCE(SUM(bank_delta), 0) AS bank_alloc, COALESCE(SUM(cash_delta), 0) AS cash_alloc
        FROM expense_transfers
        WHERE type = 'allocation' AND date >= ?
    `).get(startingDate);

    const transferTotals = db.prepare(`
        SELECT COALESCE(SUM(bank_delta), 0) AS bank_transfer, COALESCE(SUM(cash_delta), 0) AS cash_transfer
        FROM expense_transfers
        WHERE type = 'transfer' AND date >= ?
    `).get(startingDate);

    const bazaarTotals = db.prepare(`
        SELECT COALESCE(SUM(bank_delta), 0) AS bank_bazaar, COALESCE(SUM(cash_delta), 0) AS cash_bazaar
        FROM expense_transfers
        WHERE type = 'bazaar_income' AND date >= ?
    `).get(startingDate);

    const allocatedBank = allocTotals.bank_alloc || 0;
    const allocatedCash = allocTotals.cash_alloc || 0;
    const bankBalance = startingBank + allocatedBank + (transferTotals.bank_transfer || 0) + (bazaarTotals.bank_bazaar || 0) - (expSinceStart.bank_out || 0);
    const cashBalance = startingCash + allocatedCash + (transferTotals.cash_transfer || 0) + (bazaarTotals.cash_bazaar || 0) - (expSinceStart.cash_out || 0);
    const unallocatedProfit = grossProfitSinceStart - (allocatedBank + allocatedCash);
    const totalNetProfitBalance = bankBalance + cashBalance + unallocatedProfit;

    // 5. ROI Investor Summary (cumulative pending + period & cumulative settled)
    const roiConfig = getRoiConfig(db);
    const allRoiRows = db.prepare(`
        SELECT e.*
        FROM expenses e
        LEFT JOIN transactions src_tx ON e.source_transaction_id = src_tx.id
        WHERE (e.category = 'Biaya ROI Mesin' OR e.roi_details IS NOT NULL)
          AND ${VISIBLE_EXPENSE_COND}
        ORDER BY e.date DESC, e.id DESC
    `).all();

    const investorMap = new Map();
    const ensureInvestor = (invName) => {
        if (!investorMap.has(invName)) {
            investorMap.set(invName, {
                investor: invName,
                pendingTotal: 0,
                pendingCount: 0,
                settledPeriodTotal: 0,
                settledAllTotal: 0,
            });
        }
        return investorMap.get(invName);
    };

    for (const m of roiConfig.machines) {
        if (m.is_active === 1 && m.investor_name) {
            ensureInvestor(m.investor_name);
        }
    }

    let roiTotalPending = 0;
    let roiTotalPendingCount = 0;
    for (const row of allRoiRows) {
        let parsed = null;
        try {
            parsed = typeof row.roi_details === 'string' ? JSON.parse(row.roi_details) : row.roi_details;
        } catch {
            parsed = null;
        }
        const invName = parsed?.investor || 'Lainnya';
        const entry = ensureInvestor(invName);
        const amt = Number(row.amount) || 0;
        const status = row.setor_status === 'belum' ? 'belum' : 'sudah';
        const rowDate = row.date || '';
        const matchesPeriod = (!year || rowDate.slice(0, 4) === year) && (!paddedMonth || rowDate.slice(5, 7) === paddedMonth);

        if (status === 'belum') {
            entry.pendingTotal += amt;
            entry.pendingCount += 1;
            roiTotalPending += amt;
            roiTotalPendingCount += 1;
        } else {
            entry.settledAllTotal += amt;
            if (matchesPeriod) {
                entry.settledPeriodTotal += amt;
            }
        }
    }

    // 6. Order Profit/Loss for period orders (aligned with period omzet & order list)
    const orderProfitList = periodOrders.map((order) => computeOrderProfitEntry(db, order));

    return {
        meta: {
            periodLabel: formatPeriodLabel(year, paddedMonth),
            filePeriodSlug: buildPeriodSlug(year, paddedMonth),
            printedAt: formatPrintedAt(),
            printedBy: user?.display_name || user?.username || 'Superadmin',
        },
        period: {
            totalOrders: periodOrders.length,
            totalQty,
            activeOrders,
            completedOrders,
            omzetTarget,
            omzetRealisasi,
            totalIn,
            totalOut,
            grossProfit,
            settledExpensesTotal,
            settledBank,
            settledCash,
            netProfit,
            pendingRoiPeriodTotal,
            pendingRoiPeriodCount,
            hppBreakdown,
            expenseBreakdown,
        },
        balances: {
            startingDate,
            startingBank,
            startingCash,
            bankBalance,
            cashBalance,
            unallocatedProfit,
            totalNetProfitBalance,
        },
        receivables: {
            lunasCount,
            belumLunasCount,
            totalBelumLunas,
            macetCount,
            totalPiutangMacet,
            diikhlaskanCount,
            totalPiutangDiikhlaskan,
            unpaidOrders,
        },
        roiInvestors: {
            totalPending: roiTotalPending,
            totalPendingCount: roiTotalPendingCount,
            investors: Array.from(investorMap.values()),
        },
        orderProfitList,
        transactions: enrichedTransactions,
        expenses: enrichedExpenses,
        orders: enrichedOrders,
    };
}

/**
 * Queries and aggregates Finance (Arus Kas + Laba/Rugi Pesanan) export data
 * matching the active filter bar state in FinancePage.js without pagination truncation.
 */
export function getFinanceExportData(db, { year = '', month = '', day = '', type = '', search = '', user = null } = {}) {
    const paddedMonth = month ? String(month).padStart(2, '0') : '';
    const paddedDay = day ? String(day).padStart(2, '0') : '';
    const cleanSearch = String(search || '').trim();

    let tDateFilter = ' AND t.deleted_at IS NULL';
    const dateParams = [];
    if (year) {
        tDateFilter += ' AND substr(t.date, 1, 4) = ?';
        dateParams.push(year);
    }
    if (paddedMonth) {
        tDateFilter += ' AND substr(t.date, 6, 2) = ?';
        dateParams.push(paddedMonth);
    }
    if (paddedDay) {
        tDateFilter += ' AND substr(t.date, 9, 2) = ?';
        dateParams.push(paddedDay);
    }

    const rawTxs = db.prepare(`
        SELECT t.*, o.customer AS order_customer, o.product AS order_product,
               o.price AS order_price, o.dp AS order_dp, o.pelunasan AS order_pelunasan
        FROM transactions t
        LEFT JOIN orders o ON t.order_id = o.id
        WHERE 1=1${tDateFilter}
        ORDER BY t.date DESC, t.created_at DESC, t.id DESC
    `).all(...dateParams);

    const filteredTxs = rawTxs.filter((t) => {
        if (type === 'dp') {
            if (t.type !== 'dp') return false;
            const orderPrice = Number(t.order_price) || 0;
            const orderPaid = (Number(t.order_dp) || 0) + (Number(t.order_pelunasan) || 0);
            if (orderPrice > 0 && orderPaid >= orderPrice) return false;
        } else if (type === 'pelunasan') {
            const orderPrice = Number(t.order_price) || 0;
            const orderPaid = (Number(t.order_dp) || 0) + (Number(t.order_pelunasan) || 0);
            const isLegacyFullDp = t.type === 'dp' && (Number(t.order_pelunasan) || 0) === 0 && orderPrice > 0 && orderPaid >= orderPrice;
            if (t.type !== 'pelunasan' && !isLegacyFullDp) return false;
        } else if (type && type !== 'profit' && (t.type || 'manual') !== type) {
            return false;
        }

        if (cleanSearch) {
            const q = cleanSearch.toLowerCase();
            const searchFields = [
                t.description,
                t.customer,
                t.order_customer,
                t.category,
                t.category_group,
                t.category_sub,
                t.date,
                t.order_id,
            ].filter(Boolean).join(' ').toLowerCase();
            if (!searchFields.includes(q)) return false;
        }
        return true;
    });

    let txTotalIn = 0;
    let txTotalOut = 0;
    const transactions = filteredTxs.map((t) => {
        const amtIn = Number(t.amount_in) || 0;
        const amtOut = Number(t.amount_out) || 0;
        txTotalIn += amtIn;
        txTotalOut += amtOut;
        return {
            id: t.id,
            date: t.date || '-',
            order_id: t.order_id || '-',
            customer: t.customer || t.order_customer || '-',
            type_label: getTxTypeLabel(t),
            category_path: buildCategoryPath(t),
            hpp_detail_text: formatHppDetail(t.hpp_details),
            description: t.description || '-',
            amount_in: amtIn,
            amount_out: amtOut,
        };
    });

    // Order Profit/Loss sheet (all active orders with at least 1 active HPP tx, even amount_out = 0 for internal sewing)
    const orderHppRows = db.prepare(`
        SELECT DISTINCT t.order_id
        FROM transactions t
        WHERE t.order_id IS NOT NULL AND t.category_group = 'HPP' AND t.deleted_at IS NULL
    `).all();

    const orderProfitList = [];
    for (const row of orderHppRows) {
        const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(row.order_id);
        if (!order || order.deleted_at) continue;
        if (!isOrderMatchDate(order, { year, month: paddedMonth, day: paddedDay })) continue;

        if (cleanSearch) {
            const q = cleanSearch.toLowerCase();
            const matchText = [order.id, order.customer, order.product].filter(Boolean).join(' ').toLowerCase();
            if (!matchText.includes(q)) continue;
        }

        orderProfitList.push(computeOrderProfitEntry(db, order));
    }

    orderProfitList.sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));

    let totalHarga = 0;
    let totalIncome = 0;
    let totalSisa = 0;
    let totalDiikhlaskan = 0;
    let totalHpp = 0;
    let totalLabaAktual = 0;
    let lunasCount = 0;

    for (const op of orderProfitList) {
        totalHarga += op.totalHarga;
        totalIncome += op.totalIncome;
        totalSisa += op.sisaTagihan;
        totalDiikhlaskan += op.diikhlaskan;
        totalHpp += op.totalHpp;
        totalLabaAktual += op.labaAktual;
        if (op.isLunas) lunasCount += 1;
    }

    const avgMargin = totalHarga > 0 ? Math.round((totalLabaAktual / totalHarga) * 1000) / 10 : 0;

    const filterParts = [];
    const periodLabel = formatPeriodLabel(year, paddedMonth, paddedDay);
    filterParts.push(`Periode: ${periodLabel}`);
    if (type) {
        const typeNames = {
            manual: 'Manual',
            dp: 'DP / Cicilan',
            pelunasan: 'Pelunasan',
            profit: 'Laba/Rugi Pesanan',
        };
        filterParts.push(`Tipe: ${typeNames[type] || type}`);
    }
    if (cleanSearch) filterParts.push(`Cari: "${cleanSearch}"`);

    return {
        meta: {
            periodLabel,
            filePeriodSlug: buildPeriodSlug(year, paddedMonth, paddedDay),
            filterSummary: filterParts.join(' | '),
            printedAt: formatPrintedAt(),
            printedBy: user?.display_name || user?.username || 'Superadmin',
        },
        txSummary: {
            count: transactions.length,
            totalIn: txTotalIn,
            totalOut: txTotalOut,
            netBalance: txTotalIn - txTotalOut,
        },
        profitSummary: {
            orderCount: orderProfitList.length,
            lunasCount,
            totalHarga,
            totalIncome,
            totalSisa,
            totalDiikhlaskan,
            totalHpp,
            totalLabaAktual,
            avgMargin,
        },
        transactions,
        orderProfitList,
    };
}

/**
 * Queries and aggregates Orders & Receivables export data matching OrdersPage filters.
 */
export function getOrdersExportData(db, { year = '', month = '', status = '', payment = '', search = '', user = null } = {}) {
    const paddedMonth = month ? String(month).padStart(2, '0') : '';
    const cleanSearch = String(search || '').trim();
    const cleanStatus = status && status !== 'all' ? status : '';

    let where = ' WHERE deleted_at IS NULL';
    const params = [];

    if (cleanStatus) {
        where += ' AND status = ?';
        params.push(cleanStatus);
    }
    if (year) {
        where += " AND substr(COALESCE(NULLIF(tanggal, ''), created_at), 1, 4) = ?";
        params.push(year);
    }
    if (paddedMonth) {
        where += " AND substr(COALESCE(NULLIF(tanggal, ''), created_at), 6, 2) = ?";
        params.push(paddedMonth);
    }
    if (cleanSearch) {
        const q = `%${cleanSearch.toLowerCase()}%`;
        where += " AND (LOWER(id) LIKE ? OR LOWER(customer) LIKE ? OR LOWER(product) LIKE ? OR LOWER(COALESCE(company, '')) LIKE ? OR LOWER(COALESCE(phone, '')) LIKE ?)";
        params.push(q, q, q, q, q);
    }

    const rawOrders = db.prepare(`
        SELECT * FROM orders
        ${where}
        ORDER BY COALESCE(NULLIF(tanggal, ''), created_at) DESC, id DESC
    `).all(...params);

    let enriched = rawOrders.map((o) => {
        const payStatus = getOrderPaymentStatus(o);
        return {
            id: o.id,
            tanggal: (o.tanggal && String(o.tanggal).trim()) || (o.created_at || '').slice(0, 10),
            deadline: o.deadline || '-',
            customer: o.customer || '-',
            phone: o.phone || '-',
            product: o.product || '-',
            qty: getOrderQty(o),
            price: Number(o.price) || 0,
            dp: Number(o.dp) || 0,
            pelunasan: Number(o.pelunasan) || 0,
            sudahBayar: payStatus.totalPaid,
            sisaTagihan: payStatus.sisa,
            diikhlaskan: payStatus.diikhlaskan,
            paymentStatus: payStatus.status,
            paymentLabel: payStatus.label,
            statusLabel: ORDER_STATUS_LABELS[o.status] || o.status || '-',
        };
    });

    if (payment) {
        enriched = enriched.filter(o => o.paymentStatus === payment);
    }

    const summary = {
        totalOrders: enriched.length,
        totalQty: 0,
        totalHarga: 0,
        totalDp: 0,
        totalPelunasan: 0,
        totalPaid: 0,
        totalSisa: 0,
        totalDiikhlaskan: 0,
        lunasCount: 0,
        belumLunasCount: 0,
        macetCount: 0,
        diikhlaskanCount: 0,
    };

    for (const o of enriched) {
        summary.totalQty += o.qty;
        summary.totalHarga += o.price;
        summary.totalDp += o.dp;
        summary.totalPelunasan += o.pelunasan;
        summary.totalPaid += o.sudahBayar;
        summary.totalSisa += o.sisaTagihan;
        summary.totalDiikhlaskan += o.diikhlaskan;
        if (o.paymentStatus === 'lunas') summary.lunasCount += 1;
        else if (o.paymentStatus === 'belum_lunas') summary.belumLunasCount += 1;
        else if (o.paymentStatus === 'macet') summary.macetCount += 1;
        else if (o.paymentStatus === 'diikhlaskan') summary.diikhlaskanCount += 1;
    }

    const periodLabel = formatPeriodLabel(year, paddedMonth);
    const filterParts = [`Periode: ${periodLabel}`];
    if (cleanStatus) filterParts.push(`Produksi: ${ORDER_STATUS_LABELS[cleanStatus] || cleanStatus}`);
    if (payment) {
        const payLabels = { lunas: 'Lunas', belum_lunas: 'Belum Lunas', macet: 'Piutang Macet', diikhlaskan: 'Diikhlaskan' };
        filterParts.push(`Pembayaran: ${payLabels[payment] || payment}`);
    }
    if (cleanSearch) filterParts.push(`Cari: "${cleanSearch}"`);

    return {
        meta: {
            periodLabel,
            filePeriodSlug: buildPeriodSlug(year, paddedMonth),
            filterSummary: filterParts.join(' | '),
            printedAt: formatPrintedAt(),
            printedBy: user?.display_name || user?.username || 'Superadmin',
        },
        summary,
        orders: enriched,
    };
}

/**
 * Queries and aggregates Customer Loyalty & Ranking export data (read-only).
 */
export function getCustomersExportData(db, { year = '', month = '', search = '', sort = 'spent', user = null } = {}) {
    const paddedMonth = month ? String(month).padStart(2, '0') : '';
    const cleanSearch = String(search || '').trim();

    const dateWhere = ['deleted_at IS NULL', "customer IS NOT NULL AND TRIM(customer) != ''"];
    const dateParams = [];
    if (year) {
        dateWhere.push("substr(COALESCE(NULLIF(tanggal, ''), created_at), 1, 4) = ?");
        dateParams.push(year);
    }
    if (paddedMonth) {
        dateWhere.push("substr(COALESCE(NULLIF(tanggal, ''), created_at), 6, 2) = ?");
        dateParams.push(paddedMonth);
    }

    // Read base customers table + any active order customers not yet synced
    const dbCustomers = db.prepare('SELECT * FROM customers').all();
    const customerMap = new Map();
    for (const c of dbCustomers) {
        const key = String(c.name || '').trim().toLowerCase();
        if (key && !customerMap.has(key)) {
            customerMap.set(key, {
                name: c.name.trim(),
                company: c.company || '',
                phone: c.phone || '',
                address: c.address || '',
            });
        }
    }

    const activeOrdersAll = db.prepare(`
        SELECT customer, company, phone, address
        FROM orders
        WHERE deleted_at IS NULL AND customer IS NOT NULL AND TRIM(customer) != ''
    `).all();
    const activeNameKeys = new Set();
    for (const ao of activeOrdersAll) {
        const key = String(ao.customer || '').trim().toLowerCase();
        if (!key) continue;
        activeNameKeys.add(key);
        if (!customerMap.has(key)) {
            customerMap.set(key, {
                name: ao.customer.trim(),
                company: ao.company || '',
                phone: ao.phone || '',
                address: ao.address || '',
            });
        }
    }

    // Mirror /api/customers behavior: keep only customers with >= 1 active order
    const allCustomers = Array.from(customerMap.entries())
        .filter(([key]) => activeNameKeys.has(key))
        .map(([, val]) => val);

    const periodOrders = db.prepare(`
        SELECT customer, qty, price, items, COALESCE(NULLIF(tanggal, ''), created_at) AS order_date
        FROM orders
        WHERE ${dateWhere.join(' AND ')}
    `).all(...dateParams);

    const statsByCustomer = new Map();
    for (const ord of periodOrders) {
        const key = String(ord.customer || '').trim().toLowerCase();
        if (!key) continue;
        const prev = statsByCustomer.get(key) || { orderCount: 0, totalQty: 0, totalSpent: 0, latestOrder: '' };
        prev.orderCount += 1;
        prev.totalQty += getOrderQty(ord);
        prev.totalSpent += Number(ord.price) || 0;
        const dStr = String(ord.order_date || '');
        if (dStr > prev.latestOrder) prev.latestOrder = dStr;
        statsByCustomer.set(key, prev);
    }

    let enriched = allCustomers
        .filter((c) => {
            if (!cleanSearch) return true;
            const q = cleanSearch.toLowerCase();
            return [c.name, c.company, c.phone].filter(Boolean).join(' ').toLowerCase().includes(q);
        })
        .map((c) => {
            const key = c.name.toLowerCase();
            const st = statsByCustomer.get(key) || { orderCount: 0, totalQty: 0, totalSpent: 0, latestOrder: '' };
            const averageOrderValue = st.orderCount > 0 ? Math.round(st.totalSpent / st.orderCount) : 0;
            return {
                name: c.name,
                company: c.company || '-',
                phone: c.phone || '-',
                address: c.address || '-',
                orderCount: st.orderCount,
                totalQty: st.totalQty,
                totalSpent: st.totalSpent,
                averageOrderValue,
                latestOrder: st.latestOrder ? st.latestOrder.slice(0, 10) : '-',
            };
        });

    if (year || paddedMonth) {
        enriched = enriched.filter(c => c.orderCount > 0);
    }

    if (sort === 'qty') {
        enriched.sort((a, b) => (b.totalQty - a.totalQty) || (b.totalSpent - a.totalSpent) || (b.orderCount - a.orderCount));
    } else if (sort === 'orders') {
        enriched.sort((a, b) => (b.orderCount - a.orderCount) || (b.totalSpent - a.totalSpent) || (b.totalQty - a.totalQty));
    } else {
        enriched.sort((a, b) => (b.totalSpent - a.totalSpent) || (b.totalQty - a.totalQty) || (b.orderCount - a.orderCount));
    }

    enriched = enriched.map((c, idx) => ({ ...c, rank: idx + 1 }));

    const totalOrders = enriched.reduce((s, c) => s + c.orderCount, 0);
    const totalQty = enriched.reduce((s, c) => s + c.totalQty, 0);
    const totalRevenue = enriched.reduce((s, c) => s + c.totalSpent, 0);

    const periodLabel = formatPeriodLabel(year, paddedMonth);
    const sortLabels = { spent: 'Total Belanja', qty: 'Total Qty', orders: 'Jumlah Order' };
    const filterParts = [`Periode: ${periodLabel}`, `Urut: ${sortLabels[sort] || 'Total Belanja'}`];
    if (cleanSearch) filterParts.push(`Cari: "${cleanSearch}"`);

    return {
        meta: {
            periodLabel,
            filePeriodSlug: buildPeriodSlug(year, paddedMonth),
            filterSummary: filterParts.join(' | '),
            printedAt: formatPrintedAt(),
            printedBy: user?.display_name || user?.username || 'Superadmin',
        },
        summary: {
            totalCustomers: enriched.length,
            totalOrders,
            totalQty,
            totalRevenue,
            topCustomerName: enriched[0]?.name || '-',
        },
        customers: enriched,
    };
}

/**
 * Queries and aggregates Work Order / Production summary export data (tabular, no design images).
 */
export function getWorkOrdersExportData(db, { year = '', month = '', day = '', search = '', user = null } = {}) {
    const paddedMonth = month ? String(month).padStart(2, '0') : '';
    const paddedDay = day ? String(day).padStart(2, '0') : '';
    const cleanSearch = String(search || '').trim();

    let where = ' WHERE w.deleted_at IS NULL';
    const params = [];
    if (cleanSearch) {
        const s = `%${cleanSearch}%`;
        where += ' AND (w.wo_number LIKE ? OR w.order_id LIKE ? OR w.customer LIKE ? OR w.team_name LIKE ?)';
        params.push(s, s, s, s);
    }

    const rows = db.prepare(`
        SELECT w.*, o.status AS order_status, o.deadline AS order_deadline,
               o.product AS order_product, o.qty AS order_qty, o.items AS order_items
        FROM work_orders w
        LEFT JOIN orders o ON w.order_id = o.id
        ${where}
        ORDER BY w.id DESC
    `).all(...params);

    const parseJson = (raw, fallback) => {
        if (raw && typeof raw === 'object') return raw;
        try { return JSON.parse(raw || ''); } catch { return fallback; }
    };

    const filtered = [];
    for (const r of rows) {
        const dt = parseJson(r.data_transaksi, {});
        const celana = parseJson(r.spesifikasi_celana, {});
        const ukuran = parseJson(r.data_ukuran, {});

        if (year || paddedMonth || paddedDay) {
            const tgl = dt?.tanggal_masuk || r.created_at || '';
            if (!tgl) continue;
            const datePart = String(tgl).split(' ')[0].split('T')[0];
            const parts = datePart.split('-');
            if (parts.length < 3) continue;
            const [woY, woM, woD] = parts;
            if (year && woY !== year) continue;
            if (paddedMonth && woM !== paddedMonth) continue;
            if (paddedDay && woD !== paddedDay) continue;
        }

        const hasCelana = Boolean(celana?.has_celana);
        const qtyVal = parseInt(ukuran?.grand_total, 10)
            || getOrderQty({ qty: r.order_qty, items: r.order_items })
            || 0;
        const statusKey = r.order_status || r.status || 'pending';
        const estimasi = dt?.estimasi_hari ? ` (${dt.estimasi_hari}h)` : '';
        const targetKeluarRaw = dt?.tanggal_keluar || r.order_deadline || '-';

        filtered.push({
            wo_number: r.wo_number || '-',
            order_id: r.order_id || '-',
            tanggal_masuk: dt?.tanggal_masuk || (r.created_at || '').slice(0, 10) || '-',
            tanggal_keluar: targetKeluarRaw !== '-' ? `${targetKeluarRaw}${estimasi}` : '-',
            project_name: dt?.nama_project || r.team_name || r.order_product || '-',
            customer: r.customer || '-',
            bahan: dt?.bahan || '-',
            jenis: hasCelana ? 'Stel Celana' : 'Baju Saja',
            has_celana: hasCelana,
            qty: qtyVal,
            status_label: ORDER_STATUS_LABELS[statusKey] || statusKey,
            notes: r.notes || '-',
        });
    }

    let totalPcs = 0;
    let stelCelanaCount = 0;
    let bajuSajaCount = 0;
    for (const wo of filtered) {
        totalPcs += wo.qty;
        if (wo.has_celana) stelCelanaCount += 1;
        else bajuSajaCount += 1;
    }

    const periodLabel = formatPeriodLabel(year, paddedMonth, paddedDay);
    const filterParts = [`Periode: ${periodLabel}`];
    if (cleanSearch) filterParts.push(`Cari: "${cleanSearch}"`);

    return {
        meta: {
            periodLabel,
            filePeriodSlug: buildPeriodSlug(year, paddedMonth, paddedDay),
            filterSummary: filterParts.join(' | '),
            printedAt: formatPrintedAt(),
            printedBy: user?.display_name || user?.username || 'Superadmin',
        },
        summary: {
            totalWorkOrders: filtered.length,
            totalPcs,
            stelCelanaCount,
            bajuSajaCount,
        },
        workOrders: filtered,
    };
}
