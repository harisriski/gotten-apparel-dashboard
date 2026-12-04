import ExcelJS from 'exceljs';

const CURRENCY_FMT = '"Rp "#,##0;-"Rp "#,##0;"Rp 0"';
const INT_FMT = '#,##0';
const PCT_FMT = '0.0"%"';

const THIN_BORDER = {
    top: { style: 'thin', color: { argb: 'CBD5E1' } },
    left: { style: 'thin', color: { argb: 'CBD5E1' } },
    bottom: { style: 'thin', color: { argb: 'CBD5E1' } },
    right: { style: 'thin', color: { argb: 'CBD5E1' } },
};

const TOTAL_BORDER = {
    top: { style: 'medium', color: { argb: '1E293B' } },
    left: { style: 'thin', color: { argb: 'CBD5E1' } },
    bottom: { style: 'double', color: { argb: '1E293B' } },
    right: { style: 'thin', color: { argb: 'CBD5E1' } },
};

function styleTitleBanner(ws, title, subtitle, colCount) {
    ws.mergeCells(1, 1, 1, colCount);
    const titleCell = ws.getCell(1, 1);
    titleCell.value = title;
    titleCell.font = { name: 'Calibri', size: 14, bold: true, color: { argb: '0F172A' } };
    titleCell.alignment = { vertical: 'middle', horizontal: 'left' };
    ws.getRow(1).height = 24;

    ws.mergeCells(2, 1, 2, colCount);
    const subCell = ws.getCell(2, 1);
    subCell.value = subtitle;
    subCell.font = { name: 'Calibri', size: 10, italic: true, color: { argb: '475569' } };
    subCell.alignment = { vertical: 'middle', horizontal: 'left' };
    ws.getRow(2).height = 18;
}

function styleHeaderRow(row, alignments = []) {
    row.height = 22;
    row.eachCell((cell, colNum) => {
        cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFF' } };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: '1E293B' } };
        cell.border = THIN_BORDER;
        cell.alignment = {
            vertical: 'middle',
            horizontal: alignments[colNum - 1] || 'center',
            wrapText: true,
        };
    });
}

function styleDataRow(row, colConfigs = [], isZebra = false) {
    row.eachCell((cell, colNum) => {
        const cfg = colConfigs[colNum - 1] || {};
        cell.font = {
            name: 'Calibri',
            size: 10,
            bold: Boolean(cfg.bold),
            color: { argb: cfg.color || '0F172A' },
        };
        if (isZebra) {
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'F8FAFC' } };
        }
        cell.border = THIN_BORDER;
        cell.alignment = {
            vertical: 'middle',
            horizontal: cfg.align || 'left',
            wrapText: Boolean(cfg.wrapText),
        };
        if (cfg.numFmt) {
            cell.numFmt = cfg.numFmt;
        }
    });
}

function styleTotalsRow(row, colConfigs = []) {
    row.height = 21;
    row.eachCell((cell, colNum) => {
        const cfg = colConfigs[colNum - 1] || {};
        cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: '0F172A' } };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'E2E8F0' } };
        cell.border = TOTAL_BORDER;
        cell.alignment = { vertical: 'middle', horizontal: cfg.align || 'left' };
        if (cfg.numFmt) {
            cell.numFmt = cfg.numFmt;
        }
    });
}

function autoFitColumns(ws, minWidth = 10, maxWidth = 44) {
    ws.columns.forEach((col) => {
        let maxLen = minWidth;
        col.eachCell({ includeEmpty: false }, (cell) => {
            if (cell.row <= 2) return; // skip merged title rows
            const raw = cell.value === null || cell.value === undefined ? '' : String(cell.value);
            const len = raw.length + 3;
            if (len > maxLen) maxLen = len;
        });
        col.width = Math.min(maxLen, maxWidth);
    });
}

function styleSectionHeader(ws, rowIndex, label, colCount) {
    ws.mergeCells(rowIndex, 1, rowIndex, colCount);
    const cell = ws.getCell(rowIndex, 1);
    cell.value = label;
    cell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: '0F172A' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'E2E8F0' } };
    cell.border = THIN_BORDER;
    cell.alignment = { vertical: 'middle', horizontal: 'left' };
    ws.getRow(rowIndex).height = 22;
}

