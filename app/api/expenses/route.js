import getDb from '@/lib/db';
import { getRoiConfig } from '@/lib/roi';
import { NextResponse } from 'next/server';
import { requireSuperadmin } from '@/lib/auth';

export const EXPENSE_CATEGORIES = [
    'Biaya Transfer & Adm Bank',
    'Biaya Lain-lain',
    'Biaya Iklan',
    'Biaya Listrik, Wifi, dan Kuota',
    'Biaya Social Media',
    'Biaya R&D',
    'Biaya Gaji',
    'Makan Siang',
    'Zakat, Shodaqah dan Sponsorship',
    'Biaya ROI Mesin',
];

export async function GET(request) {
    try {
        const db = getDb();
        const { searchParams } = new URL(request.url);
        const year = searchParams.get('year') || '';
        const month = searchParams.get('month') || '';
        const category = searchParams.get('category') || '';
        const source = searchParams.get('source') || '';
        const search = (searchParams.get('search') || '').trim();

        // 1. Settings (Starting Point)
        let settings = db.prepare('SELECT * FROM expense_settings WHERE id = 1').get();
        if (!settings) {
            const today = new Date().toISOString().split('T')[0];
            db.prepare('INSERT INTO expense_settings (id, starting_bank, starting_cash, starting_date) VALUES (1, 0, 0, ?)').run(today);
            settings = db.prepare('SELECT * FROM expense_settings WHERE id = 1').get();
        }
        const startingDate = settings.starting_date || '1970-01-01';
        const startingBank = Number(settings.starting_bank) || 0;
        const startingCash = Number(settings.starting_cash) || 0;

        // 2. Akumulasi berjalan sejak startingDate (untuk Card Laba Bersih)
        const txSinceStart = db.prepare(`
            SELECT
                COALESCE(SUM(amount_in), 0) as total_in,
                COALESCE(SUM(amount_out), 0) as total_out
            FROM transactions
            WHERE deleted_at IS NULL AND date >= ?
        `).get(startingDate);
        const grossProfitSinceStart = (txSinceStart.total_in || 0) - (txSinceStart.total_out || 0);

        const expSinceStart = db.prepare(`
            SELECT
                COALESCE(SUM(CASE WHEN source = 'bank' THEN amount ELSE 0 END), 0) as bank_out,
                COALESCE(SUM(CASE WHEN source = 'cash' THEN amount ELSE 0 END), 0) as cash_out
            FROM expenses
            WHERE date >= ? AND COALESCE(setor_status, 'sudah') = 'sudah'
        `).get(startingDate);
        const expenseBankSinceStart = expSinceStart.bank_out || 0;
        const expenseCashSinceStart = expSinceStart.cash_out || 0;

        const pendingRoiSinceStart = db.prepare(`
            SELECT
                COALESCE(SUM(amount), 0) as pending_total,
                COUNT(*) as pending_count
            FROM expenses
            WHERE date >= ? AND setor_status = 'belum'
        `).get(startingDate);

        const allocTotals = db.prepare(`
            SELECT
                COALESCE(SUM(bank_delta), 0) as bank_alloc,
                COALESCE(SUM(cash_delta), 0) as cash_alloc
            FROM expense_transfers
            WHERE type = 'allocation' AND date >= ?
        `).get(startingDate);
        const allocatedBank = allocTotals.bank_alloc || 0;
        const allocatedCash = allocTotals.cash_alloc || 0;

        const transferTotals = db.prepare(`
            SELECT
                COALESCE(SUM(bank_delta), 0) as bank_transfer,
                COALESCE(SUM(cash_delta), 0) as cash_transfer
            FROM expense_transfers
            WHERE type = 'transfer' AND date >= ?
        `).get(startingDate);
        const transferBank = transferTotals.bank_transfer || 0;
        const transferCash = transferTotals.cash_transfer || 0;

        const bankBalance = startingBank + allocatedBank + transferBank - expenseBankSinceStart;
        const cashBalance = startingCash + allocatedCash + transferCash - expenseCashSinceStart;
        const unallocatedProfit = grossProfitSinceStart - (allocatedBank + allocatedCash);
        const totalNetProfitBalance = bankBalance + cashBalance + unallocatedProfit;

        // 3. Ringkasan Periode (sesuai filter year / month)
        let txFilter = ' AND deleted_at IS NULL';
        const txParams = [];
        let expPeriodFilter = ' WHERE 1=1';
        const expPeriodParams = [];

        if (year) {
            txFilter += ' AND substr(date, 1, 4) = ?';
            txParams.push(year);
            expPeriodFilter += ' AND substr(date, 1, 4) = ?';
            expPeriodParams.push(year);
        }
        if (month) {
            const paddedMonth = month.padStart(2, '0');
            txFilter += ' AND substr(date, 6, 2) = ?';
            txParams.push(paddedMonth);
            expPeriodFilter += ' AND substr(date, 6, 2) = ?';
            expPeriodParams.push(paddedMonth);
        }

        const periodTx = db.prepare(`
            SELECT
                COALESCE(SUM(amount_in), 0) as total_in,
                COALESCE(SUM(amount_out), 0) as total_out
            FROM transactions
            WHERE 1=1${txFilter}
        `).get(...txParams);
        const periodIn = periodTx.total_in || 0;
        const periodHpp = periodTx.total_out || 0;
        const periodGrossProfit = periodIn - periodHpp;

        const periodExpTotals = db.prepare(`
            SELECT
                COALESCE(SUM(amount), 0) as total_exp,
                COALESCE(SUM(CASE WHEN source = 'bank' THEN amount ELSE 0 END), 0) as bank_exp,
                COALESCE(SUM(CASE WHEN source = 'cash' THEN amount ELSE 0 END), 0) as cash_exp,
                COUNT(*) as count_exp
            FROM expenses
            ${expPeriodFilter} AND COALESCE(setor_status, 'sudah') = 'sudah'
        `).get(...expPeriodParams);
        const periodExpenses = periodExpTotals.total_exp || 0;
        const periodNetProfit = periodGrossProfit - periodExpenses;

        const periodPendingRoi = db.prepare(`
            SELECT
                COALESCE(SUM(amount), 0) as pending_total,
                COUNT(*) as pending_count
            FROM expenses
            ${expPeriodFilter} AND setor_status = 'belum'
        `).get(...expPeriodParams);

        // 4. Category breakdown untuk periode terpilih (hanya biaya yang sudah disetor)
        const catRows = db.prepare(`
            SELECT category, COALESCE(SUM(amount), 0) as total, COUNT(*) as count
            FROM expenses
            ${expPeriodFilter} AND COALESCE(setor_status, 'sudah') = 'sudah'
            GROUP BY category
            ORDER BY total DESC
        `).all(...expPeriodParams);

        // 5. List expenses dengan semua filter (year, month, category, source, search)
        let listFilter = expPeriodFilter;
        const listParams = [...expPeriodParams];
        if (category) {
            listFilter += ' AND category = ?';
            listParams.push(category);
        }
        if (source === 'bank' || source === 'cash') {
            listFilter += ' AND source = ?';
            listParams.push(source);
        }
        if (search) {
            listFilter += ' AND (LOWER(description) LIKE ? OR LOWER(category) LIKE ?)';
            const q = `%${search.toLowerCase()}%`;
            listParams.push(q, q);
        }

        const expenses = db.prepare(`
            SELECT * FROM expenses
            ${listFilter}
            ORDER BY date DESC, id DESC
        `).all(...listParams);

        // 6. Riwayat Alokasi & Pindah Dana (20 terakhir)
        const transfers = db.prepare(`
            SELECT * FROM expense_transfers
            ORDER BY date DESC, id DESC
            LIMIT 20
        `).all();

        // 7. Available years (gabungan expenses & transactions)
        const yearRows = db.prepare(`
            SELECT DISTINCT year FROM (
                SELECT substr(date, 1, 4) as year FROM expenses WHERE date IS NOT NULL AND length(date) >= 4
                UNION
                SELECT substr(date, 1, 4) as year FROM transactions WHERE deleted_at IS NULL AND date IS NOT NULL AND length(date) >= 4
            ) ORDER BY year DESC
        `).all();
        const currentYear = String(new Date().getFullYear());
        const yearsSet = new Set(yearRows.map(r => r.year).filter(Boolean));
        yearsSet.add(currentYear);
        const availableYears = Array.from(yearsSet).sort((a, b) => b.localeCompare(a));

        return NextResponse.json({
            settings: {
                starting_bank: startingBank,
                starting_cash: startingCash,
                starting_date: settings.starting_date || '',
                updated_at: settings.updated_at || '',
            },
            balance: {
                bankBalance,
                cashBalance,
                unallocatedProfit,
                totalNetProfitBalance,
                grossProfitSinceStart,
                expenseBankSinceStart,
                expenseCashSinceStart,
                totalExpenseSinceStart: expenseBankSinceStart + expenseCashSinceStart,
                pendingRoiTotal: pendingRoiSinceStart.pending_total || 0,
                pendingRoiCount: pendingRoiSinceStart.pending_count || 0,
            },
            period: {
                totalIn: periodIn,
                totalHpp: periodHpp,
                grossProfit: periodGrossProfit,
                totalExpenses: periodExpenses,
                bankExpenses: periodExpTotals.bank_exp || 0,
                cashExpenses: periodExpTotals.cash_exp || 0,
                expenseCount: periodExpTotals.count_exp || 0,
                netProfit: periodNetProfit,
                pendingRoiTotal: periodPendingRoi.pending_total || 0,
                pendingRoiCount: periodPendingRoi.pending_count || 0,
            },
            categoryBreakdown: catRows,
            expenses,
            transfers,
            availableYears,
            categories: EXPENSE_CATEGORIES,
            roiConfig: getRoiConfig(db),
        });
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

        const rawItems = Array.isArray(body.items) ? body.items : [body];
        if (rawItems.length === 0) {
            return NextResponse.json({ error: 'Tidak ada data biaya untuk disimpan.' }, { status: 400 });
        }

        const preparedItems = [];
        for (const item of rawItems) {
            const date = (item.date || '').trim();
            const category = (item.category || '').trim();
            const description = (item.description || '').trim();
            const source = item.source === 'bank' ? 'bank' : 'cash';
            const amount = parseInt(item.amount, 10);
            const setorStatus = item.setor_status === 'belum' ? 'belum' : 'sudah';
            const roiDetails = item.roi_details
                ? (typeof item.roi_details === 'string' ? item.roi_details : JSON.stringify(item.roi_details))
                : null;

            if (!date) {
                return NextResponse.json({ error: 'Tanggal biaya wajib diisi.' }, { status: 400 });
            }
            if (!category) {
                return NextResponse.json({ error: 'Kategori biaya wajib dipilih.' }, { status: 400 });
            }
            if (isNaN(amount) || amount <= 0 || amount > 999999999999999) {
                return NextResponse.json({ error: 'Nominal biaya harus lebih dari 0.' }, { status: 400 });
            }

            preparedItems.push({ date, category, description, amount, source, setorStatus, roiDetails });
        }

        const insertStmt = db.prepare(`
            INSERT INTO expenses (date, category, description, amount, source, setor_status, roi_details)
            VALUES (?, ?, ?, ?, ?, ?, ?)
        `);

        const createdIds = db.transaction(() => {
            const ids = [];
            for (const it of preparedItems) {
                const res = insertStmt.run(it.date, it.category, it.description, it.amount, it.source, it.setorStatus, it.roiDetails);
                ids.push(res.lastInsertRowid);
            }
            return ids;
        })();

        if (Array.isArray(body.items)) {
            const placeholders = createdIds.map(() => '?').join(',');
            const createdList = db.prepare(`SELECT * FROM expenses WHERE id IN (${placeholders})`).all(...createdIds);
            return NextResponse.json({ items: createdList }, { status: 201 });
        }

        const created = db.prepare('SELECT * FROM expenses WHERE id = ?').get(createdIds[0]);
        return NextResponse.json(created, { status: 201 });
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

        const id = parseInt(body.id, 10);
        if (!id) {
            return NextResponse.json({ error: 'ID biaya tidak valid.' }, { status: 400 });
        }

        const existing = db.prepare('SELECT * FROM expenses WHERE id = ?').get(id);
        if (!existing) {
            return NextResponse.json({ error: 'Data biaya tidak ditemukan.' }, { status: 404 });
        }

        const date = (body.date || existing.date).trim();
        const category = (body.category || existing.category).trim();
        const description = body.description !== undefined ? String(body.description).trim() : existing.description;
        const source = body.source === 'bank' ? 'bank' : (body.source === 'cash' ? 'cash' : existing.source);
        const amount = body.amount !== undefined ? parseInt(body.amount, 10) : existing.amount;
        const setorStatus = body.setor_status === 'belum'
            ? 'belum'
            : (body.setor_status === 'sudah' ? 'sudah' : (existing.setor_status || 'sudah'));
        const roiDetails = body.roi_details !== undefined
            ? (body.roi_details === null ? null : (typeof body.roi_details === 'string' ? body.roi_details : JSON.stringify(body.roi_details)))
            : existing.roi_details;

        if (isNaN(amount) || amount <= 0 || amount > 999999999999999) {
            return NextResponse.json({ error: 'Nominal biaya harus lebih dari 0.' }, { status: 400 });
        }

        db.prepare(`
            UPDATE expenses
            SET date = ?, category = ?, description = ?, amount = ?, source = ?, setor_status = ?, roi_details = ?
            WHERE id = ?
        `).run(date, category, description, amount, source, setorStatus, roiDetails, id);

        const updated = db.prepare('SELECT * FROM expenses WHERE id = ?').get(id);
        return NextResponse.json(updated);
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
        const id = parseInt(searchParams.get('id'), 10);

        if (!id) {
            return NextResponse.json({ error: 'ID biaya tidak valid.' }, { status: 400 });
        }

        const existing = db.prepare('SELECT * FROM expenses WHERE id = ?').get(id);
        if (!existing) {
            return NextResponse.json({ error: 'Data biaya tidak ditemukan.' }, { status: 404 });
        }

        db.prepare('DELETE FROM expenses WHERE id = ?').run(id);
        return NextResponse.json({ success: true, deletedId: id });
    } catch (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}
