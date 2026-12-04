import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

function formatCurrency(num) {
    const n = Number(num) || 0;
    return (n < 0 ? '-Rp ' : 'Rp ') + Math.abs(n).toLocaleString('id-ID');
}

function formatNumber(num) {
    return (Number(num) || 0).toLocaleString('id-ID');
}

function loadLogoAsBase64() {
    return new Promise((resolve) => {
        if (typeof window === 'undefined' || typeof Image === 'undefined') {
            resolve(null);
            return;
        }
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
            try {
                const canvas = document.createElement('canvas');
                canvas.width = img.naturalWidth * 2;
                canvas.height = img.naturalHeight * 2;
                const ctx = canvas.getContext('2d');
                ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                resolve(canvas.toDataURL('image/png'));
            } catch {
                resolve(null);
            }
        };
        img.onerror = () => {
            const svgImg = new Image();
            svgImg.crossOrigin = 'anonymous';
            svgImg.onload = () => {
                try {
                    const canvas = document.createElement('canvas');
                    canvas.width = 1024;
                    canvas.height = 280;
                    const ctx = canvas.getContext('2d');
                    ctx.drawImage(svgImg, 0, 0, canvas.width, canvas.height);
                    resolve(canvas.toDataURL('image/png'));
                } catch {
                    resolve(null);
                }
            };
            svgImg.onerror = () => resolve(null);
            svgImg.src = '/logo gotten.svg';
        };
        img.src = '/logo-gotten.png';
    });
}

function addFooters(doc) {
    const pageCount = doc.getNumberOfPages();
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 14;

    for (let i = 1; i <= pageCount; i++) {
        doc.setPage(i);
        doc.setDrawColor(226, 232, 240);
        doc.setLineWidth(0.2);
        doc.line(margin, pageHeight - 12, pageWidth - margin, pageHeight - 12);

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(100, 116, 139);
        doc.text('Gotten Indonesia — Laporan Internal', margin, pageHeight - 7);
        doc.text(`Halaman ${i} dari ${pageCount}`, pageWidth - margin, pageHeight - 7, { align: 'right' });
    }
}

