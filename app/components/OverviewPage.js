'use client';

import { useEffect, useRef, useState } from 'react';
import Chart from 'chart.js/auto';
import { useDialog } from './DialogProvider';
import ExportDropdown, { downloadExcelFromUrl, fetchExportJson } from './ExportDropdown';
import { downloadExecutivePDF } from '@/lib/exportPdf';

function formatCurrency(num) {
    return 'Rp ' + (num || 0).toLocaleString('id-ID');
}

function formatDate(dateStr) {
    const d = new Date(dateStr);
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agt', 'Sep', 'Okt', 'Nov', 'Des'];
    return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
}

function getStatusLabel(status) {
    const labels = { baru: '● Baru', proses: '● Diproses', selesai: '● Selesai', dikirim: '● Dikirim', pending: '● Pending', lunas: '● Lunas', dp: '● DP' };
    return labels[status] || status;
}

function AnimatedValue({ target, prefix = '' }) {
    const [value, setValue] = useState(0);
    useEffect(() => {
        const duration = 1500;
        const startTime = performance.now();
        function update(currentTime) {
            const elapsed = currentTime - startTime;
            const progress = Math.min(elapsed / duration, 1);
            const ease = 1 - Math.pow(1 - progress, 3);
            setValue(Math.floor(target * ease));
            if (progress < 1) requestAnimationFrame(update);
        }
        requestAnimationFrame(update);
    }, [target]);
    return <>{prefix}{value.toLocaleString('id-ID')}</>;
}

const monthOptions = [
    { value: '', label: 'Semua Bulan' },
    { value: '01', label: 'Januari' }, { value: '02', label: 'Februari' }, { value: '03', label: 'Maret' },
    { value: '04', label: 'April' }, { value: '05', label: 'Mei' }, { value: '06', label: 'Juni' },
    { value: '07', label: 'Juli' }, { value: '08', label: 'Agustus' }, { value: '09', label: 'September' },
    { value: '10', label: 'Oktober' }, { value: '11', label: 'November' }, { value: '12', label: 'Desember' },
];
const currentYear = new Date().getFullYear();
const yearOptions = [{ value: '', label: 'Semua Tahun' }, ...Array.from({ length: 5 }, (_, i) => ({ value: String(currentYear - i), label: String(currentYear - i) }))];