function buildArusKasSheet(wb, transactions, metaTitle, metaSubtitle) {
    const ws = wb.addWorksheet('Arus Kas');
    const colCount = 10;
    styleTitleBanner(ws, metaTitle, metaSubtitle, colCount);

    const headers = ['No', 'Tanggal', 'ID Pesanan', 'Pelanggan', 'Tipe', 'Kategori', 'Detail Jahit', 'Keterangan', 'Masuk (Rp)', 'Keluar (Rp)'];
    const headerRow = ws.getRow(4);
    headerRow.values = headers;
    styleHeaderRow(headerRow, ['center', 'center', 'center', 'left', 'center', 'left', 'left', 'left', 'right', 'right']);
    ws.views = [{ state: 'frozen', ySplit: 4 }];

    const colCfgs = [
        { align: 'center', numFmt: INT_FMT },
        { align: 'center' },
        { align: 'center' },
        { align: 'left', wrapText: true },
        { align: 'center' },
        { align: 'left', wrapText: true },
        { align: 'left', wrapText: true },
        { align: 'left', wrapText: true },
        { align: 'right', numFmt: CURRENCY_FMT, color: '047857' },
        { align: 'right', numFmt: CURRENCY_FMT, color: 'B91C1C' },
    ];

    let totalIn = 0;
    let totalOut = 0;
    let rowIdx = 5;
    transactions.forEach((tx, i) => {
        totalIn += Number(tx.amount_in) || 0;
        totalOut += Number(tx.amount_out) || 0;
        const r = ws.getRow(rowIdx);
        r.values = [
            i + 1,
            tx.date,
            tx.order_id,
            tx.customer,
            tx.type_label,
            tx.category_path,
            tx.hpp_detail_text,
            tx.description,
            Number(tx.amount_in) || 0,
            Number(tx.amount_out) || 0,
        ];
        styleDataRow(r, colCfgs, i % 2 === 1);
        rowIdx += 1;
    });

    if (transactions.length === 0) {
        ws.mergeCells(rowIdx, 1, rowIdx, colCount);
        const emptyCell = ws.getCell(rowIdx, 1);
        emptyCell.value = 'Belum ada transaksi pada filter/periode ini.';
        emptyCell.alignment = { horizontal: 'center', vertical: 'middle' };
        emptyCell.font = { italic: true, color: { argb: '64748B' } };
        rowIdx += 1;
    }

    const totalRow = ws.getRow(rowIdx);
    totalRow.values = ['', '', '', '', '', '', '', 'TOTAL ARUS KAS', totalIn, totalOut];
    styleTotalsRow(totalRow, colCfgs.map((c, idx) => idx === 7 ? { ...c, align: 'right' } : c));
    autoFitColumns(ws);
    ws.getColumn(1).width = 6;
    ws.getColumn(8).width = Math.max(ws.getColumn(8).width || 24, 28);
    return ws;
}

function buildOrderProfitSheet(wb, orderProfitList, sheetName, metaTitle, metaSubtitle) {
    const ws = wb.addWorksheet(sheetName);
    const colCount = 14;
    styleTitleBanner(ws, metaTitle, metaSubtitle, colCount);

    const headers = [
        'No', 'ID Pesanan', 'Tanggal', 'Pelanggan', 'Produk', 'Qty',
        'Total Harga', 'Uang Masuk', 'Sisa Tagihan', 'Diikhlaskan',
        'Total HPP', 'Laba Aktual', 'Margin (%)', 'Status Bayar',
    ];
    const headerRow = ws.getRow(4);
    headerRow.values = headers;
    styleHeaderRow(headerRow, [
        'center', 'center', 'center', 'left', 'left', 'right',
        'right', 'right', 'right', 'right', 'right', 'right', 'right', 'center',
    ]);
    ws.views = [{ state: 'frozen', ySplit: 4 }];

    const colCfgs = [
        { align: 'center', numFmt: INT_FMT },
        { align: 'center' },
        { align: 'center' },
        { align: 'left', wrapText: true },
        { align: 'left', wrapText: true },
        { align: 'right', numFmt: INT_FMT },
        { align: 'right', numFmt: CURRENCY_FMT },
        { align: 'right', numFmt: CURRENCY_FMT },
        { align: 'right', numFmt: CURRENCY_FMT },
        { align: 'right', numFmt: CURRENCY_FMT },
        { align: 'right', numFmt: CURRENCY_FMT },
        { align: 'right', numFmt: CURRENCY_FMT, bold: true },
        { align: 'right', numFmt: PCT_FMT },
        { align: 'center' },
    ];

    let sumQty = 0;
    let sumHarga = 0;
    let sumIncome = 0;
    let sumSisa = 0;
    let sumDiikhlaskan = 0;
    let sumHpp = 0;
    let sumLaba = 0;

    let rowIdx = 5;
    orderProfitList.forEach((op, i) => {
        sumQty += op.qty;
        sumHarga += op.totalHarga;
        sumIncome += op.totalIncome;
        sumSisa += op.sisaTagihan;
        sumDiikhlaskan += op.diikhlaskan;
        sumHpp += op.totalHpp;
        sumLaba += op.labaAktual;

        const r = ws.getRow(rowIdx);
        r.values = [
            i + 1,
            op.order_id,
            op.tanggal,
            op.customer,
            op.product,
            op.qty,
            op.totalHarga,
            op.totalIncome,
            op.sisaTagihan,
            op.diikhlaskan,
            op.totalHpp,
            op.labaAktual,
            op.margin,
            op.paymentLabel,
        ];
        const rowCfgs = colCfgs.map((c, idx) => idx === 11
            ? { ...c, color: op.labaAktual >= 0 ? '047857' : 'B91C1C' }
            : c);
        styleDataRow(r, rowCfgs, i % 2 === 1);
        rowIdx += 1;
    });

    if (orderProfitList.length === 0) {
        ws.mergeCells(rowIdx, 1, rowIdx, colCount);
        const emptyCell = ws.getCell(rowIdx, 1);
        emptyCell.value = 'Belum ada pesanan pada filter/periode ini.';
        emptyCell.alignment = { horizontal: 'center', vertical: 'middle' };
        emptyCell.font = { italic: true, color: { argb: '64748B' } };
        rowIdx += 1;
    }

    const avgMargin = sumHarga > 0 ? Math.round((sumLaba / sumHarga) * 1000) / 10 : 0;
    const totalRow = ws.getRow(rowIdx);
    totalRow.values = [
        '', '', '', '', 'TOTAL', sumQty,
        sumHarga, sumIncome, sumSisa, sumDiikhlaskan,
        sumHpp, sumLaba, avgMargin, '',
    ];
    styleTotalsRow(totalRow, colCfgs.map((c, idx) => idx === 4 ? { ...c, align: 'right' } : c));
    autoFitColumns(ws);
    ws.getColumn(1).width = 6;
    return ws;
}