async function drawReportHeader(doc, title, subtitleLine, printedAt, printedBy) {
    const pageWidth = doc.internal.pageSize.getWidth();
    const margin = 14;
    const logoBase64 = await loadLogoAsBase64();

    if (logoBase64) {
        const logoH = 10;
        const logoW = logoH * (1024 / 280);
        doc.addImage(logoBase64, 'PNG', margin, 11, logoW, logoH);
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13.5);
    doc.setTextColor(15, 23, 42);
    doc.text(title, pageWidth - margin, 15, { align: 'right' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text(subtitleLine, pageWidth - margin, 20.5, { align: 'right' });

    doc.setFontSize(7.8);
    doc.setTextColor(100, 116, 139);
    doc.text(`Dicetak: ${printedAt}  |  Oleh: ${printedBy}`, pageWidth - margin, 25.5, { align: 'right' });

    if (!logoBase64) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(12);
        doc.setTextColor(15, 23, 42);
        doc.text('GOTTEN INDONESIA', margin, 16);
    }

    doc.setDrawColor(30, 41, 59);
    doc.setLineWidth(0.45);
    doc.line(margin, 29, pageWidth - margin, 29);
    return 34;
}

function drawSectionBanner(doc, y, title, margin = 14) {
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    if (y > pageHeight - 36) {
        doc.addPage();
        y = 16;
    }
    doc.setFillColor(241, 245, 249);
    doc.rect(margin, y, pageWidth - margin * 2, 6.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(15, 23, 42);
    doc.text(title, margin + 2.5, y + 4.5);
    return y + 8.5;
}

/**
 * Generates Executive Report PDF (A4 Portrait, 1-3 concise pages ready for WhatsApp/print).
 */
export async function downloadExecutivePDF(data) {
    const doc = new jsPDF('p', 'mm', 'a4');
    const pageWidth = doc.internal.pageSize.getWidth();
    const margin = 14;
    const contentW = pageWidth - margin * 2;

    let y = await drawReportHeader(
        doc,
        'LAPORAN REKAP EKSEKUTIF',
        `Periode: ${data.meta.periodLabel}`,
        data.meta.printedAt,
        data.meta.printedBy
    );

    // 4 KPI Summary Cards
    const cards = [
        { label: 'Omzet Realisasi', value: formatCurrency(data.period.omzetRealisasi), sub: `${formatNumber(data.period.totalOrders)} Pesanan (${formatNumber(data.period.totalQty)} pcs)`, color: [16, 185, 129] },
        { label: 'Laba Kotor Arus Kas', value: formatCurrency(data.period.grossProfit), sub: `Masuk ${formatCurrency(data.period.totalIn)}`, color: [59, 130, 246] },
        { label: 'Laba Bersih Periode', value: formatCurrency(data.period.netProfit), sub: `Setelah Biaya & ROI Setor`, color: data.period.netProfit >= 0 ? [5, 150, 105] : [220, 38, 38] },
        { label: 'Saldo Kas & Bank', value: formatCurrency(data.balances.totalNetProfitBalance), sub: `Bank + Cash + Unallocated`, color: [99, 102, 241] },
    ];
    const gap = 3;
    const cardW = (contentW - gap * 3) / 4;
    cards.forEach((c, idx) => {
        const x = margin + idx * (cardW + gap);
        doc.setDrawColor(226, 232, 240);
        doc.setFillColor(248, 250, 252);
        doc.roundedRect(x, y, cardW, 18, 1.5, 1.5, 'FD');
        doc.setFillColor(...c.color);
        doc.rect(x, y, cardW, 1.4, 'F');

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.2);
        doc.setTextColor(100, 116, 139);
        doc.text(c.label, x + 2.5, y + 5.5);

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9.2);
        doc.setTextColor(15, 23, 42);
        doc.text(c.value, x + 2.5, y + 11.2);

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(6.5);
        doc.setTextColor(100, 116, 139);
        doc.text(c.sub, x + 2.5, y + 15.5, { maxWidth: cardW - 5 });
    });
    y += 22.5;

    // Bagian A — Kinerja Keuangan Periode
    y = drawSectionBanner(doc, y, 'BAGIAN A — KINERJA KEUANGAN PERIODE', margin);
    autoTable(doc, {
        startY: y,
        margin: { left: margin, right: margin },
        theme: 'grid',
        styles: { fontSize: 8, cellPadding: 2.2, textColor: [15, 23, 42], lineColor: [226, 232, 240] },
        headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontStyle: 'bold' },
        head: [['Komponen Keuangan', 'Nominal / Nilai', 'Keterangan']],
        body: [
            ['Omzet Pesanan (Target)', formatCurrency(data.period.omzetTarget), `${formatNumber(data.period.totalOrders)} pesanan masuk (${formatNumber(data.period.totalQty)} pcs)`],
            ['Piutang Diikhlaskan', formatCurrency(data.receivables.totalPiutangDiikhlaskan), `${formatNumber(data.receivables.diikhlaskanCount)} pesanan diputihkan`],
            ['Omzet Realisasi', formatCurrency(data.period.omzetRealisasi), 'Omzet Target - Piutang Diikhlaskan'],
            ['Uang Masuk Kas (Debit)', formatCurrency(data.period.totalIn), 'DP, pelunasan & pemasukan manual periode ini'],
            ['Total Pengeluaran HPP', formatCurrency(data.period.totalOut), 'Belanja kain, print, sablon, jahit & HPP lain'],
            [{ content: 'Laba Kotor Arus Kas', styles: { fontStyle: 'bold', fillColor: [241, 245, 249] } }, { content: formatCurrency(data.period.grossProfit), styles: { fontStyle: 'bold', fillColor: [241, 245, 249] } }, { content: 'Uang Masuk - Pengeluaran HPP', styles: { fillColor: [241, 245, 249] } }],
            ['Biaya Operasional & ROI Sudah Setor', formatCurrency(data.period.settledExpensesTotal), `Bank: ${formatCurrency(data.period.settledBank)} | Cash: ${formatCurrency(data.period.settledCash)}`],
            [{ content: 'Laba Bersih Periode', styles: { fontStyle: 'bold', fillColor: [236, 253, 245] } }, { content: formatCurrency(data.period.netProfit), styles: { fontStyle: 'bold', fillColor: [236, 253, 245], textColor: data.period.netProfit >= 0 ? [4, 120, 87] : [185, 28, 28] } }, { content: 'Laba Kotor - Biaya & ROI Sudah Setor', styles: { fillColor: [236, 253, 245] } }],
            ['Catatan ROI Belum Setor (Periode)', formatCurrency(data.period.pendingRoiPeriodTotal), `${formatNumber(data.period.pendingRoiPeriodCount)} tagihan ROI periode ini belum disetor`],
        ],
        columnStyles: {
            0: { cellWidth: 62 },
            1: { cellWidth: 40, halign: 'right' },
            2: { cellWidth: 'auto' },
        },
    });
    y = doc.lastAutoTable.finalY + 6;

    // Rincian HPP & Biaya per Kategori
    y = drawSectionBanner(doc, y, 'RINCIAN HPP PER KATEGORI', margin);
    if (data.period.hppBreakdown.length === 0) {
        doc.setFont('helvetica', 'italic');
        doc.setFontSize(8);
        doc.setTextColor(100, 116, 139);
        doc.text('Belum ada data pengeluaran HPP pada periode ini.', margin + 2, y + 3);
        y += 8;
    } else {
        autoTable(doc, {
            startY: y,
            margin: { left: margin, right: margin },
            theme: 'striped',
            styles: { fontSize: 7.8, cellPadding: 2, textColor: [15, 23, 42] },
            headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255] },
            head: [['Kategori HPP', 'Jml Tx', 'Total Nominal', 'Porsi']],
            body: data.period.hppBreakdown.map(h => [h.label, formatNumber(h.count), formatCurrency(h.total), `${h.pct}%`]),
            columnStyles: {
                1: { halign: 'right', cellWidth: 22 },
                2: { halign: 'right', cellWidth: 38 },
                3: { halign: 'right', cellWidth: 20 },
            },
        });
        y = doc.lastAutoTable.finalY + 6;
    }

    y = drawSectionBanner(doc, y, 'RINCIAN BIAYA OPERASIONAL & ROI SUDAH SETOR', margin);
    if (data.period.expenseBreakdown.length === 0) {
        doc.setFont('helvetica', 'italic');
        doc.setFontSize(8);
        doc.setTextColor(100, 116, 139);
        doc.text('Belum ada data biaya operasional pada periode ini.', margin + 2, y + 3);
        y += 8;
    } else {
        autoTable(doc, {
            startY: y,
            margin: { left: margin, right: margin },
            theme: 'striped',
            styles: { fontSize: 7.8, cellPadding: 2, textColor: [15, 23, 42] },
            headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255] },
            head: [['Kategori Biaya', 'Jml Tx', 'Total Nominal', 'Porsi']],
            body: data.period.expenseBreakdown.map(e => [e.category, formatNumber(e.count), formatCurrency(e.total), `${e.pct}%`]),
            columnStyles: {
                1: { halign: 'right', cellWidth: 22 },
                2: { halign: 'right', cellWidth: 38 },
                3: { halign: 'right', cellWidth: 20 },
            },
        });
        y = doc.lastAutoTable.finalY + 6;
    }

    // Bagian B — Posisi Saldo Kas/Bank & Status Piutang
    y = drawSectionBanner(doc, y, 'BAGIAN B — POSISI SALDO KAS/BANK & STATUS PIUTANG', margin);
    autoTable(doc, {
        startY: y,
        margin: { left: margin, right: margin },
        theme: 'grid',
        styles: { fontSize: 7.8, cellPadding: 2, textColor: [15, 23, 42], lineColor: [226, 232, 240] },
        headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255] },
        head: [['Posisi Saldo & Piutang', 'Nominal', 'Keterangan']],
        body: [
            ['Saldo Bank Saat Ini', formatCurrency(data.balances.bankBalance), `Akumulasi sejak ${data.balances.startingDate}`],
            ['Saldo Cash / Tunai Saat Ini', formatCurrency(data.balances.cashBalance), `Akumulasi sejak ${data.balances.startingDate}`],
            ['Laba Belum Dialokasikan', formatCurrency(data.balances.unallocatedProfit), 'Selisih laba kotor vs alokasi ke Bank/Cash'],
            [{ content: 'Total Saldo Bersih Keseluruhan', styles: { fontStyle: 'bold', fillColor: [241, 245, 249] } }, { content: formatCurrency(data.balances.totalNetProfitBalance), styles: { fontStyle: 'bold', fillColor: [241, 245, 249] } }, { content: 'Bank + Cash + Unallocated', styles: { fillColor: [241, 245, 249] } }],
            ['Piutang Belum Lunas (Periode)', formatCurrency(data.receivables.totalBelumLunas), `${formatNumber(data.receivables.belumLunasCount)} pesanan menunggu pelunasan | Lunas: ${formatNumber(data.receivables.lunasCount)}`],
            ['Piutang Macet >30 Hari (Periode)', formatCurrency(data.receivables.totalPiutangMacet), `${formatNumber(data.receivables.macetCount)} pesanan melewati batas 30 hari`],
        ],
        columnStyles: {
            0: { cellWidth: 62 },
            1: { cellWidth: 40, halign: 'right' },
            2: { cellWidth: 'auto' },
        },
    });
    y = doc.lastAutoTable.finalY + 6;

    // Ringkasan ROI Investor Mesin
    if (data.roiInvestors.investors.length > 0) {
        y = drawSectionBanner(doc, y, 'RINGKASAN SETORAN ROI INVESTOR MESIN', margin);
        autoTable(doc, {
            startY: y,
            margin: { left: margin, right: margin },
            theme: 'striped',
            styles: { fontSize: 7.8, cellPadding: 2, textColor: [15, 23, 42] },
            headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255] },
            head: [['Investor', 'Belum Setor (Pending)', 'Sudah Setor (Periode)', 'Sudah Setor (Total)', 'Jml Pending']],
            body: data.roiInvestors.investors.map(inv => [
                inv.investor,
                formatCurrency(inv.pendingTotal),
                formatCurrency(inv.settledPeriodTotal),
                formatCurrency(inv.settledAllTotal),
                `${formatNumber(inv.pendingCount)} item`,
            ]),
            columnStyles: {
                1: { halign: 'right' },
                2: { halign: 'right' },
                3: { halign: 'right' },
                4: { halign: 'center', cellWidth: 22 },
            },
        });
        y = doc.lastAutoTable.finalY + 6;
    }

    // Daftar Pesanan Belum Lunas / Piutang Macet
    if (data.receivables.unpaidOrders.length > 0) {
        y = drawSectionBanner(doc, y, `DAFTAR PESANAN BELUM LUNAS / MACET (${data.receivables.unpaidOrders.length} Pesanan)`, margin);
        autoTable(doc, {
            startY: y,
            margin: { left: margin, right: margin },
            theme: 'striped',
            styles: { fontSize: 7.5, cellPadding: 1.8, textColor: [15, 23, 42] },
            headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255] },
            head: [['ID Pesanan', 'Pelanggan', 'Total Harga', 'Sudah Bayar', 'Sisa Tagihan', 'Status']],
            body: data.receivables.unpaidOrders.map(o => [
                o.id,
                o.customer,
                formatCurrency(o.totalHarga),
                formatCurrency(o.sudahBayar),
                formatCurrency(o.sisaTagihan),
                o.statusLabel,
            ]),
            columnStyles: {
                0: { cellWidth: 24 },
                2: { halign: 'right', cellWidth: 28 },
                3: { halign: 'right', cellWidth: 28 },
                4: { halign: 'right', cellWidth: 28 },
                5: { halign: 'center', cellWidth: 30 },
            },
        });
        y = doc.lastAutoTable.finalY + 8;
    }

    // Area Tanda Tangan
    if (y > 235) {
        doc.addPage();
        y = 25;
    }
    const sigLeftX = margin + 12;
    const sigRightX = pageWidth - margin - 55;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text('Disiapkan oleh,', sigLeftX, y);
    doc.text('Mengetahui,', sigRightX, y);
    y += 20;

    doc.setFont('helvetica', 'bold');
    doc.text('_______________________', sigLeftX - 2, y);
    doc.text('_______________________', sigRightX - 2, y);
    y += 4.5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.text(data.meta.printedBy || 'Admin', sigLeftX, y);
    doc.text('Owner Gotten Indonesia', sigRightX, y);

    addFooters(doc);
    doc.save(`Laporan_Eksekutif_Gotten_${data.meta.filePeriodSlug}.pdf`);
}