export default function OverviewPage({ onViewOrders, onOrderClick, isSuperadmin = false }) {
    const { alertDialog } = useDialog();
    const [data, setData] = useState(null);
    const [finData, setFinData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [exporting, setExporting] = useState(false);
    const [availableYears, setAvailableYears] = useState([]);
    const [filterYear, setFilterYear] = useState('');
    const [filterMonth, setFilterMonth] = useState('');
    const revenueChartRef = useRef(null);
    const cashflowChartRef = useRef(null);
    const revenueInstance = useRef(null);
    const cashflowInstance = useRef(null);

    // Ambil daftar tahun unik secara dinamis dari database
    useEffect(() => {
        fetch('/api/orders/years')
            .then(r => r.json())
            .then(years => {
                if (Array.isArray(years) && years.length > 0) {
                    setAvailableYears(years);
                } else {
                    setAvailableYears([String(new Date().getFullYear())]);
                }
            })
            .catch(() => {
                setAvailableYears([String(new Date().getFullYear())]);
            });
    }, []);

    function handleResetFilters() {
        setFilterYear('');
        setFilterMonth('');
    }

    async function handleExport(format) {
        if (!isSuperadmin || exporting) return;
        setExporting(true);
        try {
            const params = new URLSearchParams({ format });
            if (filterYear) params.set('year', filterYear);
            if (filterMonth) params.set('month', filterMonth);
            const url = `/api/export/executive?${params.toString()}`;

            if (format === 'xlsx') {
                await downloadExcelFromUrl(url, 'Laporan_Eksekutif_Gotten.xlsx');
            } else {
                const payload = await fetchExportJson(url);
                await downloadExecutivePDF(payload);
            }
        } catch (err) {
            await alertDialog({
                title: 'Export Gagal',
                message: err?.message || 'Terjadi kesalahan saat menyiapkan laporan eksekutif.',
                variant: 'danger',
            });
        } finally {
            setExporting(false);
        }
    }

    function fetchData() {
        setLoading(true);
        let dashUrl = '/api/dashboard?';
        let finUrl = '/api/finance?';
        if (filterYear) { dashUrl += `year=${filterYear}&`; finUrl += `year=${filterYear}&`; }
        if (filterMonth) { dashUrl += `month=${filterMonth}&`; finUrl += `month=${filterMonth}&`; }

        Promise.all([
            fetch(dashUrl).then(r => r.json()),
            fetch(finUrl).then(r => r.json()),
        ])
            .then(([dashData, fin]) => {
                if (!dashData || dashData.error || !dashData.kpi) {
                    console.error('Dashboard API error:', dashData?.error);
                    dashData = null;
                }
                if (!fin || fin.error || !fin.summary) {
                    console.error('Finance API error:', fin?.error);
                    fin = null;
                }
                setData(dashData);
                setFinData(fin);
                setLoading(false);
            })
            .catch(err => { console.error(err); setLoading(false); });
    }

    useEffect(() => { fetchData(); }, [filterYear, filterMonth]);

    useEffect(() => {
        if (!data || !finData || !revenueChartRef.current) return;
        if (!Array.isArray(data.monthlyRevenue) || !Array.isArray(finData.monthlyCashflow)) return;
        if (data.monthlyRevenue.length === 0 && finData.monthlyCashflow.length === 0) return;

        if (revenueInstance.current) revenueInstance.current.destroy();
        if (cashflowInstance.current) cashflowInstance.current.destroy();

        const isDark = document.documentElement.getAttribute('data-theme') !== 'light';
        const gridColor = isDark ? 'rgba(148, 163, 184, 0.06)' : 'rgba(148, 163, 184, 0.12)';
        const bgColor = isDark ? '#0f1117' : '#f0f2f5';

        const ctx = revenueChartRef.current.getContext('2d');
        const gradient1 = ctx.createLinearGradient(0, 0, 0, 260);
        gradient1.addColorStop(0, 'rgba(52, 211, 153, 0.3)');
        gradient1.addColorStop(1, 'rgba(52, 211, 153, 0)');
        const gradient2 = ctx.createLinearGradient(0, 0, 0, 260);
        gradient2.addColorStop(0, 'rgba(248, 113, 113, 0.2)');
        gradient2.addColorStop(1, 'rgba(248, 113, 113, 0)');

        if (data.monthlyRevenue.length > 0) {
            revenueInstance.current = new Chart(ctx, {
                type: 'line',
                data: {
                    labels: data.monthlyRevenue.map(m => m.month),
                    datasets: [
                        {
                            label: 'Pemasukan (Juta)', data: data.monthlyRevenue.map(m => m.revenue),
                            borderColor: '#34d399', backgroundColor: gradient1, fill: true, tension: 0.4,
                            borderWidth: 2.5, pointRadius: 4, pointBackgroundColor: '#34d399',
                            pointBorderColor: bgColor, pointBorderWidth: 2, pointHoverRadius: 6,
                        },
                        {
                            label: 'Pengeluaran (Juta)', data: data.monthlyRevenue.map(m => m.expense || Math.round(m.revenue * 0.6)),
                            borderColor: '#f87171', backgroundColor: gradient2, fill: true, tension: 0.4,
                            borderWidth: 2.5, pointRadius: 4, pointBackgroundColor: '#f87171',
                            pointBorderColor: bgColor, pointBorderWidth: 2, pointHoverRadius: 6,
                        }
                    ]
                },
                options: {
                    responsive: true, maintainAspectRatio: false,
                    interaction: { mode: 'index', intersect: false },
                    plugins: {
                        legend: { display: false },
                        tooltip: {
                            backgroundColor: 'rgba(26, 29, 39, 0.95)', borderColor: 'rgba(148, 163, 184, 0.1)', borderWidth: 1, padding: 12,
                            callbacks: { label: (ctx) => `${ctx.dataset.label}: Rp ${ctx.parsed.y} Juta` }
                        }
                    },
                    scales: {
                        x: { grid: { color: gridColor, drawBorder: false } },
                        y: { grid: { color: gridColor, drawBorder: false }, ticks: { callback: v => `Rp ${v}jt` } },
                    }
                }
            });
        }

        if (cashflowChartRef.current && finData.monthlyCashflow.length > 0) {
            cashflowInstance.current = new Chart(cashflowChartRef.current.getContext('2d'), {
                type: 'bar',
                data: {
                    labels: finData.monthlyCashflow.map(m => m.month),
                    datasets: [
                        { label: 'Pemasukan', data: finData.monthlyCashflow.map(m => m.income), backgroundColor: 'rgba(52, 211, 153, 0.7)', borderColor: '#34d399', borderWidth: 1, borderRadius: 6, borderSkipped: false },
                        { label: 'Pengeluaran', data: finData.monthlyCashflow.map(m => m.expense), backgroundColor: 'rgba(248, 113, 113, 0.7)', borderColor: '#f87171', borderWidth: 1, borderRadius: 6, borderSkipped: false }
                    ]
                },
                options: {
                    responsive: true, maintainAspectRatio: false,
                    plugins: {
                        legend: { display: true, position: 'top', labels: { usePointStyle: true, pointStyle: 'circle', padding: 15 } },
                        tooltip: { backgroundColor: 'rgba(26, 29, 39, 0.95)', callbacks: { label: ctx => `${ctx.dataset.label}: Rp ${ctx.parsed.y} Juta` } }
                    },
                    scales: { x: { grid: { color: gridColor, drawBorder: false } }, y: { grid: { color: gridColor, drawBorder: false }, ticks: { callback: v => `Rp ${v}jt` } } }
                }
            });
        }

        return () => {
            if (revenueInstance.current) revenueInstance.current.destroy();
            if (cashflowInstance.current) cashflowInstance.current.destroy();
        };
    }, [data, finData]);

    if (loading) return (
        <div className="page-content">
            <div className="kpi-grid">{[1, 2, 3, 4].map(i => <div key={i} className="skeleton skeleton-card" />)}</div>
            <div className="charts-row">
                <div className="skeleton" style={{ height: 320 }} />
                <div className="skeleton" style={{ height: 320 }} />
            </div>
        </div>
    );

    if (!data || !finData) return (
        <div className="page-content">
            <div className="card" style={{ padding: '2rem', textAlign: 'center' }}>
                <span className="material-icons-round" style={{ fontSize: '2.5rem', color: '#f87171' }}>error_outline</span>
                <h3 style={{ margin: '0.75rem 0 0.25rem' }}>Gagal memuat data ringkasan</h3>
                <p style={{ opacity: 0.7, marginBottom: '1rem' }}>Terjadi kendala saat mengambil data dari server. Silakan coba lagi.</p>
                <button className="btn btn-primary" onClick={fetchData}>
                    <span className="material-icons-round">refresh</span> Muat Ulang
                </button>
            </div>
        </div>
    );

    const profit = (data.kpi.totalIn || finData.summary.totalIn) - (data.kpi.totalOut || finData.summary.totalOut);
    const totalIn = data.kpi.totalIn || finData.summary.totalIn;
    const profitMargin = totalIn > 0 ? ((profit / totalIn) * 100).toFixed(1) : 0;

    // Order profit/loss data from dashboard API
    const ops = data.orderProfitSummary || { totalLabaBersih: 0, totalHpp: 0, totalHargaPesanan: 0, avgMargin: 0, orderCount: 0, lunasCount: 0 };
    const orderProfitList = data.orderProfitData || [];

    return (
        <div className="page-content">
            {/* Filter Bar (Konsisten 38px) */}
            <div style={{
                background: 'var(--bg-card)',
                borderRadius: '12px',
                border: '1px solid var(--border-color)',
                padding: '0.85rem 1rem',
                boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
                marginBottom: '1.25rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '0.75rem'
            }}>
                <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: '0.65rem'
                }}>
                    {/* Filter Tahun */}
                    <div style={{ minWidth: '140px' }}>
                        <select
                            value={filterYear}
                            onChange={e => setFilterYear(e.target.value)}
                            className="form-input"
                            style={{
                                height: '38px',
                                padding: '0 0.75rem',
                                fontSize: '0.85rem',
                                width: '100%',
                                boxSizing: 'border-box',
                                background: 'var(--bg-card)',
                                cursor: 'pointer'
                            }}
                        >
                            <option value="">Semua Tahun</option>
                            {availableYears.map(y => (
                                <option key={y} value={y}>Tahun {y}</option>
                            ))}
                        </select>
                    </div>

                    {/* Filter Bulan */}
                    <div style={{ minWidth: '150px' }}>
                        <select
                            value={filterMonth}
                            onChange={e => setFilterMonth(e.target.value)}
                            className="form-input"
                            style={{
                                height: '38px',
                                padding: '0 0.75rem',
                                fontSize: '0.85rem',
                                width: '100%',
                                boxSizing: 'border-box',
                                background: 'var(--bg-card)',
                                cursor: 'pointer'
                            }}
                        >
                            {monthOptions.map(m => (
                                <option key={m.value} value={m.value}>{m.label}</option>
                            ))}
                        </select>
                    </div>

                    {/* Reset Button */}
                    {(filterYear || filterMonth) && (
                        <button
                            type="button"
                            onClick={handleResetFilters}
                            className="btn-secondary"
                            style={{
                                height: '38px',
                                padding: '0 0.85rem',
                                fontSize: '0.82rem',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.35rem',
                                borderRadius: '8px',
                                whiteSpace: 'nowrap'
                            }}
                            title="Reset filter ke Semua Waktu"
                        >
                            <span className="material-icons-round" style={{ fontSize: '1rem' }}>restart_alt</span>
                            Reset Filter
                        </button>
                    )}
                </div>

                {/* Indikator Periode Aktif + Export */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                    <div style={{
                        fontSize: '0.82rem',
                        fontWeight: 700,
                        color: 'var(--accent-primary)',
                        background: 'rgba(99, 102, 241, 0.1)',
                        padding: '0.35rem 0.75rem',
                        borderRadius: '6px',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.35rem'
                    }}>
                        <span className="material-icons-round" style={{ fontSize: '0.95rem' }}>calendar_today</span>
                        Periode: {filterMonth ? monthOptions.find(m => m.value === filterMonth)?.label : 'Semua Bulan'} {filterYear ? filterYear : 'Semua Tahun'}
                    </div>

                    {isSuperadmin && (
                        <ExportDropdown
                            loading={exporting}
                            options={[
                                {
                                    label: 'Export Excel (.xlsx)',
                                    sublabel: 'All-in-One 5 Sheet (Ringkasan, Laba/Rugi, Arus Kas, Biaya, Pesanan)',
                                    icon: 'table_view',
                                    iconColor: '#10b981',
                                    onClick: () => handleExport('xlsx'),
                                },
                                {
                                    label: 'Export PDF (.pdf)',
                                    sublabel: 'Laporan Rekap Eksekutif siap kirim WA / cetak',
                                    icon: 'picture_as_pdf',
                                    iconColor: '#ef4444',
                                    onClick: () => handleExport('pdf'),
                                },
                            ]}
                        />
                    )}
                </div>
            </div>

            {/* Financial KPI Grid (Arus Kas) */}
            <div className="kpi-grid">
                <div className="kpi-card" style={{ '--accent': '#34d399' }}>
                    <div className="kpi-icon" style={{ background: 'rgba(52,211,153,0.1)' }}>
                        <span className="material-icons-round" style={{ color: '#34d399' }}>trending_up</span>
                    </div>
                    <div className="kpi-content">
                        <span className="kpi-label">Total Pemasukan Kas</span>
                        <span className="kpi-value"><AnimatedValue target={finData.summary.totalIn} prefix="Rp " /></span>
                        <span className="kpi-change positive">
                            <span className="material-icons-round">trending_up</span>Penerimaan riil kas
                        </span>
                    </div>
                </div>
                <div className="kpi-card" style={{ '--accent': '#f87171' }}>
                    <div className="kpi-icon" style={{ background: 'rgba(248,113,113,0.1)' }}>
                        <span className="material-icons-round" style={{ color: '#f87171' }}>trending_down</span>
                    </div>
                    <div className="kpi-content">
                        <span className="kpi-label">Total Pengeluaran Kas</span>
                        <span className="kpi-value"><AnimatedValue target={finData.summary.totalOut} prefix="Rp " /></span>
                        <span className="kpi-change negative">
                            <span className="material-icons-round">warning</span>Biaya operasional &amp; HPP
                        </span>
                    </div>
                </div>
                <div className="kpi-card" style={{ '--accent': '#a78bfa' }}>
                    <div className="kpi-icon" style={{ background: 'rgba(167,139,250,0.1)' }}>
                        <span className="material-icons-round" style={{ color: '#a78bfa' }}>account_balance</span>
                    </div>
                    <div className="kpi-content">
                        <span className="kpi-label">Saldo Kas Bersih</span>
                        <span className="kpi-value"><AnimatedValue target={profit} prefix="Rp " /></span>
                        <span className="kpi-change positive">
                            <span className="material-icons-round">analytics</span>Margin kas {profitMargin}%
                        </span>
                    </div>
                </div>
                <div className="kpi-card" style={{ '--accent': '#3b82f6' }}>
                    <div className="kpi-icon" style={{ background: 'rgba(59,130,246,0.1)' }}>
                        <span className="material-icons-round" style={{ color: '#3b82f6' }}>receipt_long</span>
                    </div>
                    <div className="kpi-content">
                        <span className="kpi-label">Total Omset</span>
                        <span className="kpi-value"><AnimatedValue target={data.kpi.totalRevenue} prefix="Rp " /></span>
                        <span className="kpi-change positive">
                            <span className="material-icons-round">receipt</span>{data.kpi.totalOrders} pesanan ({data.kpi.activeOrders} aktif)
                        </span>
                    </div>
                </div>
            </div>

            {/* Analisa Piutang & Penyelesaian Tagihan */}
            <div style={{
                background: 'var(--bg-card)',
                borderRadius: '12px',
                border: '1px solid var(--border-color)',
                padding: '1.25rem',
                marginBottom: '1.5rem',
                boxShadow: '0 2px 6px rgba(0,0,0,0.03)'
            }}>
                <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    marginBottom: '1rem',
                    flexWrap: 'wrap',
                    gap: '0.5rem'
                }}>
                    <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                        <span className="material-icons-round" style={{ color: '#3b82f6', fontSize: '1.2rem' }}>account_balance_wallet</span>
                        Status Piutang &amp; Penyelesaian Tagihan Pelanggan
                    </h3>
                    <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                        Berdasarkan periode filter terpilih
                    </span>
                </div>

                <div style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
                    gap: '1rem'
                }}>
                    {/* Kartu 1: Piutang Diikhlaskan */}
                    <div style={{
                        background: 'rgba(59, 130, 246, 0.06)',
                        border: '1px solid rgba(59, 130, 246, 0.25)',
                        borderRadius: '10px',
                        padding: '1rem'
                    }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.4rem' }}>
                            <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#3b82f6', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                                <span className="material-icons-round" style={{ fontSize: '1.1rem' }}>handshake</span>
                                Piutang Diikhlaskan
                            </span>
                            <span style={{ fontSize: '0.72rem', background: '#3b82f6', color: '#fff', padding: '0.15rem 0.5rem', borderRadius: '999px', fontWeight: 700 }}>
                                {data.kpi.diikhlaskanCount || 0} Proyek
                            </span>
                        </div>
                        <div style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                            <AnimatedValue target={data.kpi.totalPiutangDiikhlaskan || 0} prefix="Rp " />
                        </div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.35rem', lineHeight: 1.4 }}>
                            Tagihan ditutup karena kesepakatan customer melunasi semampunya.
                        </div>
                    </div>

                    {/* Kartu 2: Piutang Macet (> 30 Hari) */}
                    <div style={{
                        background: 'rgba(239, 68, 68, 0.06)',
                        border: '1px solid rgba(239, 68, 68, 0.25)',
                        borderRadius: '10px',
                        padding: '1rem'
                    }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.4rem' }}>
                            <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#ef4444', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                                <span className="material-icons-round" style={{ fontSize: '1.1rem' }}>error_outline</span>
                                Piutang Macet (&gt; 30 Hari)
                            </span>
                            <span style={{ fontSize: '0.72rem', background: '#ef4444', color: '#fff', padding: '0.15rem 0.5rem', borderRadius: '999px', fontWeight: 700 }}>
                                {data.kpi.macetCount || 0} Proyek
                            </span>
                        </div>
                        <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#ef4444' }}>
                            <AnimatedValue target={data.kpi.totalPiutangMacet || 0} prefix="Rp " />
                        </div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.35rem', lineHeight: 1.4 }}>
                            Belum lunas lewat 30 hari dari tanggal selesai / deadline pengerjaan.
                        </div>
                    </div>

                    {/* Kartu 3: Sisa Piutang Berjalan */}
                    <div style={{
                        background: 'rgba(245, 158, 11, 0.06)',
                        border: '1px solid rgba(245, 158, 11, 0.25)',
                        borderRadius: '10px',
                        padding: '1rem'
                    }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.4rem' }}>
                            <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#d97706', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                                <span className="material-icons-round" style={{ fontSize: '1.1rem' }}>hourglass_empty</span>
                                Piutang Berjalan (Normal)
                            </span>
                            <span style={{ fontSize: '0.72rem', background: '#d97706', color: '#fff', padding: '0.15rem 0.5rem', borderRadius: '999px', fontWeight: 700 }}>
                                {data.kpi.belumLunasCount || 0} Proyek
                            </span>
                        </div>
                        <div style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                            <AnimatedValue target={data.kpi.totalBelumLunas || 0} prefix="Rp " />
                        </div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.35rem', lineHeight: 1.4 }}>
                            Tagihan aktif dalam termin pengerjaan normal (&le; 30 hari).
                        </div>
                    </div>
                </div>
            </div>

            {/* Order Profit/Loss KPI Row (Target vs Realisasi) */}
            {ops.orderCount > 0 && (
                <div className="kpi-grid" style={{ marginTop: '0' }}>
                    <div className="kpi-card" style={{ '--accent': (ops.totalLabaBersihRealisasi ?? ops.totalLabaBersih) >= 0 ? '#34d399' : '#f87171' }}>
                        <div className="kpi-icon" style={{ background: (ops.totalLabaBersihRealisasi ?? ops.totalLabaBersih) >= 0 ? 'rgba(52,211,153,0.1)' : 'rgba(248,113,113,0.1)' }}>
                            <span className="material-icons-round" style={{ color: (ops.totalLabaBersihRealisasi ?? ops.totalLabaBersih) >= 0 ? '#34d399' : '#f87171' }}>analytics</span>
                        </div>
                        <div className="kpi-content">
                            <span className="kpi-label">Laba Bersih Realisasi</span>
                            <span className="kpi-value"><AnimatedValue target={ops.totalLabaBersihRealisasi ?? ops.totalLabaBersih} prefix="Rp " /></span>
                            <span className="kpi-change positive" style={{ fontSize: '0.73rem', marginTop: '0.2rem' }}>
                                Target: {formatCurrency(ops.totalLabaBersih)} {ops.totalDiikhlaskan > 0 && `(-${formatCurrency(ops.totalDiikhlaskan)})`}
                            </span>
                        </div>
                    </div>

                    <div className="kpi-card" style={{ '--accent': '#f59e0b' }}>
                        <div className="kpi-icon" style={{ background: 'rgba(245,158,11,0.1)' }}>
                            <span className="material-icons-round" style={{ color: '#f59e0b' }}>inventory_2</span>
                        </div>
                        <div className="kpi-content">
                            <span className="kpi-label">Total HPP Proyek</span>
                            <span className="kpi-value"><AnimatedValue target={ops.totalHpp} prefix="Rp " /></span>
                            <span className="kpi-change negative">
                                <span className="material-icons-round">shopping_cart</span>{ops.orderCount} pesanan dihitung
                            </span>
                        </div>
                    </div>

                    <div className="kpi-card" style={{ '--accent': '#3b82f6' }}>
                        <div className="kpi-icon" style={{ background: 'rgba(59,130,246,0.1)' }}>
                            <span className="material-icons-round" style={{ color: '#3b82f6' }}>percent</span>
                        </div>
                        <div className="kpi-content">
                            <span className="kpi-label">Margin Realisasi</span>
                            <span className="kpi-value">{ops.avgMarginRealisasi ?? ops.avgMargin}%</span>
                            <span className="kpi-change positive" style={{ fontSize: '0.73rem', marginTop: '0.2rem' }}>
                                Target: {ops.avgMargin}% ({ops.avgMarginRealisasi < ops.avgMargin ? `gap ${(ops.avgMargin - ops.avgMarginRealisasi).toFixed(1)}%` : 'Tercapai'})
                            </span>
                        </div>
                    </div>

                    <div className="kpi-card" style={{ '--accent': '#10b981' }}>
                        <div className="kpi-icon" style={{ background: 'rgba(16,185,129,0.1)' }}>
                            <span className="material-icons-round" style={{ color: '#10b981' }}>check_circle</span>
                        </div>
                        <div className="kpi-content">
                            <span className="kpi-label">Status Pelunasan</span>
                            <span className="kpi-value">{ops.lunasCount}/{ops.orderCount}</span>
                            <span className="kpi-change positive">
                                <span className="material-icons-round">payments</span>
                                {ops.orderCount > 0 ? Math.round((ops.lunasCount / ops.orderCount) * 100) : 0}% lunas
                            </span>
                        </div>
                    </div>
                </div>
            )}

            {/* Charts Row */}
            <div className="charts-row">
                <div className="chart-card">
                    <div className="chart-header"><h3>📈 Tren Pemasukan vs Pengeluaran</h3></div>
                    {data.monthlyRevenue.length === 0 ? (
                        <div className="chart-body" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)', fontSize: '0.9rem' }}>Belum ada data transaksi</div>
                    ) : (
                        <>
                            <div className="chart-body"><canvas ref={revenueChartRef}></canvas></div>
                            <div className="chart-legend">
                                <div className="legend-item"><span className="legend-dot" style={{ background: '#34d399' }} /><span>Pemasukan</span></div>
                                <div className="legend-item"><span className="legend-dot" style={{ background: '#f87171' }} /><span>Pengeluaran</span></div>
                            </div>
                        </>
                    )}
                </div>
                <div className="chart-card">
                    <div className="chart-header"><h3>📊 Arus Kas Bulanan</h3></div>
                    {finData.monthlyCashflow.length === 0 ? (
                        <div className="chart-body" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)', fontSize: '0.9rem' }}>Belum ada data transaksi</div>
                    ) : (
                        <div className="chart-body"><canvas ref={cashflowChartRef}></canvas></div>
                    )}
                </div>
            </div>


            {/* Recent Orders & Transactions */}
            <div className="content-row">
                <div className="content-card">
                    <div className="card-header">
                        <h3>🕐 Pesanan Terbaru</h3>
                        <button className="view-all" onClick={() => onViewOrders && onViewOrders()}>Lihat Semua →</button>
                    </div>
                    <div className="table-responsive">
                        <table className="data-table">
                            <thead><tr><th>ID</th><th>Pelanggan</th><th>Produk</th><th>Total</th><th>Status</th><th>Deadline</th></tr></thead>
                            <tbody>
                                {data.recentOrders.length === 0 ? (
                                    <tr><td colSpan={6} style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>Tidak ada data untuk periode ini</td></tr>
                                ) : data.recentOrders.map(o => (
                                    <tr key={o.id} onClick={() => onOrderClick && onOrderClick(o)} style={{ cursor: 'pointer' }}>
                                        <td><strong>{o.id}</strong></td>
                                        <td>{o.customer}</td>
                                        <td>{o.product}</td>
                                        <td>{formatCurrency(o.price)}</td>
                                        <td><span className={`status-badge ${o.status}`}>{getStatusLabel(o.status)}</span></td>
                                        <td>{formatDate(o.deadline)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>

                <div className="content-card">
                    <div className="card-header"><h3>💰 Transaksi Terakhir</h3></div>
                    <div className="alerts-container">
                        {finData.transactions.length === 0 ? (
                            <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>Tidak ada transaksi untuk periode ini</div>
                        ) : finData.transactions.slice(0, 6).map((t, i) => (
                            <div className={`alert-item ${t.amount_in > 0 ? 'success' : 'danger'}`} key={i}>
                                <span className="material-icons-round">{t.amount_in > 0 ? 'arrow_downward' : 'arrow_upward'}</span>
                                <div style={{ flex: 1 }}>
                                    <div className="alert-title">{t.description}</div>
                                    <div className="alert-desc">{t.date} · {t.category}</div>
                                </div>
                                <div style={{ textAlign: 'right', fontWeight: 700, fontSize: '0.85rem' }}>
                                    {t.amount_in > 0 ? (
                                        <span style={{ color: 'var(--accent-green)' }}>+{formatCurrency(t.amount_in)}</span>
                                    ) : (
                                        <span style={{ color: 'var(--accent-red)' }}>-{formatCurrency(t.amount_out)}</span>
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        </div>
    );
}