/**
 * Generates multi-sheet Executive Report workbook (.xlsx) Buffer.
 */
export async function buildExecutiveWorkbook(data) {
    const wb = new ExcelJS.Workbook();
    wb.creator = 'Gotten Indonesia Dashboard';
    wb.created = new Date();

    const subtitle = `Periode: ${data.meta.periodLabel}  |  Dicetak: ${data.meta.printedAt}  |  Oleh: ${data.meta.printedBy}`;

    // ── Sheet 1: Ringkasan Eksekutif ────────────────────────────────────────
    const wsSummary = wb.addWorksheet('Ringkasan Eksekutif');
    styleTitleBanner(wsSummary, 'LAPORAN REKAP EKSEKUTIF — GOTTEN INDONESIA', subtitle, 5);

    let rIdx = 4;
    styleSectionHeader(wsSummary, rIdx, 'BLOK A — KINERJA PERIODE TERPILIH', 5);
    rIdx += 1;
    const hA = wsSummary.getRow(rIdx);
    hA.values = ['Indikator Kinerja', 'Nilai', 'Catatan / Keterangan', '', ''];
    wsSummary.mergeCells(rIdx, 3, rIdx, 5);
    styleHeaderRow(hA, ['left', 'right', 'left', 'left', 'left']);
    rIdx += 1;

    const blokARows = [
        ['Total Pesanan Masuk', data.period.totalOrders, `${data.period.totalQty.toLocaleString('id-ID')} pcs total (${data.period.activeOrders} aktif, ${data.period.completedOrders} selesai/dikirim)`, INT_FMT],
        ['Omzet Pesanan (Target)', data.period.omzetTarget, 'Total harga kontrak seluruh pesanan pada periode', CURRENCY_FMT],
        ['Piutang Diikhlaskan', data.receivables.totalPiutangDiikhlaskan, `${data.receivables.diikhlaskanCount} pesanan diputihkan`, CURRENCY_FMT],
        ['Omzet Realisasi', data.period.omzetRealisasi, 'Omzet Target dikurangi Piutang Diikhlaskan', CURRENCY_FMT],
        ['Uang Masuk Kas (Arus Kas)', data.period.totalIn, 'Total DP + Pelunasan + Pemasukan manual diterima', CURRENCY_FMT],
        ['Total Pengeluaran HPP', data.period.totalOut, 'Total belanja material, print, sablon, jahit & HPP lain', CURRENCY_FMT],
        ['Laba Kotor Arus Kas', data.period.grossProfit, 'Uang Masuk Kas dikurangi Pengeluaran HPP', CURRENCY_FMT],
        ['Biaya Operasional & ROI Sudah Setor', data.period.settledExpensesTotal, `Bank: Rp ${data.period.settledBank.toLocaleString('id-ID')} | Cash: Rp ${data.period.settledCash.toLocaleString('id-ID')}`, CURRENCY_FMT],
        ['Laba Bersih Periode', data.period.netProfit, 'Laba Kotor dikurangi Biaya Operasional & ROI Sudah Setor', CURRENCY_FMT],
        ['Catatan ROI Belum Setor (Periode)', data.period.pendingRoiPeriodTotal, `${data.period.pendingRoiPeriodCount} tagihan menunggu setor ke investor`, CURRENCY_FMT],
    ];
    blokARows.forEach(([label, val, note, fmt], idx) => {
        const row = wsSummary.getRow(rIdx);
        row.values = [label, val, note, '', ''];
        wsSummary.mergeCells(rIdx, 3, rIdx, 5);
        const highlight = label === 'Laba Bersih Periode' || label === 'Laba Kotor Arus Kas';
        styleDataRow(row, [
            { align: 'left', bold: highlight },
            { align: 'right', numFmt: fmt, bold: highlight },
            { align: 'left', wrapText: true },
            { align: 'left' },
            { align: 'left' },
        ], idx % 2 === 1);
        rIdx += 1;
    });

    rIdx += 1;
    styleSectionHeader(wsSummary, rIdx, 'RINCIAN PENGELUARAN HPP PER KATEGORI', 5);
    rIdx += 1;
    const hHpp = wsSummary.getRow(rIdx);
    hHpp.values = ['No', 'Kategori HPP', 'Jumlah Transaksi', 'Total Nominal', 'Porsi (%)'];
    styleHeaderRow(hHpp, ['center', 'left', 'right', 'right', 'right']);
    rIdx += 1;
    if (data.period.hppBreakdown.length === 0) {
        wsSummary.mergeCells(rIdx, 1, rIdx, 5);
        wsSummary.getCell(rIdx, 1).value = 'Belum ada pengeluaran HPP pada periode ini.';
        wsSummary.getCell(rIdx, 1).alignment = { horizontal: 'center' };
        rIdx += 1;
    } else {
        data.period.hppBreakdown.forEach((item, idx) => {
            const row = wsSummary.getRow(rIdx);
            row.values = [idx + 1, item.label, item.count, item.total, item.pct];
            styleDataRow(row, [
                { align: 'center', numFmt: INT_FMT },
                { align: 'left' },
                { align: 'right', numFmt: INT_FMT },
                { align: 'right', numFmt: CURRENCY_FMT },
                { align: 'right', numFmt: PCT_FMT },
            ], idx % 2 === 1);
            rIdx += 1;
        });
    }

    rIdx += 1;
    styleSectionHeader(wsSummary, rIdx, 'RINCIAN BIAYA OPERASIONAL & ROI SUDAH SETOR PER KATEGORI', 5);
    rIdx += 1;
    const hExp = wsSummary.getRow(rIdx);
    hExp.values = ['No', 'Kategori Biaya', 'Jumlah Transaksi', 'Total Nominal', 'Porsi (%)'];
    styleHeaderRow(hExp, ['center', 'left', 'right', 'right', 'right']);
    rIdx += 1;
    if (data.period.expenseBreakdown.length === 0) {
        wsSummary.mergeCells(rIdx, 1, rIdx, 5);
        wsSummary.getCell(rIdx, 1).value = 'Belum ada biaya operasional disetor pada periode ini.';
        wsSummary.getCell(rIdx, 1).alignment = { horizontal: 'center' };
        rIdx += 1;
    } else {
        data.period.expenseBreakdown.forEach((item, idx) => {
            const row = wsSummary.getRow(rIdx);
            row.values = [idx + 1, item.category, item.count, item.total, item.pct];
            styleDataRow(row, [
                { align: 'center', numFmt: INT_FMT },
                { align: 'left' },
                { align: 'right', numFmt: INT_FMT },
                { align: 'right', numFmt: CURRENCY_FMT },
                { align: 'right', numFmt: PCT_FMT },
            ], idx % 2 === 1);
            rIdx += 1;
        });
    }

    rIdx += 1;
    styleSectionHeader(wsSummary, rIdx, 'BLOK B — POSISI SALDO KAS/BANK & STATUS PIUTANG', 5);
    rIdx += 1;
    const hB = wsSummary.getRow(rIdx);
    hB.values = ['Posisi Saldo & Piutang', 'Nilai', 'Keterangan', '', ''];
    wsSummary.mergeCells(rIdx, 3, rIdx, 5);
    styleHeaderRow(hB, ['left', 'right', 'left', 'left', 'left']);
    rIdx += 1;

    const blokBRows = [
        ['Saldo Bank Saat Ini', data.balances.bankBalance, `Akumulasi sejak ${data.balances.startingDate}`, CURRENCY_FMT],
        ['Saldo Cash / Tunai Saat Ini', data.balances.cashBalance, `Akumulasi sejak ${data.balances.startingDate}`, CURRENCY_FMT],
        ['Laba Belum Dialokasikan', data.balances.unallocatedProfit, 'Selisih laba kotor terhadap dana yang sudah dialokasikan ke Bank/Cash', CURRENCY_FMT],
        ['Total Saldo Bersih Keseluruhan', data.balances.totalNetProfitBalance, 'Bank + Cash + Laba Belum Dialokasikan', CURRENCY_FMT],
        ['Piutang Belum Lunas (Periode)', data.receivables.totalBelumLunas, `${data.receivables.belumLunasCount} pesanan masih berjalan / menunggu pelunasan`, CURRENCY_FMT],
        ['Piutang Macet >30 Hari (Periode)', data.receivables.totalPiutangMacet, `${data.receivables.macetCount} pesanan melewati batas 30 hari`, CURRENCY_FMT],
        ['Pesanan Lunas Penuh (Periode)', data.receivables.lunasCount, 'Pesanan lunas penuh dalam periode ini', INT_FMT],
    ];
    blokBRows.forEach(([label, val, note, fmt], idx) => {
        const row = wsSummary.getRow(rIdx);
        row.values = [label, val, note, '', ''];
        wsSummary.mergeCells(rIdx, 3, rIdx, 5);
        const highlight = label === 'Total Saldo Bersih Keseluruhan';
        styleDataRow(row, [
            { align: 'left', bold: highlight },
            { align: 'right', numFmt: fmt, bold: highlight },
            { align: 'left', wrapText: true },
            { align: 'left' },
            { align: 'left' },
        ], idx % 2 === 1);
        rIdx += 1;
    });

    rIdx += 1;
    styleSectionHeader(wsSummary, rIdx, 'RINGKASAN SETORAN ROI INVESTOR MESIN', 5);
    rIdx += 1;
    const hRoi = wsSummary.getRow(rIdx);
    hRoi.values = ['Investor', 'Tagihan Belum Setor', 'Sudah Setor (Periode)', 'Sudah Setor (Akumulasi)', 'Jml Pending'];
    styleHeaderRow(hRoi, ['left', 'right', 'right', 'right', 'center']);
    rIdx += 1;
    data.roiInvestors.investors.forEach((inv, idx) => {
        const row = wsSummary.getRow(rIdx);
        row.values = [inv.investor, inv.pendingTotal, inv.settledPeriodTotal, inv.settledAllTotal, inv.pendingCount];
        styleDataRow(row, [
            { align: 'left', bold: true },
            { align: 'right', numFmt: CURRENCY_FMT, color: inv.pendingTotal > 0 ? 'B45309' : '0F172A' },
            { align: 'right', numFmt: CURRENCY_FMT },
            { align: 'right', numFmt: CURRENCY_FMT },
            { align: 'center', numFmt: INT_FMT },
        ], idx % 2 === 1);
        rIdx += 1;
    });
    wsSummary.getColumn(1).width = 36;
    wsSummary.getColumn(2).width = 24;
    wsSummary.getColumn(3).width = 22;
    wsSummary.getColumn(4).width = 24;
    wsSummary.getColumn(5).width = 16;

    // ── Sheet 2: Laba Rugi Pesanan ──────────────────────────────────────────
    buildOrderProfitSheet(
        wb,
        data.orderProfitList,
        'Laba Rugi Pesanan',
        'LABA / RUGI PESANAN — GOTTEN INDONESIA',
        subtitle
    );

    // ── Sheet 3: Arus Kas ───────────────────────────────────────────────────
    buildArusKasSheet(
        wb,
        data.transactions,
        'ARUS KAS — GOTTEN INDONESIA',
        subtitle
    );

    // ── Sheet 4: Biaya & ROI ────────────────────────────────────────────────
    const wsExp = wb.addWorksheet('Biaya & ROI');
    styleTitleBanner(wsExp, 'BIAYA OPERASIONAL & ROI MESIN — GOTTEN INDONESIA', subtitle, 8);
    const hExpList = wsExp.getRow(4);
    hExpList.values = ['No', 'Tanggal', 'Kategori', 'Keterangan', 'Sumber Dana', 'Status Setor', 'Investor ROI', 'Nominal (Rp)'];
    styleHeaderRow(hExpList, ['center', 'center', 'left', 'left', 'center', 'center', 'left', 'right']);
    wsExp.views = [{ state: 'frozen', ySplit: 4 }];
    const expCfgs = [
        { align: 'center', numFmt: INT_FMT },
        { align: 'center' },
        { align: 'left', wrapText: true },
        { align: 'left', wrapText: true },
        { align: 'center' },
        { align: 'center' },
        { align: 'left' },
        { align: 'right', numFmt: CURRENCY_FMT },
    ];
    let expRowIdx = 5;
    let sumExp = 0;
    data.expenses.forEach((e, i) => {
        sumExp += e.amount;
        const r = wsExp.getRow(expRowIdx);
        r.values = [i + 1, e.date, e.category, e.description, e.source_label, e.status_label, e.roi_investor, e.amount];
        styleDataRow(r, expCfgs, i % 2 === 1);
        expRowIdx += 1;
    });
    if (data.expenses.length === 0) {
        wsExp.mergeCells(expRowIdx, 1, expRowIdx, 8);
        wsExp.getCell(expRowIdx, 1).value = 'Belum ada catatan biaya pada periode ini.';
        wsExp.getCell(expRowIdx, 1).alignment = { horizontal: 'center' };
        expRowIdx += 1;
    }
    const expTotalRow = wsExp.getRow(expRowIdx);
    expTotalRow.values = ['', '', '', '', '', '', 'TOTAL BIAYA & ROI', sumExp];
    styleTotalsRow(expTotalRow, expCfgs.map((c, idx) => idx === 6 ? { ...c, align: 'right' } : c));
    autoFitColumns(wsExp);
    wsExp.getColumn(1).width = 6;

    // ── Sheet 5: Daftar Pesanan ─────────────────────────────────────────────
    const wsOrders = wb.addWorksheet('Daftar Pesanan');
    styleTitleBanner(wsOrders, 'DAFTAR PESANAN — GOTTEN INDONESIA', subtitle, 15);
    const hOrders = wsOrders.getRow(4);
    hOrders.values = [
        'No', 'ID Pesanan', 'Tanggal', 'Deadline', 'Pelanggan', 'Produk', 'Qty',
        'Total Harga', 'DP', 'Pelunasan', 'Sudah Bayar', 'Sisa Tagihan', 'Diikhlaskan',
        'Status Bayar', 'Status Produksi',
    ];
    styleHeaderRow(hOrders, [
        'center', 'center', 'center', 'center', 'left', 'left', 'right',
        'right', 'right', 'right', 'right', 'right', 'right', 'center', 'center',
    ]);
    wsOrders.views = [{ state: 'frozen', ySplit: 4 }];
    const ordCfgs = [
        { align: 'center', numFmt: INT_FMT },
        { align: 'center' },
        { align: 'center' },
        { align: 'center' },
        { align: 'left', wrapText: true },
        { align: 'left', wrapText: true },
        { align: 'right', numFmt: INT_FMT },
        { align: 'right', numFmt: CURRENCY_FMT },
        { align: 'right', numFmt: CURRENCY_FMT },
        { align: 'right', numFmt: CURRENCY_FMT },
        { align: 'right', numFmt: CURRENCY_FMT },
        { align: 'right', numFmt: CURRENCY_FMT },
        { align: 'right', numFmt: CURRENCY_FMT },
        { align: 'center' },
        { align: 'center' },
    ];
    let ordRowIdx = 5;
    let ordQty = 0;
    let ordPrice = 0;
    let ordDp = 0;
    let ordPelunasan = 0;
    let ordPaid = 0;
    let ordSisa = 0;
    let ordDiikhlaskan = 0;
    data.orders.forEach((o, i) => {
        ordQty += o.qty;
        ordPrice += o.price;
        ordDp += o.dp;
        ordPelunasan += o.pelunasan;
        ordPaid += o.sudahBayar;
        ordSisa += o.sisaTagihan;
        ordDiikhlaskan += o.diikhlaskan;
        const r = wsOrders.getRow(ordRowIdx);
        r.values = [
            i + 1, o.id, o.tanggal, o.deadline, o.customer, o.product, o.qty,
            o.price, o.dp, o.pelunasan, o.sudahBayar, o.sisaTagihan, o.diikhlaskan,
            o.paymentLabel, o.statusLabel,
        ];
        styleDataRow(r, ordCfgs, i % 2 === 1);
        ordRowIdx += 1;
    });
    if (data.orders.length === 0) {
        wsOrders.mergeCells(ordRowIdx, 1, ordRowIdx, 15);
        wsOrders.getCell(ordRowIdx, 1).value = 'Belum ada pesanan pada periode ini.';
        wsOrders.getCell(ordRowIdx, 1).alignment = { horizontal: 'center' };
        ordRowIdx += 1;
    }
    const ordTotalRow = wsOrders.getRow(ordRowIdx);
    ordTotalRow.values = [
        '', '', '', '', '', 'TOTAL', ordQty,
        ordPrice, ordDp, ordPelunasan, ordPaid, ordSisa, ordDiikhlaskan, '', '',
    ];
    styleTotalsRow(ordTotalRow, ordCfgs.map((c, idx) => idx === 5 ? { ...c, align: 'right' } : c));
    autoFitColumns(wsOrders);
    wsOrders.getColumn(1).width = 6;

    const buffer = await wb.xlsx.writeBuffer();
    return Buffer.from(buffer);
}