/**
 * Generates Finance Transactions PDF (A4 Landscape).
 */
export async function downloadFinanceTransactionsPDF(data) {
    const doc = new jsPDF('l', 'mm', 'a4');
    const margin = 14;
    let y = await drawReportHeader(
        doc,
        'LAPORAN TRANSAKSI ARUS KAS',
        data.meta.filterSummary,
        data.meta.printedAt,
        data.meta.printedBy
    );

    // Compact summary strip
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text(
        `Total Transaksi: ${formatNumber(data.txSummary.count)}   |   Debit Masuk: ${formatCurrency(data.txSummary.totalIn)}   |   Kredit Keluar: ${formatCurrency(data.txSummary.totalOut)}   |   Selisih Bersih: ${formatCurrency(data.txSummary.netBalance)}`,
        margin,
        y
    );
    y += 5;

    const bodyRows = data.transactions.map((tx, idx) => {
        const detailText = tx.hpp_detail_text && tx.hpp_detail_text !== '-'
            ? `[${tx.hpp_detail_text}] ${tx.description}`
            : tx.description;
        return [
            idx + 1,
            tx.date,
            tx.order_id,
            tx.customer,
            tx.type_label,
            tx.category_path,
            detailText,
            tx.amount_in > 0 ? formatCurrency(tx.amount_in) : '-',
            tx.amount_out > 0 ? formatCurrency(tx.amount_out) : '-',
        ];
    });

    autoTable(doc, {
        startY: y,
        margin: { left: margin, right: margin, bottom: 18 },
        theme: 'striped',
        styles: { fontSize: 7.4, cellPadding: 2, textColor: [15, 23, 42], overflow: 'linebreak' },
        headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontStyle: 'bold' },
        footStyles: { fillColor: [226, 232, 240], textColor: [15, 23, 42], fontStyle: 'bold' },
        head: [['No', 'Tanggal', 'ID Pesanan', 'Pelanggan', 'Tipe', 'Kategori', 'Detail Jahit / Keterangan', 'Masuk', 'Keluar']],
        body: bodyRows.length > 0 ? bodyRows : [['-', '-', '-', 'Belum ada transaksi pada filter ini', '-', '-', '-', '-', '-']],
        foot: [['', '', '', '', '', '', 'TOTAL', formatCurrency(data.txSummary.totalIn), formatCurrency(data.txSummary.totalOut)]],
        columnStyles: {
            0: { halign: 'center', cellWidth: 9 },
            1: { halign: 'center', cellWidth: 21 },
            2: { halign: 'center', cellWidth: 22 },
            3: { cellWidth: 32 },
            4: { halign: 'center', cellWidth: 23 },
            5: { cellWidth: 38 },
            6: { cellWidth: 'auto' },
            7: { halign: 'right', cellWidth: 28 },
            8: { halign: 'right', cellWidth: 28 },
        },
    });

    addFooters(doc);
    doc.save(`Arus_Kas_Gotten_${data.meta.filePeriodSlug}.pdf`);
}

/**
 * Generates Order Profit/Loss PDF (A4 Landscape).
 */
export async function downloadFinanceProfitPDF(data) {
    const doc = new jsPDF('l', 'mm', 'a4');
    const margin = 14;
    let y = await drawReportHeader(
        doc,
        'LAPORAN LABA / RUGI PESANAN',
        data.meta.filterSummary,
        data.meta.printedAt,
        data.meta.printedBy
    );

    const ps = data.profitSummary;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text(
        `Pesanan: ${formatNumber(ps.orderCount)} (${formatNumber(ps.lunasCount)} Lunas)   |   Total Harga: ${formatCurrency(ps.totalHarga)}   |   Uang Masuk: ${formatCurrency(ps.totalIncome)}   |   Total HPP: ${formatCurrency(ps.totalHpp)}   |   Laba Aktual: ${formatCurrency(ps.totalLabaAktual)} (${ps.avgMargin}%)`,
        margin,
        y
    );
    y += 5;

    const bodyRows = data.orderProfitList.map((op, idx) => [
        idx + 1,
        op.order_id,
        op.tanggal,
        op.customer,
        op.product,
        formatNumber(op.qty),
        formatCurrency(op.totalHarga),
        formatCurrency(op.totalIncome),
        formatCurrency(op.sisaTagihan),
        formatCurrency(op.totalHpp),
        formatCurrency(op.labaAktual),
        `${op.margin}%`,
        op.paymentLabel,
    ]);

    autoTable(doc, {
        startY: y,
        margin: { left: margin, right: margin, bottom: 18 },
        theme: 'striped',
        styles: { fontSize: 7.2, cellPadding: 1.8, textColor: [15, 23, 42], overflow: 'linebreak' },
        headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontStyle: 'bold' },
        footStyles: { fillColor: [226, 232, 240], textColor: [15, 23, 42], fontStyle: 'bold' },
        head: [['No', 'ID Pesanan', 'Tanggal', 'Pelanggan', 'Produk', 'Qty', 'Total Harga', 'Uang Masuk', 'Sisa', 'Total HPP', 'Laba Aktual', 'Margin', 'Status']],
        body: bodyRows.length > 0 ? bodyRows : [['-', '-', '-', 'Belum ada pesanan pada filter ini', '-', '-', '-', '-', '-', '-', '-', '-', '-']],
        foot: [[
            '', '', '', '', 'TOTAL',
            formatNumber(data.orderProfitList.reduce((s, o) => s + o.qty, 0)),
            formatCurrency(ps.totalHarga),
            formatCurrency(ps.totalIncome),
            formatCurrency(ps.totalSisa),
            formatCurrency(ps.totalHpp),
            formatCurrency(ps.totalLabaAktual),
            `${ps.avgMargin}%`,
            '',
        ]],
        columnStyles: {
            0: { halign: 'center', cellWidth: 8 },
            1: { halign: 'center', cellWidth: 20 },
            2: { halign: 'center', cellWidth: 20 },
            3: { cellWidth: 28 },
            4: { cellWidth: 28 },
            5: { halign: 'right', cellWidth: 11 },
            6: { halign: 'right', cellWidth: 24 },
            7: { halign: 'right', cellWidth: 24 },
            8: { halign: 'right', cellWidth: 22 },
            9: { halign: 'right', cellWidth: 24 },
            10: { halign: 'right', cellWidth: 24 },
            11: { halign: 'right', cellWidth: 14 },
            12: { halign: 'center', cellWidth: 22 },
        },
    });

    addFooters(doc);
    doc.save(`Laba_Rugi_Pesanan_Gotten_${data.meta.filePeriodSlug}.pdf`);
}