/**
 * Generates 2-sheet Finance (Arus Kas + Laba/Rugi Pesanan) workbook (.xlsx) Buffer.
 */
export async function buildFinanceWorkbook(data) {
    const wb = new ExcelJS.Workbook();
    wb.creator = 'Gotten Indonesia Dashboard';
    wb.created = new Date();

    const subtitle = `${data.meta.filterSummary}  |  Dicetak: ${data.meta.printedAt}  |  Oleh: ${data.meta.printedBy}`;

    buildArusKasSheet(
        wb,
        data.transactions,
        'TRANSAKSI ARUS KAS — GOTTEN INDONESIA',
        subtitle
    );

    buildOrderProfitSheet(
        wb,
        data.orderProfitList,
        'Laba Rugi Pesanan',
        'LABA / RUGI PESANAN — GOTTEN INDONESIA',
        subtitle
    );

    // Move 'Transaksi Arus Kas' sheet name to match spec
    const firstSheet = wb.getWorksheet('Arus Kas');
    if (firstSheet) {
        firstSheet.name = 'Transaksi Arus Kas';
    }

    const buffer = await wb.xlsx.writeBuffer();
    return Buffer.from(buffer);
}

/**
 * Generates Orders & Receivables workbook (.xlsx) Buffer.
 */
export async function buildOrdersWorkbook(data) {
    const wb = new ExcelJS.Workbook();
    wb.creator = 'Gotten Indonesia Dashboard';
    wb.created = new Date();

    const ws = wb.addWorksheet('Daftar Pesanan & Piutang');
    const colCount = 16;
    const subtitle = `${data.meta.filterSummary}  |  Dicetak: ${data.meta.printedAt}  |  Oleh: ${data.meta.printedBy}`;
    styleTitleBanner(ws, 'DAFTAR PESANAN & PIUTANG — GOTTEN INDONESIA', subtitle, colCount);

    const headerRow = ws.getRow(4);
    headerRow.values = [
        'No', 'ID Pesanan', 'Tanggal', 'Deadline', 'Pelanggan', 'No. HP', 'Produk', 'Qty',
        'Total Harga', 'DP', 'Pelunasan', 'Sudah Bayar', 'Sisa Tagihan', 'Diikhlaskan',
        'Status Bayar', 'Status Produksi',
    ];
    styleHeaderRow(headerRow, [
        'center', 'center', 'center', 'center', 'left', 'left', 'left', 'right',
        'right', 'right', 'right', 'right', 'right', 'right', 'center', 'center',
    ]);
    ws.views = [{ state: 'frozen', ySplit: 4 }];

    const colCfgs = [
        { align: 'center', numFmt: INT_FMT },
        { align: 'center' },
        { align: 'center' },
        { align: 'center' },
        { align: 'left', wrapText: true },
        { align: 'left' },
        { align: 'left', wrapText: true },
        { align: 'right', numFmt: INT_FMT },
        { align: 'right', numFmt: CURRENCY_FMT },
        { align: 'right', numFmt: CURRENCY_FMT },
        { align: 'right', numFmt: CURRENCY_FMT },
        { align: 'right', numFmt: CURRENCY_FMT, color: '047857' },
        { align: 'right', numFmt: CURRENCY_FMT, color: 'B91C1C' },
        { align: 'right', numFmt: CURRENCY_FMT },
        { align: 'center' },
        { align: 'center' },
    ];

    let rowIdx = 5;
    data.orders.forEach((o, i) => {
        const r = ws.getRow(rowIdx);
        r.values = [
            i + 1, o.id, o.tanggal, o.deadline, o.customer, o.phone, o.product, o.qty,
            o.price, o.dp, o.pelunasan, o.sudahBayar, o.sisaTagihan, o.diikhlaskan,
            o.paymentLabel, o.statusLabel,
        ];
        styleDataRow(r, colCfgs, i % 2 === 1);
        rowIdx += 1;
    });

    if (data.orders.length === 0) {
        ws.mergeCells(rowIdx, 1, rowIdx, colCount);
        ws.getCell(rowIdx, 1).value = 'Belum ada pesanan pada filter/periode ini.';
        ws.getCell(rowIdx, 1).alignment = { horizontal: 'center', vertical: 'middle' };
        ws.getCell(rowIdx, 1).font = { italic: true, color: { argb: '64748B' } };
        rowIdx += 1;
    }

    const s = data.summary;
    const totalRow = ws.getRow(rowIdx);
    totalRow.values = [
        '', '', '', '', '', '', 'TOTAL', s.totalQty,
        s.totalHarga, s.totalDp, s.totalPelunasan, s.totalPaid, s.totalSisa, s.totalDiikhlaskan,
        '', '',
    ];
    styleTotalsRow(totalRow, colCfgs.map((c, idx) => idx === 6 ? { ...c, align: 'right' } : c));
    autoFitColumns(ws);
    ws.getColumn(1).width = 6;

    const buffer = await wb.xlsx.writeBuffer();
    return Buffer.from(buffer);
}