/**
 * Generates Orders & Receivables PDF (A4 Landscape).
 */
export async function downloadOrdersPDF(data) {
    const doc = new jsPDF('l', 'mm', 'a4');
    const margin = 14;
    let y = await drawReportHeader(
        doc,
        'LAPORAN DAFTAR PESANAN & PIUTANG',
        data.meta.filterSummary,
        data.meta.printedAt,
        data.meta.printedBy
    );

    const s = data.summary;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(15, 23, 42);
    doc.text(
        `Pesanan: ${formatNumber(s.totalOrders)} (${formatNumber(s.totalQty)} pcs)   |   Total Harga: ${formatCurrency(s.totalHarga)}   |   Sudah Bayar: ${formatCurrency(s.totalPaid)}   |   Sisa Tagihan: ${formatCurrency(s.totalSisa)}   |   Diikhlaskan: ${formatCurrency(s.totalDiikhlaskan)}`,
        margin,
        y
    );
    y += 5;

    const bodyRows = data.orders.map((o, idx) => [
        idx + 1,
        o.id,
        o.tanggal,
        o.deadline,
        o.customer,
        o.product,
        formatNumber(o.qty),
        formatCurrency(o.price),
        formatCurrency(o.sudahBayar),
        formatCurrency(o.sisaTagihan),
        o.paymentLabel,
        o.statusLabel,
    ]);

    autoTable(doc, {
        startY: y,
        margin: { left: margin, right: margin, bottom: 18 },
        theme: 'striped',
        styles: { fontSize: 7.2, cellPadding: 1.8, textColor: [15, 23, 42], overflow: 'linebreak' },
        headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontStyle: 'bold' },
        footStyles: { fillColor: [226, 232, 240], textColor: [15, 23, 42], fontStyle: 'bold' },
        head: [['No', 'ID Pesanan', 'Tanggal', 'Deadline', 'Pelanggan', 'Produk', 'Qty', 'Total Harga', 'Sudah Bayar', 'Sisa Tagihan', 'Status Bayar', 'Produksi']],
        body: bodyRows.length > 0 ? bodyRows : [['-', '-', '-', '-', 'Belum ada pesanan pada filter ini', '-', '-', '-', '-', '-', '-', '-']],
        foot: [[
            '', '', '', '', '', 'TOTAL',
            formatNumber(s.totalQty),
            formatCurrency(s.totalHarga),
            formatCurrency(s.totalPaid),
            formatCurrency(s.totalSisa),
            '',
            '',
        ]],
        columnStyles: {
            0: { halign: 'center', cellWidth: 8 },
            1: { halign: 'center', cellWidth: 21 },
            2: { halign: 'center', cellWidth: 20 },
            3: { halign: 'center', cellWidth: 20 },
            4: { cellWidth: 32 },
            5: { cellWidth: 34 },
            6: { halign: 'right', cellWidth: 11 },
            7: { halign: 'right', cellWidth: 26 },
            8: { halign: 'right', cellWidth: 26 },
            9: { halign: 'right', cellWidth: 26 },
            10: { halign: 'center', cellWidth: 26 },
            11: { halign: 'center', cellWidth: 19 },
        },
    });

    addFooters(doc);
    doc.save(`Daftar_Pesanan_Gotten_${data.meta.filePeriodSlug}.pdf`);
}