/**
 * Generates Customer Database & Loyalty Ranking workbook (.xlsx) Buffer.
 */
export async function buildCustomersWorkbook(data) {
    const wb = new ExcelJS.Workbook();
    wb.creator = 'Gotten Indonesia Dashboard';
    wb.created = new Date();

    const ws = wb.addWorksheet('Database Pelanggan');
    const colCount = 10;
    const subtitle = `${data.meta.filterSummary}  |  Dicetak: ${data.meta.printedAt}  |  Oleh: ${data.meta.printedBy}`;
    styleTitleBanner(ws, 'DATABASE & PERINGKAT PELANGGAN — GOTTEN INDONESIA', subtitle, colCount);

    const headerRow = ws.getRow(4);
    headerRow.values = [
        'Rank', 'Nama Pelanggan', 'Instansi / Tim', 'No. HP / WA', 'Alamat',
        'Jml Order', 'Total Qty (pcs)', 'Total Belanja (Rp)', 'Rata-rata / Order', 'Order Terakhir',
    ];
    styleHeaderRow(headerRow, [
        'center', 'left', 'left', 'left', 'left',
        'right', 'right', 'right', 'right', 'center',
    ]);
    ws.views = [{ state: 'frozen', ySplit: 4 }];

    const colCfgs = [
        { align: 'center', numFmt: INT_FMT, bold: true },
        { align: 'left', wrapText: true, bold: true },
        { align: 'left', wrapText: true },
        { align: 'left' },
        { align: 'left', wrapText: true },
        { align: 'right', numFmt: INT_FMT },
        { align: 'right', numFmt: INT_FMT },
        { align: 'right', numFmt: CURRENCY_FMT, color: '047857', bold: true },
        { align: 'right', numFmt: CURRENCY_FMT },
        { align: 'center' },
    ];

    let rowIdx = 5;
    data.customers.forEach((c, i) => {
        const r = ws.getRow(rowIdx);
        r.values = [
            c.rank, c.name, c.company, c.phone, c.address,
            c.orderCount, c.totalQty, c.totalSpent, c.averageOrderValue, c.latestOrder,
        ];
        styleDataRow(r, colCfgs, i % 2 === 1);
        rowIdx += 1;
    });

    if (data.customers.length === 0) {
        ws.mergeCells(rowIdx, 1, rowIdx, colCount);
        ws.getCell(rowIdx, 1).value = 'Belum ada data pelanggan pada filter/periode ini.';
        ws.getCell(rowIdx, 1).alignment = { horizontal: 'center', vertical: 'middle' };
        ws.getCell(rowIdx, 1).font = { italic: true, color: { argb: '64748B' } };
        rowIdx += 1;
    }

    const s = data.summary;
    const totalRow = ws.getRow(rowIdx);
    totalRow.values = [
        '', `${s.totalCustomers} Pelanggan`, '', '', 'TOTAL',
        s.totalOrders, s.totalQty, s.totalRevenue, '', '',
    ];
    styleTotalsRow(totalRow, colCfgs.map((c, idx) => idx === 4 ? { ...c, align: 'right' } : c));
    autoFitColumns(ws);
    ws.getColumn(1).width = 8;

    const buffer = await wb.xlsx.writeBuffer();
    return Buffer.from(buffer);
}

/**
 * Generates Work Order / Production Summary workbook (.xlsx) Buffer.
 */
export async function buildWorkOrdersWorkbook(data) {
    const wb = new ExcelJS.Workbook();
    wb.creator = 'Gotten Indonesia Dashboard';
    wb.created = new Date();

    const ws = wb.addWorksheet('Rekap Work Order');
    const colCount = 12;
    const subtitle = `${data.meta.filterSummary}  |  Dicetak: ${data.meta.printedAt}  |  Oleh: ${data.meta.printedBy}`;
    styleTitleBanner(ws, 'REKAP WORK ORDER / PRODUKSI — GOTTEN INDONESIA', subtitle, colCount);

    const headerRow = ws.getRow(4);
    headerRow.values = [
        'No', 'No. WO', 'ID Pesanan', 'Tgl Masuk', 'Target Keluar', 'Nama Project / Tim',
        'Pelanggan', 'Bahan', 'Jenis', 'Total Qty (pcs)', 'Status', 'Catatan',
    ];
    styleHeaderRow(headerRow, [
        'center', 'center', 'center', 'center', 'center', 'left',
        'left', 'left', 'center', 'right', 'center', 'left',
    ]);
    ws.views = [{ state: 'frozen', ySplit: 4 }];

    const colCfgs = [
        { align: 'center', numFmt: INT_FMT },
        { align: 'center', bold: true },
        { align: 'center' },
        { align: 'center' },
        { align: 'center' },
        { align: 'left', wrapText: true },
        { align: 'left', wrapText: true },
        { align: 'left', wrapText: true },
        { align: 'center' },
        { align: 'right', numFmt: INT_FMT, bold: true },
        { align: 'center' },
        { align: 'left', wrapText: true },
    ];

    let rowIdx = 5;
    data.workOrders.forEach((wo, i) => {
        const r = ws.getRow(rowIdx);
        r.values = [
            i + 1, wo.wo_number, wo.order_id, wo.tanggal_masuk, wo.tanggal_keluar,
            wo.project_name, wo.customer, wo.bahan, wo.jenis, wo.qty, wo.status_label, wo.notes,
        ];
        styleDataRow(r, colCfgs, i % 2 === 1);
        rowIdx += 1;
    });

    if (data.workOrders.length === 0) {
        ws.mergeCells(rowIdx, 1, rowIdx, colCount);
        ws.getCell(rowIdx, 1).value = 'Belum ada Work Order pada filter/periode ini.';
        ws.getCell(rowIdx, 1).alignment = { horizontal: 'center', vertical: 'middle' };
        ws.getCell(rowIdx, 1).font = { italic: true, color: { argb: '64748B' } };
        rowIdx += 1;
    }

    const s = data.summary;
    const totalRow = ws.getRow(rowIdx);
    totalRow.values = [
        '', `${s.totalWorkOrders} SPK`, '', '', '', '', '', '', 'TOTAL QTY', s.totalPcs, '', '',
    ];
    styleTotalsRow(totalRow, colCfgs.map((c, idx) => idx === 8 ? { ...c, align: 'right' } : c));
    autoFitColumns(ws);
    ws.getColumn(1).width = 6;

    const buffer = await wb.xlsx.writeBuffer();
    return Buffer.from(buffer);
}