/**
 * Generates Customer Database & Loyalty Ranking PDF (A4 Landscape).
 */
export async function downloadCustomersPDF(data) {
    const doc = new jsPDF('l', 'mm', 'a4');
    const margin = 14;
    let y = await drawReportHeader(
        doc,
        'LAPORAN DATABASE & PERINGKAT PELANGGAN',
        data.meta.filterSummary,
        data.meta.printedAt,
        data.meta.printedBy
    );

    const s = data.summary;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(15, 23, 42);
    doc.text(
        `Total Pelanggan: ${formatNumber(s.totalCustomers)}   |   Total Pesanan: ${formatNumber(s.totalOrders)}   |   Total Qty: ${formatNumber(s.totalQty)} pcs   |   Total Belanja: ${formatCurrency(s.totalRevenue)}   |   Top Customer: ${s.topCustomerName}`,
        margin,
        y
    );
    y += 5;

    const bodyRows = data.customers.map(c => [
        `#${c.rank}`,
        c.name,
        c.company,
        c.phone,
        c.address,
        formatNumber(c.orderCount),
        formatNumber(c.totalQty),
        formatCurrency(c.totalSpent),
        formatCurrency(c.averageOrderValue),
        c.latestOrder,
    ]);

    autoTable(doc, {
        startY: y,
        margin: { left: margin, right: margin, bottom: 18 },
        theme: 'striped',
        styles: { fontSize: 7.4, cellPadding: 1.9, textColor: [15, 23, 42], overflow: 'linebreak' },
        headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontStyle: 'bold' },
        footStyles: { fillColor: [226, 232, 240], textColor: [15, 23, 42], fontStyle: 'bold' },
        head: [['Rank', 'Nama Pelanggan', 'Instansi / Tim', 'No. HP / WA', 'Alamat', 'Order', 'Qty', 'Total Belanja', 'Rata-rata', 'Terakhir']],
        body: bodyRows.length > 0 ? bodyRows : [['-', 'Belum ada pelanggan pada filter ini', '-', '-', '-', '-', '-', '-', '-', '-']],
        foot: [[
            '', `${formatNumber(s.totalCustomers)} Pelanggan`, '', '', 'TOTAL',
            formatNumber(s.totalOrders),
            formatNumber(s.totalQty),
            formatCurrency(s.totalRevenue),
            '',
            '',
        ]],
        columnStyles: {
            0: { halign: 'center', cellWidth: 12 },
            1: { cellWidth: 34 },
            2: { cellWidth: 32 },
            3: { cellWidth: 28 },
            4: { cellWidth: 'auto' },
            5: { halign: 'right', cellWidth: 14 },
            6: { halign: 'right', cellWidth: 16 },
            7: { halign: 'right', cellWidth: 30 },
            8: { halign: 'right', cellWidth: 26 },
            9: { halign: 'center', cellWidth: 22 },
        },
    });

    addFooters(doc);
    doc.save(`Database_Pelanggan_Gotten_${data.meta.filePeriodSlug}.pdf`);
}

/**
 * Generates Work Order / Production Summary PDF (A4 Landscape, tabular without design images).
 */
export async function downloadWorkOrdersPDF(data) {
    const doc = new jsPDF('l', 'mm', 'a4');
    const margin = 14;
    let y = await drawReportHeader(
        doc,
        'LAPORAN REKAP WORK ORDER / PRODUKSI',
        data.meta.filterSummary,
        data.meta.printedAt,
        data.meta.printedBy
    );

    const s = data.summary;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(15, 23, 42);
    doc.text(
        `Total SPK: ${formatNumber(s.totalWorkOrders)}   |   Total Produksi: ${formatNumber(s.totalPcs)} pcs   |   Stel Celana: ${formatNumber(s.stelCelanaCount)} SPK   |   Baju Saja: ${formatNumber(s.bajuSajaCount)} SPK`,
        margin,
        y
    );
    y += 5;

    const bodyRows = data.workOrders.map((wo, idx) => [
        idx + 1,
        wo.wo_number,
        wo.order_id,
        wo.tanggal_masuk,
        wo.tanggal_keluar,
        wo.project_name,
        wo.customer,
        wo.bahan,
        wo.jenis,
        formatNumber(wo.qty),
        wo.status_label,
    ]);

    autoTable(doc, {
        startY: y,
        margin: { left: margin, right: margin, bottom: 18 },
        theme: 'striped',
        styles: { fontSize: 7.2, cellPadding: 1.8, textColor: [15, 23, 42], overflow: 'linebreak' },
        headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontStyle: 'bold' },
        footStyles: { fillColor: [226, 232, 240], textColor: [15, 23, 42], fontStyle: 'bold' },
        head: [['No', 'No. WO', 'ID Pesanan', 'Tgl Masuk', 'Target Keluar', 'Nama Project / Tim', 'Pelanggan', 'Bahan', 'Jenis', 'Qty', 'Status']],
        body: bodyRows.length > 0 ? bodyRows : [['-', '-', '-', '-', '-', 'Belum ada Work Order pada filter ini', '-', '-', '-', '-', '-']],
        foot: [[
            '', `${formatNumber(s.totalWorkOrders)} SPK`, '', '', '', '', '', '', 'TOTAL',
            formatNumber(s.totalPcs),
            '',
        ]],
        columnStyles: {
            0: { halign: 'center', cellWidth: 8 },
            1: { halign: 'center', cellWidth: 27 },
            2: { halign: 'center', cellWidth: 21 },
            3: { halign: 'center', cellWidth: 21 },
            4: { halign: 'center', cellWidth: 25 },
            5: { cellWidth: 36 },
            6: { cellWidth: 32 },
            7: { cellWidth: 28 },
            8: { halign: 'center', cellWidth: 21 },
            9: { halign: 'right', cellWidth: 14 },
            10: { halign: 'center', cellWidth: 20 },
        },
    });

    addFooters(doc);
    doc.save(`Rekap_Work_Order_Gotten_${data.meta.filePeriodSlug}.pdf`);
}
