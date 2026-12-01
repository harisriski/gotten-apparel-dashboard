'use client';

import React, { useEffect, useState, useMemo } from 'react';

const EXPENSE_CATEGORIES = [
    'Biaya Transfer & Adm Bank',
    'Biaya Lain-lain',
    'Biaya Iklan',
    'Biaya Listrik, Wifi, dan Kuota',
    'Biaya Social Media',
    'Biaya R&D',
    'Biaya Gaji',
    'Makan Siang',
    'Zakat, Shodaqah dan Sponsorship',
];

const CATEGORY_COLORS = {
    'Biaya Transfer & Adm Bank': '#3b82f6',
    'Biaya Lain-lain': '#64748b',
    'Biaya Iklan': '#f59e0b',
    'Biaya Listrik, Wifi, dan Kuota': '#06b6d4',
    'Biaya Social Media': '#ec4899',
    'Biaya R&D': '#8b5cf6',
    'Biaya Gaji': '#10b981',
    'Makan Siang': '#f97316',
    'Zakat, Shodaqah dan Sponsorship': '#14b8a6',
};

const monthOptions = [
    { value: '', label: 'Semua Bulan' },
    { value: '01', label: 'Januari' }, { value: '02', label: 'Februari' }, { value: '03', label: 'Maret' },
    { value: '04', label: 'April' }, { value: '05', label: 'Mei' }, { value: '06', label: 'Juni' },
    { value: '07', label: 'Juli' }, { value: '08', label: 'Agustus' }, { value: '09', label: 'September' },
    { value: '10', label: 'Oktober' }, { value: '11', label: 'November' }, { value: '12', label: 'Desember' },
];

const ITEMS_PER_PAGE = 15;

function formatCurrency(num) {
    const n = Number(num) || 0;
    const sign = n < 0 ? '-' : '';
    return `${sign}Rp ${Math.abs(n).toLocaleString('id-ID')}`;
}

function formatDate(dateStr) {
    if (!dateStr) return '-';
    const parts = dateStr.split('-');
    if (parts.length !== 3) return dateStr;
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agt', 'Sep', 'Okt', 'Nov', 'Des'];
    const mIdx = parseInt(parts[1], 10) - 1;
    return `${parseInt(parts[2], 10)} ${months[mIdx] || parts[1]} ${parts[0]}`;
}

function getTodayStr() {
    return new Date().toISOString().split('T')[0];
}

export default function ExpensesPage({ isSuperadmin = false }) {
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [toast, setToast] = useState(null);

    // Filters
    const [filterYear, setFilterYear] = useState('');
    const [filterMonth, setFilterMonth] = useState('');
    const [filterCategory, setFilterCategory] = useState('');
    const [filterSource, setFilterSource] = useState('');
    const [searchQuery, setSearchQuery] = useState('');
    const [currentPage, setCurrentPage] = useState(1);

    // Modals
    const [expenseModal, setExpenseModal] = useState(null); // null | { mode: 'add' | 'edit', form: {...} }
    const [settingsModal, setSettingsModal] = useState(null); // null | { starting_bank, starting_cash, starting_date }
    const [allocateModal, setAllocateModal] = useState(null); // null | { bank_amount, cash_amount, date, note }
    const [transferModal, setTransferModal] = useState(null); // null | { direction, amount, date, note }
    const [deleteTarget, setDeleteTarget] = useState(null); // null | expense row
    const [deleteTransferTarget, setDeleteTransferTarget] = useState(null); // null | transfer row
    const [showTransfersHistory, setShowTransfersHistory] = useState(false);

    function showToast(message, type = 'success') {
        setToast({ message, type });
        setTimeout(() => setToast(null), 3200);
    }

    function fetchData() {
        setLoading(true);
        const params = new URLSearchParams();
        if (filterYear) params.set('year', filterYear);
        if (filterMonth) params.set('month', filterMonth);
        if (filterCategory) params.set('category', filterCategory);
        if (filterSource) params.set('source', filterSource);
        if (searchQuery.trim()) params.set('search', searchQuery.trim());

        fetch(`/api/expenses?${params.toString()}`)
            .then(r => r.json())
            .then(d => {
                if (!d.error) setData(d);
                setLoading(false);
            })
            .catch(err => {
                console.error('Failed to fetch expenses:', err);
                setLoading(false);
            });
    }

    useEffect(() => {
        fetchData();
        setCurrentPage(1);
    }, [filterYear, filterMonth, filterCategory, filterSource]);

    const filteredExpenses = useMemo(() => {
        const list = data?.expenses || [];
        if (!searchQuery.trim()) return list;
        const q = searchQuery.trim().toLowerCase();
        return list.filter(e =>
            (e.description || '').toLowerCase().includes(q) ||
            (e.category || '').toLowerCase().includes(q)
        );
    }, [data?.expenses, searchQuery]);

    const totalPages = Math.max(1, Math.ceil(filteredExpenses.length / ITEMS_PER_PAGE));
    const pagedExpenses = useMemo(() => {
        const start = (currentPage - 1) * ITEMS_PER_PAGE;
        return filteredExpenses.slice(start, start + ITEMS_PER_PAGE);
    }, [filteredExpenses, currentPage]);

    const activePeriodLabel = useMemo(() => {
        const parts = [];
        if (filterMonth) {
            const m = monthOptions.find(x => x.value === filterMonth);
            if (m?.value) parts.push(m.label);
        }
        if (filterYear) parts.push(filterYear);
        return parts.length > 0 ? parts.join(' ') : 'Semua Periode';
    }, [filterYear, filterMonth]);

    const hasActiveFilter = Boolean(filterYear || filterMonth || filterCategory || filterSource || searchQuery.trim());

    function handleResetFilters() {
        setFilterYear('');
        setFilterMonth('');
        setFilterCategory('');
        setFilterSource('');
        setSearchQuery('');
        setCurrentPage(1);
    }

    // ── Open Modals ────────────────────────────────────────────────────────────
    function openAddExpense() {
        setExpenseModal({
            mode: 'add',
            form: {
                date: getTodayStr(),
                category: EXPENSE_CATEGORIES[0],
                source: 'cash',
                amount: '',
                description: '',
            },
        });
    }

    function openEditExpense(item) {
        setExpenseModal({
            mode: 'edit',
            form: {
                id: item.id,
                date: item.date,
                category: item.category,
                source: item.source || 'cash',
                amount: String(item.amount || ''),
                description: item.description || '',
            },
        });
    }

    function openSettings() {
        const s = data?.settings || {};
        setSettingsModal({
            starting_bank: String(s.starting_bank ?? 0),
            starting_cash: String(s.starting_cash ?? 0),
            starting_date: s.starting_date || getTodayStr(),
        });
    }

    function openAllocate() {
        const unalloc = data?.balance?.unallocatedProfit || 0;
        setAllocateModal({
            unallocated: unalloc,
            bank_amount: unalloc !== 0 ? String(unalloc) : '0',
            cash_amount: '0',
            date: getTodayStr(),
            note: '',
        });
    }

    function openTransfer() {
        setTransferModal({
            direction: 'bank_to_cash',
            amount: '',
            date: getTodayStr(),
            note: '',
        });
    }

    // ── Submit Handlers ────────────────────────────────────────────────────────
    async function handleSaveExpense(e) {
        e.preventDefault();
        if (!expenseModal) return;
        const { mode, form } = expenseModal;
        const amountNum = parseInt(String(form.amount).replace(/\D/g, ''), 10);
        if (!form.date || !form.category || isNaN(amountNum) || amountNum <= 0) {
            showToast('Lengkapi tanggal, kategori, dan nominal biaya (> 0).', 'error');
            return;
        }
        setSaving(true);
        try {
            const res = await fetch('/api/expenses', {
                method: mode === 'edit' ? 'PUT' : 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ ...form, amount: amountNum }),
            });
            const json = await res.json();
            if (!res.ok) {
                showToast(json.error || 'Gagal menyimpan biaya.', 'error');
            } else {
                setExpenseModal(null);
                showToast(mode === 'edit' ? 'Biaya berhasil diperbarui.' : 'Biaya berhasil ditambahkan.');
                fetchData();
            }
        } catch {
            showToast('Terjadi kesalahan jaringan.', 'error');
        }
        setSaving(false);
    }

    async function handleConfirmDelete() {
        if (!deleteTarget) return;
        setSaving(true);
        try {
            const res = await fetch(`/api/expenses?id=${deleteTarget.id}`, { method: 'DELETE' });
            const json = await res.json();
            if (!res.ok) {
                showToast(json.error || 'Gagal menghapus biaya.', 'error');
            } else {
                setDeleteTarget(null);
                showToast('Biaya berhasil dihapus.');
                fetchData();
            }
        } catch {
            showToast('Terjadi kesalahan jaringan.', 'error');
        }
        setSaving(false);
    }

    async function handleSaveSettings(e) {
        e.preventDefault();
        if (!settingsModal) return;
        const bankNum = parseInt(String(settingsModal.starting_bank).replace(/\D/g, ''), 10) || 0;
        const cashNum = parseInt(String(settingsModal.starting_cash).replace(/\D/g, ''), 10) || 0;
        setSaving(true);
        try {
            const res = await fetch('/api/expenses/settings', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    starting_bank: bankNum,
                    starting_cash: cashNum,
                    starting_date: settingsModal.starting_date,
                }),
            });
            const json = await res.json();
            if (!res.ok) {
                showToast(json.error || 'Gagal menyimpan saldo awal.', 'error');
            } else {
                setSettingsModal(null);
                showToast('Saldo awal Bank & Cash berhasil diperbarui.');
                fetchData();
            }
        } catch {
            showToast('Terjadi kesalahan jaringan.', 'error');
        }
        setSaving(false);
    }

    async function handleSaveAllocate(e) {
        e.preventDefault();
        if (!allocateModal) return;
        const bankNum = parseInt(allocateModal.bank_amount, 10) || 0;
        const cashNum = parseInt(allocateModal.cash_amount, 10) || 0;
        const totalNum = bankNum + cashNum;
        const limit = allocateModal.unallocated || 0;
        if (bankNum === 0 && cashNum === 0) {
            showToast('Masukkan nominal alokasi untuk Bank atau Cash.', 'error');
            return;
        }
        if (limit > 0 && (bankNum < 0 || cashNum < 0)) {
            showToast('Nominal Bank dan Cash tidak boleh negatif.', 'error');
            return;
        }
        if (limit > 0 && totalNum > limit) {
            showToast(`Total alokasi melebihi batas (${formatCurrency(limit)}).`, 'error');
            return;
        }
        if (limit < 0 && (bankNum > 0 || cashNum > 0 || totalNum < limit)) {
            showToast('Nominal alokasi pengurangan tidak valid atau melebihi batas.', 'error');
            return;
        }
        setSaving(true);
        try {
            const res = await fetch('/api/expenses/transfers', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    type: 'allocation',
                    bank_amount: bankNum,
                    cash_amount: cashNum,
                    date: allocateModal.date,
                    note: allocateModal.note,
                }),
            });
            const json = await res.json();
            if (!res.ok) {
                showToast(json.error || 'Gagal mengalokasikan laba.', 'error');
            } else {
                setAllocateModal(null);
                showToast('Laba berhasil dialokasikan ke Bank/Cash.');
                fetchData();
            }
        } catch {
            showToast('Terjadi kesalahan jaringan.', 'error');
        }
        setSaving(false);
    }

    async function handleSaveTransfer(e) {
        e.preventDefault();
        if (!transferModal) return;
        const amountNum = parseInt(String(transferModal.amount).replace(/\D/g, ''), 10);
        if (isNaN(amountNum) || amountNum <= 0) {
            showToast('Nominal pindah dana harus lebih dari 0.', 'error');
            return;
        }
        setSaving(true);
        try {
            const res = await fetch('/api/expenses/transfers', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    type: 'transfer',
                    direction: transferModal.direction,
                    amount: amountNum,
                    date: transferModal.date,
                    note: transferModal.note,
                }),
            });
            const json = await res.json();
            if (!res.ok) {
                showToast(json.error || 'Gagal memindahkan dana.', 'error');
            } else {
                setTransferModal(null);
                showToast('Pindah dana berhasil dicatat.');
                fetchData();
            }
        } catch {
            showToast('Terjadi kesalahan jaringan.', 'error');
        }
        setSaving(false);
    }

    async function handleConfirmDeleteTransfer() {
        if (!deleteTransferTarget) return;
        setSaving(true);
        try {
            const res = await fetch(`/api/expenses/transfers?id=${deleteTransferTarget.id}`, { method: 'DELETE' });
            const json = await res.json();
            if (!res.ok) {
                showToast(json.error || 'Gagal membatalkan riwayat.', 'error');
            } else {
                setDeleteTransferTarget(null);
                showToast('Riwayat alokasi/pindah dana dibatalkan.');
                fetchData();
            }
        } catch {
            showToast('Terjadi kesalahan jaringan.', 'error');
        }
        setSaving(false);
    }

    // ── Styles helpers ─────────────────────────────────────────────────────────
    const cardStyle = {
        background: 'var(--bg-card)',
        border: '1px solid var(--border-color)',
        borderRadius: '14px',
        padding: '1.25rem',
        boxShadow: 'var(--shadow-sm)',
    };

    const inputStyle = {
        width: '100%',
        padding: '0.6rem 0.85rem',
        borderRadius: '8px',
        border: '1px solid var(--border-hover)',
        background: 'var(--bg-primary)',
        color: 'var(--text-primary)',
        fontSize: '0.9rem',
        outline: 'none',
    };

    const labelStyle = {
        display: 'block',
        fontSize: '0.8rem',
        fontWeight: 600,
        color: 'var(--text-secondary)',
        marginBottom: '0.35rem',
    };

    const modalOverlayStyle = {
        position: 'fixed',
        inset: 0,
        background: 'rgba(0, 0, 0, 0.65)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1000,
        padding: '1rem',
    };

    const modalBoxStyle = {
        background: 'var(--bg-secondary)',
        border: '1px solid var(--border-hover)',
        borderRadius: '16px',
        width: '100%',
        maxWidth: '480px',
        boxShadow: 'var(--shadow-lg)',
        overflow: 'hidden',
    };

    const bal = data?.balance || {
        bankBalance: 0,
        cashBalance: 0,
        unallocatedProfit: 0,
        totalNetProfitBalance: 0,
        grossProfitSinceStart: 0,
        expenseBankSinceStart: 0,
        expenseCashSinceStart: 0,
        totalExpenseSinceStart: 0,
    };
    const period = data?.period || {
        totalIn: 0,
        totalHpp: 0,
        grossProfit: 0,
        totalExpenses: 0,
        bankExpenses: 0,
        cashExpenses: 0,
        expenseCount: 0,
        netProfit: 0,
    };
    const settings = data?.settings || { starting_bank: 0, starting_cash: 0, starting_date: '' };
    const availableYears = data?.availableYears || [String(new Date().getFullYear())];
    const categoryBreakdown = data?.categoryBreakdown || [];
    const transfers = data?.transfers || [];

    return (
        <div className="page-content" style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            {/* Toast Notification */}
            {toast && (
                <div style={{
                    position: 'fixed',
                    bottom: '1.5rem',
                    right: '1.5rem',
                    zIndex: 1200,
                    padding: '0.75rem 1.15rem',
                    borderRadius: '10px',
                    background: toast.type === 'error' ? '#dc2626' : '#059669',
                    color: '#fff',
                    fontWeight: 600,
                    fontSize: '0.88rem',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                    boxShadow: '0 8px 24px rgba(0,0,0,0.35)',
                }}>
                    <span className="material-icons-round" style={{ fontSize: '1.15rem' }}>
                        {toast.type === 'error' ? 'error_outline' : 'check_circle'}
                    </span>
                    {toast.message}
                </div>
            )}

            {/* ── TOP BAR: TITLE & PRIMARY CTA (SERAGAM DENGAN ARUS KAS & PESANAN) ── */}
            <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '1rem',
            }}>
                <div>
                    <h2 style={{ fontSize: '1.35rem', fontWeight: 700, margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--text-primary)' }}>
                        <span className="material-icons-round" style={{ color: '#10b981', fontSize: '1.6rem' }}>
                            payments
                        </span>
                        Biaya Operasional
                    </h2>
                    <p style={{ margin: '0.25rem 0 0', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                        Kelola biaya operasional, alokasi Laba Bersih Bank & Cash, serta pindah dana.
                    </p>
                </div>

                {isSuperadmin && (
                    <button className="btn-add" onClick={openAddExpense} style={{ padding: '0.55rem 1.15rem' }}>
                        <span className="material-icons-round" style={{ fontSize: '1.15rem' }}>add</span>
                        Tambah Biaya
                    </button>
                )}
            </div>

            {/* ── FILTER BAR (WORK ORDER / ARUS KAS / PESANAN STYLE) ── */}
            <div style={{
                background: 'var(--bg-card)',
                border: '1px solid var(--border-color)',
                borderRadius: '12px',
                padding: '0.85rem 1.15rem',
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: '0.75rem',
                boxShadow: '0 2px 6px rgba(0,0,0,0.03)',
            }}>
                {/* Search Input */}
                <div style={{ position: 'relative', flex: '1 1 220px', minWidth: '200px' }}>
                    <input
                        type="text"
                        className="form-input"
                        style={{
                            paddingLeft: '2.25rem',
                            height: '38px',
                            fontSize: '0.875rem',
                            width: '100%',
                            borderRadius: '8px',
                            background: 'var(--bg-secondary)',
                            color: 'var(--text-primary)',
                            border: '1px solid var(--border-color)',
                        }}
                        placeholder="Cari keterangan atau kategori biaya..."
                        value={searchQuery}
                        onChange={(e) => { setSearchQuery(e.target.value); setCurrentPage(1); }}
                    />
                    <span
                        className="material-icons-round"
                        style={{
                            position: 'absolute',
                            left: '0.75rem',
                            top: '50%',
                            transform: 'translateY(-50%)',
                            fontSize: '1.15rem',
                            color: 'var(--text-secondary)',
                        }}
                    >
                        search
                    </span>
                </div>

                {/* Filter Tahun */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                    <span className="material-icons-round" style={{ fontSize: '1.15rem', color: 'var(--text-secondary)' }}>
                        calendar_today
                    </span>
                    <select
                        className="form-select"
                        value={filterYear}
                        onChange={(e) => setFilterYear(e.target.value)}
                        style={{
                            height: '38px',
                            fontSize: '0.85rem',
                            padding: '0.35rem 0.75rem',
                            borderRadius: '8px',
                            border: '1px solid var(--border-color)',
                            background: 'var(--bg-secondary)',
                            color: 'var(--text-primary)',
                            minWidth: '130px',
                            fontWeight: filterYear ? 700 : 500,
                        }}
                    >
                        <option value="">Semua Tahun</option>
                        {availableYears.map(y => (
                            <option key={y} value={y}>Tahun {y}</option>
                        ))}
                    </select>
                </div>

                {/* Filter Bulan */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                    <span className="material-icons-round" style={{ fontSize: '1.15rem', color: 'var(--text-secondary)' }}>
                        date_range
                    </span>
                    <select
                        className="form-select"
                        value={filterMonth}
                        onChange={(e) => setFilterMonth(e.target.value)}
                        style={{
                            height: '38px',
                            fontSize: '0.85rem',
                            padding: '0.35rem 0.75rem',
                            borderRadius: '8px',
                            border: '1px solid var(--border-color)',
                            background: 'var(--bg-secondary)',
                            color: 'var(--text-primary)',
                            minWidth: '140px',
                            fontWeight: filterMonth ? 700 : 500,
                        }}
                    >
                        {monthOptions.map(m => (
                            <option key={m.value} value={m.value}>{m.label}</option>
                        ))}
                    </select>
                </div>

                {/* Filter Kategori */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                    <span className="material-icons-round" style={{ fontSize: '1.15rem', color: 'var(--text-secondary)' }}>
                        category
                    </span>
                    <select
                        className="form-select"
                        value={filterCategory}
                        onChange={(e) => setFilterCategory(e.target.value)}
                        style={{
                            height: '38px',
                            fontSize: '0.85rem',
                            padding: '0.35rem 0.75rem',
                            borderRadius: '8px',
                            border: '1px solid var(--border-color)',
                            background: 'var(--bg-secondary)',
                            color: 'var(--text-primary)',
                            minWidth: '165px',
                            fontWeight: filterCategory ? 700 : 500,
                        }}
                    >
                        <option value="">Semua Kategori</option>
                        {EXPENSE_CATEGORIES.map(c => (
                            <option key={c} value={c}>{c}</option>
                        ))}
                    </select>
                </div>

                {/* Filter Sumber Dana */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                    <span className="material-icons-round" style={{ fontSize: '1.15rem', color: 'var(--text-secondary)' }}>
                        account_balance_wallet
                    </span>
                    <select
                        className="form-select"
                        value={filterSource}
                        onChange={(e) => setFilterSource(e.target.value)}
                        style={{
                            height: '38px',
                            fontSize: '0.85rem',
                            padding: '0.35rem 0.75rem',
                            borderRadius: '8px',
                            border: '1px solid var(--border-color)',
                            background: 'var(--bg-secondary)',
                            color: 'var(--text-primary)',
                            minWidth: '135px',
                            fontWeight: filterSource ? 700 : 500,
                        }}
                    >
                        <option value="">Semua Sumber</option>
                        <option value="bank">Kas Bank</option>
                        <option value="cash">Cash</option>
                    </select>
                </div>

                {/* Tombol Reset */}
                {hasActiveFilter && (
                    <button
                        type="button"
                        onClick={handleResetFilters}
                        style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.3rem',
                            height: '38px',
                            padding: '0 0.85rem',
                            borderRadius: '8px',
                            border: '1px solid rgba(239, 68, 68, 0.35)',
                            background: 'rgba(239, 68, 68, 0.08)',
                            color: '#ef4444',
                            cursor: 'pointer',
                            fontSize: '0.82rem',
                            fontWeight: 600,
                        }}
                    >
                        <span className="material-icons-round" style={{ fontSize: '1rem' }}>restart_alt</span>
                        Reset
                    </button>
                )}
            </div>

            {/* ── HERO CARD: LABA BERSIH (BANK & CASH) ── */}
            <div style={{
                ...cardStyle,
                background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.12) 0%, rgba(59, 130, 246, 0.08) 100%)',
                border: '1px solid rgba(52, 211, 153, 0.25)',
                padding: '1.5rem',
            }}>
                <div style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'flex-start',
                    justifyContent: 'space-between',
                    gap: '1rem',
                    marginBottom: '1.25rem',
                }}>
                    <div>
                        <div style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.4rem',
                            fontSize: '0.8rem',
                            fontWeight: 700,
                            textTransform: 'uppercase',
                            letterSpacing: '0.05em',
                            color: '#10b981',
                            marginBottom: '0.35rem',
                        }}>
                            <span className="material-icons-round" style={{ fontSize: '1.05rem' }}>savings</span>
                            Laba Bersih (Akumulasi Saldo)
                        </div>
                        <div style={{
                            fontSize: '2rem',
                            fontWeight: 800,
                            color: bal.totalNetProfitBalance < 0 ? '#f87171' : 'var(--text-primary)',
                            lineHeight: 1.15,
                        }}>
                            {formatCurrency(bal.totalNetProfitBalance)}
                        </div>
                        <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '0.35rem' }}>
                            Dihitung mulai <strong>{formatDate(settings.starting_date)}</strong> • Saldo Awal {formatCurrency((settings.starting_bank || 0) + (settings.starting_cash || 0))} + Laba Kotor Arus Kas {formatCurrency(bal.grossProfitSinceStart)} − Biaya {formatCurrency(bal.totalExpenseSinceStart)}
                        </div>
                    </div>

                    {isSuperadmin && (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                            <button
                                onClick={openTransfer}
                                style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '0.35rem',
                                    padding: '0.48rem 0.85rem',
                                    borderRadius: '8px',
                                    border: '1px solid rgba(59, 130, 246, 0.35)',
                                    background: 'rgba(59, 130, 246, 0.12)',
                                    color: '#3b82f6',
                                    fontWeight: 600,
                                    fontSize: '0.82rem',
                                    cursor: 'pointer',
                                }}
                                title="Pindahkan saldo antara Kas Bank dan Cash"
                            >
                                <span className="material-icons-round" style={{ fontSize: '1rem' }}>swap_horiz</span>
                                Pindah Dana
                            </button>

                            <button
                                onClick={openSettings}
                                style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '0.35rem',
                                    padding: '0.48rem 0.85rem',
                                    borderRadius: '8px',
                                    border: '1px solid var(--border-hover)',
                                    background: 'var(--bg-secondary)',
                                    color: 'var(--text-primary)',
                                    fontWeight: 600,
                                    fontSize: '0.82rem',
                                    cursor: 'pointer',
                                }}
                                title="Atur nominal awal Bank, Cash, dan Tanggal Mulai"
                            >
                                <span className="material-icons-round" style={{ fontSize: '1rem' }}>tune</span>
                                Edit Saldo Awal
                            </button>
                        </div>
                    )}
                </div>

                {/* 2 Bagian Utama: Bank & Cash */}
                <div style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
                    gap: '1rem',
                }}>
                    {/* Kas Bank */}
                    <div style={{
                        background: 'var(--bg-secondary)',
                        border: '1px solid rgba(59, 130, 246, 0.25)',
                        borderRadius: '12px',
                        padding: '1rem 1.15rem',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '0.75rem',
                    }}>
                        <div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: '#3b82f6', fontWeight: 700, fontSize: '0.85rem' }}>
                                <span className="material-icons-round" style={{ fontSize: '1.15rem' }}>account_balance</span>
                                Kas Bank (Rekening)
                            </div>
                            <div style={{
                                fontSize: '1.45rem',
                                fontWeight: 800,
                                color: bal.bankBalance < 0 ? '#f87171' : 'var(--text-primary)',
                                marginTop: '0.3rem',
                            }}>
                                {formatCurrency(bal.bankBalance)}
                            </div>
                            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
                                Awal: {formatCurrency(settings.starting_bank)} • Terpakai: {formatCurrency(bal.expenseBankSinceStart)}
                            </div>
                        </div>
                    </div>

                    {/* Cash */}
                    <div style={{
                        background: 'var(--bg-secondary)',
                        border: '1px solid rgba(16, 185, 129, 0.25)',
                        borderRadius: '12px',
                        padding: '1rem 1.15rem',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '0.75rem',
                    }}>
                        <div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: '#10b981', fontWeight: 700, fontSize: '0.85rem' }}>
                                <span className="material-icons-round" style={{ fontSize: '1.15rem' }}>payments</span>
                                Cash (Tunai)
                            </div>
                            <div style={{
                                fontSize: '1.45rem',
                                fontWeight: 800,
                                color: bal.cashBalance < 0 ? '#f87171' : 'var(--text-primary)',
                                marginTop: '0.3rem',
                            }}>
                                {formatCurrency(bal.cashBalance)}
                            </div>
                            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
                                Awal: {formatCurrency(settings.starting_cash)} • Terpakai: {formatCurrency(bal.expenseCashSinceStart)}
                            </div>
                        </div>
                    </div>
                </div>

                {/* Baris Laba Baru (Belum Dialokasikan ke Bank/Cash) */}
                <div style={{
                    marginTop: '1rem',
                    padding: '0.8rem 1rem',
                    borderRadius: '10px',
                    background: bal.unallocatedProfit !== 0 ? 'rgba(245, 158, 11, 0.12)' : 'var(--bg-secondary)',
                    border: bal.unallocatedProfit !== 0 ? '1px solid rgba(245, 158, 11, 0.35)' : '1px solid var(--border-color)',
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '0.75rem',
                }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                        <span className="material-icons-round" style={{
                            fontSize: '1.25rem',
                            color: bal.unallocatedProfit !== 0 ? '#f59e0b' : '#10b981',
                        }}>
                            {bal.unallocatedProfit !== 0 ? 'pending_actions' : 'verified'}
                        </span>
                        <div>
                            <div style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                                {bal.unallocatedProfit !== 0
                                    ? `Laba Baru dari Arus Kas (Belum Dialokasikan): ${formatCurrency(bal.unallocatedProfit)}`
                                    : 'Seluruh Laba Kotor dari Arus Kas sudah dialokasikan ke Bank / Cash'}
                            </div>
                            <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                                {bal.unallocatedProfit !== 0
                                    ? 'Tentukan pembagian nominal ini ke Kas Bank atau Cash agar saldo masing-masing kantong sesuai.'
                                    : 'Anda tetap bisa menyesuaikan pembagian kapan saja atau menggunakan Pindah Dana.'}
                            </div>
                        </div>
                    </div>

                    {isSuperadmin && bal.unallocatedProfit !== 0 && (
                        <button
                            onClick={openAllocate}
                            style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.35rem',
                                padding: '0.5rem 0.95rem',
                                borderRadius: '8px',
                                border: 'none',
                                background: '#f59e0b',
                                color: '#111827',
                                fontWeight: 700,
                                fontSize: '0.82rem',
                                cursor: 'pointer',
                            }}
                        >
                            <span className="material-icons-round" style={{ fontSize: '1rem' }}>call_split</span>
                            Alokasikan ke Bank / Cash
                        </button>
                    )}
                </div>
            </div>

            {/* ── RINGKASAN PERIODE (SESUAI FILTER BULAN / TAHUN) ── */}
            <div>
                <div style={{
                    fontSize: '0.82rem',
                    fontWeight: 700,
                    color: 'var(--text-secondary)',
                    marginBottom: '0.6rem',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.4rem',
                }}>
                    <span className="material-icons-round" style={{ fontSize: '1rem' }}>calendar_month</span>
                    Ringkasan Periode: {activePeriodLabel}
                </div>

                <div style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
                    gap: '0.9rem',
                }}>
                    <div style={cardStyle}>
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Laba Kotor (Arus Kas)</div>
                        <div style={{ fontSize: '1.3rem', fontWeight: 800, color: '#3b82f6', marginTop: '0.25rem' }}>
                            {formatCurrency(period.grossProfit)}
                        </div>
                        <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                            Masuk {formatCurrency(period.totalIn)} − HPP {formatCurrency(period.totalHpp)}
                        </div>
                    </div>

                    <div style={cardStyle}>
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Total Biaya ({period.expenseCount} item)</div>
                        <div style={{ fontSize: '1.3rem', fontWeight: 800, color: '#f87171', marginTop: '0.25rem' }}>
                            {formatCurrency(period.totalExpenses)}
                        </div>
                        <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                            Bank {formatCurrency(period.bankExpenses)} • Cash {formatCurrency(period.cashExpenses)}
                        </div>
                    </div>

                    <div style={cardStyle}>
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Laba Bersih Periode</div>
                        <div style={{
                            fontSize: '1.3rem',
                            fontWeight: 800,
                            color: period.netProfit >= 0 ? '#10b981' : '#f87171',
                            marginTop: '0.25rem',
                        }}>
                            {formatCurrency(period.netProfit)}
                        </div>
                        <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                            Laba Kotor − Total Biaya periode ini
                        </div>
                    </div>
                </div>
            </div>

            {/* ── BREAKDOWN PER KATEGORI ── */}
            {categoryBreakdown.length > 0 && (
                <div style={cardStyle}>
                    <div style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        marginBottom: '0.85rem',
                    }}>
                        <h3 style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>
                            Rincian Biaya per Kategori ({activePeriodLabel})
                        </h3>
                        {filterCategory && (
                            <button
                                onClick={() => setFilterCategory('')}
                                style={{
                                    background: 'transparent',
                                    border: 'none',
                                    color: 'var(--accent-blue)',
                                    fontSize: '0.8rem',
                                    fontWeight: 600,
                                    cursor: 'pointer',
                                }}
                            >
                                Tampilkan Semua Kategori
                            </button>
                        )}
                    </div>

                    <div style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
                        gap: '0.7rem',
                    }}>
                        {categoryBreakdown.map(cat => {
                            const pct = period.totalExpenses > 0 ? Math.round((cat.total / period.totalExpenses) * 100) : 0;
                            const color = CATEGORY_COLORS[cat.category] || '#8b5cf6';
                            const isSelected = filterCategory === cat.category;
                            return (
                                <div
                                    key={cat.category}
                                    onClick={() => setFilterCategory(isSelected ? '' : cat.category)}
                                    style={{
                                        padding: '0.7rem 0.85rem',
                                        borderRadius: '10px',
                                        background: isSelected ? 'rgba(59, 130, 246, 0.12)' : 'var(--bg-primary)',
                                        border: isSelected ? '1px solid #3b82f6' : '1px solid var(--border-color)',
                                        cursor: 'pointer',
                                        transition: 'all 0.15s ease',
                                    }}
                                    title="Klik untuk memfilter tabel berdasarkan kategori ini"
                                >
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                                        <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                            {cat.category}
                                        </span>
                                        <span style={{ fontSize: '0.75rem', fontWeight: 700, color }}>{pct}%</span>
                                    </div>
                                    <div style={{ fontSize: '0.95rem', fontWeight: 800, color: 'var(--text-primary)', marginTop: '0.25rem' }}>
                                        {formatCurrency(cat.total)}
                                    </div>
                                    <div style={{ height: '5px', borderRadius: '99px', background: 'var(--border-color)', marginTop: '0.45rem', overflow: 'hidden' }}>
                                        <div style={{ width: `${pct}%`, height: '100%', background: color, borderRadius: '99px' }} />
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}

            {/* ── TABEL DAFTAR BIAYA ── */}
            <div style={cardStyle}>
                <div style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '0.75rem',
                    marginBottom: '1rem',
                }}>
                    <h3 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>
                        Daftar Biaya ({filteredExpenses.length})
                    </h3>
                    <span style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                        Periode: <strong style={{ color: 'var(--text-primary)' }}>{activePeriodLabel}</strong>
                    </span>
                </div>

                {loading ? (
                    <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
                        Memuat data biaya...
                    </div>
                ) : pagedExpenses.length === 0 ? (
                    <div style={{ padding: '2.5rem 1rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
                        <span className="material-icons-round" style={{ fontSize: '2.5rem', opacity: 0.4 }}>receipt_long</span>
                        <p style={{ marginTop: '0.5rem', fontWeight: 600 }}>Belum ada catatan biaya</p>
                        <p style={{ fontSize: '0.82rem', marginTop: '0.2rem' }}>Klik tombol <strong>Tambah Biaya</strong> untuk mulai mencatat pengeluaran operasional.</p>
                    </div>
                ) : (
                    <>
                        <div style={{ overflowX: 'auto' }}>
                            <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
                                <thead>
                                    <tr>
                                        <th style={{ textAlign: 'left', padding: '0.7rem 0.75rem', fontSize: '0.78rem', color: 'var(--text-secondary)', borderBottom: '1px solid var(--border-color)' }}>Tanggal</th>
                                        <th style={{ textAlign: 'left', padding: '0.7rem 0.75rem', fontSize: '0.78rem', color: 'var(--text-secondary)', borderBottom: '1px solid var(--border-color)' }}>Kategori</th>
                                        <th style={{ textAlign: 'left', padding: '0.7rem 0.75rem', fontSize: '0.78rem', color: 'var(--text-secondary)', borderBottom: '1px solid var(--border-color)' }}>Keterangan</th>
                                        <th style={{ textAlign: 'center', padding: '0.7rem 0.75rem', fontSize: '0.78rem', color: 'var(--text-secondary)', borderBottom: '1px solid var(--border-color)' }}>Sumber</th>
                                        <th style={{ textAlign: 'right', padding: '0.7rem 0.75rem', fontSize: '0.78rem', color: 'var(--text-secondary)', borderBottom: '1px solid var(--border-color)' }}>Nominal</th>
                                        <th style={{ textAlign: 'center', padding: '0.7rem 0.75rem', fontSize: '0.78rem', color: 'var(--text-secondary)', borderBottom: '1px solid var(--border-color)' }}>Aksi</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {pagedExpenses.map(item => {
                                        const isBank = item.source === 'bank';
                                        const catColor = CATEGORY_COLORS[item.category] || '#8b5cf6';
                                        return (
                                            <tr key={item.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                                                <td style={{ padding: '0.75rem', whiteSpace: 'nowrap', fontSize: '0.86rem' }}>
                                                    {formatDate(item.date)}
                                                </td>
                                                <td style={{ padding: '0.75rem' }}>
                                                    <span style={{
                                                        display: 'inline-flex',
                                                        alignItems: 'center',
                                                        gap: '0.35rem',
                                                        padding: '0.22rem 0.6rem',
                                                        borderRadius: '6px',
                                                        fontSize: '0.78rem',
                                                        fontWeight: 600,
                                                        background: `${catColor}1a`,
                                                        color: catColor,
                                                    }}>
                                                        {item.category}
                                                    </span>
                                                </td>
                                                <td style={{ padding: '0.75rem', fontSize: '0.86rem', color: 'var(--text-primary)' }}>
                                                    {item.description || <span style={{ color: 'var(--text-muted)' }}>-</span>}
                                                </td>
                                                <td style={{ padding: '0.75rem', textAlign: 'center' }}>
                                                    <span style={{
                                                        display: 'inline-flex',
                                                        alignItems: 'center',
                                                        gap: '0.25rem',
                                                        padding: '0.22rem 0.6rem',
                                                        borderRadius: '99px',
                                                        fontSize: '0.75rem',
                                                        fontWeight: 700,
                                                        background: isBank ? 'rgba(59, 130, 246, 0.14)' : 'rgba(16, 185, 129, 0.14)',
                                                        color: isBank ? '#3b82f6' : '#10b981',
                                                    }}>
                                                        <span className="material-icons-round" style={{ fontSize: '0.85rem' }}>
                                                            {isBank ? 'account_balance' : 'payments'}
                                                        </span>
                                                        {isBank ? 'Bank' : 'Cash'}
                                                    </span>
                                                </td>
                                                <td style={{ padding: '0.75rem', textAlign: 'right', fontWeight: 700, color: '#f87171', whiteSpace: 'nowrap' }}>
                                                    - {formatCurrency(item.amount)}
                                                </td>
                                                <td style={{ padding: '0.75rem', textAlign: 'center', whiteSpace: 'nowrap' }}>
                                                    {isSuperadmin ? (
                                                        <>
                                                            <button
                                                                onClick={() => openEditExpense(item)}
                                                                style={{
                                                                    background: 'transparent',
                                                                    border: '1px solid var(--border-hover)',
                                                                    borderRadius: '6px',
                                                                    padding: '0.3rem 0.45rem',
                                                                    color: 'var(--text-secondary)',
                                                                    cursor: 'pointer',
                                                                    marginRight: '0.35rem',
                                                                }}
                                                                title="Edit biaya"
                                                            >
                                                                <span className="material-icons-round" style={{ fontSize: '1rem', verticalAlign: 'middle' }}>edit</span>
                                                            </button>
                                                            <button
                                                                onClick={() => setDeleteTarget(item)}
                                                                style={{
                                                                    background: 'rgba(239, 68, 68, 0.1)',
                                                                    border: '1px solid rgba(239, 68, 68, 0.25)',
                                                                    borderRadius: '6px',
                                                                    padding: '0.3rem 0.45rem',
                                                                    color: '#ef4444',
                                                                    cursor: 'pointer',
                                                                }}
                                                                title="Hapus biaya"
                                                            >
                                                                <span className="material-icons-round" style={{ fontSize: '1rem', verticalAlign: 'middle' }}>delete</span>
                                                            </button>
                                                        </>
                                                    ) : (
                                                        <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Read-Only</span>
                                                    )}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>

                        {totalPages > 1 && (
                            <div style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                marginTop: '1rem',
                                fontSize: '0.82rem',
                                color: 'var(--text-secondary)',
                            }}>
                                <span>Halaman {currentPage} dari {totalPages}</span>
                                <div style={{ display: 'flex', gap: '0.4rem' }}>
                                    <button
                                        disabled={currentPage <= 1}
                                        onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                                        style={{ ...inputStyle, width: 'auto', padding: '0.35rem 0.75rem', cursor: currentPage <= 1 ? 'not-allowed' : 'pointer', opacity: currentPage <= 1 ? 0.5 : 1 }}
                                    >
                                        Sebelumnya
                                    </button>
                                    <button
                                        disabled={currentPage >= totalPages}
                                        onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                                        style={{ ...inputStyle, width: 'auto', padding: '0.35rem 0.75rem', cursor: currentPage >= totalPages ? 'not-allowed' : 'pointer', opacity: currentPage >= totalPages ? 0.5 : 1 }}
                                    >
                                        Berikutnya
                                    </button>
                                </div>
                            </div>
                        )}
                    </>
                )}
            </div>

            {/* ── RIWAYAT ALOKASI & PINDAH DANA (COLLAPSIBLE) ── */}
            <div style={cardStyle}>
                <button
                    onClick={() => setShowTransfersHistory(v => !v)}
                    style={{
                        width: '100%',
                        background: 'transparent',
                        border: 'none',
                        color: 'var(--text-primary)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        cursor: 'pointer',
                        padding: 0,
                    }}
                >
                    <span style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontWeight: 700, fontSize: '0.92rem' }}>
                        <span className="material-icons-round" style={{ fontSize: '1.15rem', color: '#3b82f6' }}>history</span>
                        Riwayat Alokasi Laba & Pindah Dana ({transfers.length})
                    </span>
                    <span className="material-icons-round">
                        {showTransfersHistory ? 'expand_less' : 'expand_more'}
                    </span>
                </button>

                {showTransfersHistory && (
                    <div style={{ marginTop: '0.9rem' }}>
                        {transfers.length === 0 ? (
                            <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', margin: 0 }}>
                                Belum ada riwayat alokasi laba atau pindah dana.
                            </p>
                        ) : (
                            <div style={{ overflowX: 'auto' }}>
                                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                                    <thead>
                                        <tr>
                                            <th style={{ textAlign: 'left', padding: '0.55rem', fontSize: '0.76rem', color: 'var(--text-secondary)', borderBottom: '1px solid var(--border-color)' }}>Tanggal</th>
                                            <th style={{ textAlign: 'left', padding: '0.55rem', fontSize: '0.76rem', color: 'var(--text-secondary)', borderBottom: '1px solid var(--border-color)' }}>Jenis</th>
                                            <th style={{ textAlign: 'left', padding: '0.55rem', fontSize: '0.76rem', color: 'var(--text-secondary)', borderBottom: '1px solid var(--border-color)' }}>Catatan</th>
                                            <th style={{ textAlign: 'right', padding: '0.55rem', fontSize: '0.76rem', color: 'var(--text-secondary)', borderBottom: '1px solid var(--border-color)' }}>Bank</th>
                                            <th style={{ textAlign: 'right', padding: '0.55rem', fontSize: '0.76rem', color: 'var(--text-secondary)', borderBottom: '1px solid var(--border-color)' }}>Cash</th>
                                            <th style={{ textAlign: 'center', padding: '0.55rem', fontSize: '0.76rem', color: 'var(--text-secondary)', borderBottom: '1px solid var(--border-color)' }}>Batal</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {transfers.map(tr => (
                                            <tr key={tr.id} style={{ borderBottom: '1px solid var(--border-color)', fontSize: '0.84rem' }}>
                                                <td style={{ padding: '0.6rem 0.55rem', whiteSpace: 'nowrap' }}>{formatDate(tr.date)}</td>
                                                <td style={{ padding: '0.6rem 0.55rem' }}>
                                                    <span style={{
                                                        padding: '0.18rem 0.55rem',
                                                        borderRadius: '6px',
                                                        fontSize: '0.74rem',
                                                        fontWeight: 700,
                                                        background: tr.type === 'allocation' ? 'rgba(245, 158, 11, 0.15)' : 'rgba(59, 130, 246, 0.15)',
                                                        color: tr.type === 'allocation' ? '#f59e0b' : '#3b82f6',
                                                    }}>
                                                        {tr.type === 'allocation' ? 'Alokasi Laba' : 'Pindah Dana'}
                                                    </span>
                                                </td>
                                                <td style={{ padding: '0.6rem 0.55rem', color: 'var(--text-secondary)' }}>{tr.note || '-'}</td>
                                                <td style={{ padding: '0.6rem 0.55rem', textAlign: 'right', fontWeight: 700, color: tr.bank_delta >= 0 ? '#10b981' : '#f87171', whiteSpace: 'nowrap' }}>
                                                    {tr.bank_delta > 0 ? `+${formatCurrency(tr.bank_delta)}` : formatCurrency(tr.bank_delta)}
                                                </td>
                                                <td style={{ padding: '0.6rem 0.55rem', textAlign: 'right', fontWeight: 700, color: tr.cash_delta >= 0 ? '#10b981' : '#f87171', whiteSpace: 'nowrap' }}>
                                                    {tr.cash_delta > 0 ? `+${formatCurrency(tr.cash_delta)}` : formatCurrency(tr.cash_delta)}
                                                </td>
                                                <td style={{ padding: '0.6rem 0.55rem', textAlign: 'center' }}>
                                                    {isSuperadmin ? (
                                                        <button
                                                            onClick={() => setDeleteTransferTarget(tr)}
                                                            style={{
                                                                background: 'transparent',
                                                                border: '1px solid rgba(239,68,68,0.3)',
                                                                borderRadius: '6px',
                                                                padding: '0.2rem 0.4rem',
                                                                color: '#ef4444',
                                                                cursor: 'pointer',
                                                            }}
                                                            title="Batalkan / hapus riwayat ini"
                                                        >
                                                            <span className="material-icons-round" style={{ fontSize: '0.95rem', verticalAlign: 'middle' }}>delete</span>
                                                        </button>
                                                    ) : (
                                                        <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>-</span>
                                                    )}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                )}
            </div>

            {/* ══════════════════════════════════════════════════════════════════
                MODAL 1: TAMBAH / EDIT BIAYA
               ══════════════════════════════════════════════════════════════════ */}
            {expenseModal && (
                <div style={modalOverlayStyle} onClick={() => !saving && setExpenseModal(null)}>
                    <div style={modalBoxStyle} onClick={(e) => e.stopPropagation()}>
                        <div style={{ padding: '1.15rem 1.35rem', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700 }}>
                                {expenseModal.mode === 'edit' ? 'Edit Biaya' : 'Tambah Biaya Baru'}
                            </h3>
                            <button onClick={() => setExpenseModal(null)} style={{ background: 'transparent', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer' }}>
                                <span className="material-icons-round">close</span>
                            </button>
                        </div>

                        <form onSubmit={handleSaveExpense} style={{ padding: '1.25rem 1.35rem', display: 'flex', flexDirection: 'column', gap: '0.95rem' }}>
                            <div>
                                <label style={labelStyle}>Tanggal *</label>
                                <input
                                    type="date"
                                    required
                                    value={expenseModal.form.date}
                                    onChange={(e) => setExpenseModal(m => ({ ...m, form: { ...m.form, date: e.target.value } }))}
                                    style={inputStyle}
                                />
                            </div>

                            <div>
                                <label style={labelStyle}>Kategori Biaya *</label>
                                <select
                                    required
                                    value={expenseModal.form.category}
                                    onChange={(e) => setExpenseModal(m => ({ ...m, form: { ...m.form, category: e.target.value } }))}
                                    style={inputStyle}
                                >
                                    {EXPENSE_CATEGORIES.map(c => (
                                        <option key={c} value={c}>{c}</option>
                                    ))}
                                </select>
                            </div>

                            <div>
                                <label style={labelStyle}>Dibayar Dari *</label>
                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.6rem' }}>
                                    {[
                                        { value: 'bank', label: 'Kas Bank', icon: 'account_balance', color: '#3b82f6' },
                                        { value: 'cash', label: 'Cash (Tunai)', icon: 'payments', color: '#10b981' },
                                    ].map(opt => {
                                        const active = expenseModal.form.source === opt.value;
                                        return (
                                            <button
                                                type="button"
                                                key={opt.value}
                                                onClick={() => setExpenseModal(m => ({ ...m, form: { ...m.form, source: opt.value } }))}
                                                style={{
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    justifyContent: 'center',
                                                    gap: '0.4rem',
                                                    padding: '0.6rem',
                                                    borderRadius: '8px',
                                                    border: active ? `2px solid ${opt.color}` : '1px solid var(--border-hover)',
                                                    background: active ? `${opt.color}1a` : 'var(--bg-primary)',
                                                    color: active ? opt.color : 'var(--text-secondary)',
                                                    fontWeight: 700,
                                                    cursor: 'pointer',
                                                }}
                                            >
                                                <span className="material-icons-round" style={{ fontSize: '1.1rem' }}>{opt.icon}</span>
                                                {opt.label}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>

                            <div>
                                <label style={labelStyle}>Nominal (Rp) *</label>
                                <input
                                    type="number"
                                    min="1"
                                    required
                                    placeholder="Contoh: 200000"
                                    value={expenseModal.form.amount}
                                    onChange={(e) => setExpenseModal(m => ({ ...m, form: { ...m.form, amount: e.target.value } }))}
                                    style={inputStyle}
                                />
                                {Number(expenseModal.form.amount) > 0 && (
                                    <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
                                        Preview: <strong>{formatCurrency(expenseModal.form.amount)}</strong>
                                    </div>
                                )}
                            </div>

                            <div>
                                <label style={labelStyle}>Keterangan / Catatan</label>
                                <input
                                    type="text"
                                    placeholder="Contoh: Makan siang tim produksi"
                                    value={expenseModal.form.description}
                                    onChange={(e) => setExpenseModal(m => ({ ...m, form: { ...m.form, description: e.target.value } }))}
                                    style={inputStyle}
                                />
                            </div>

                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.4rem' }}>
                                <button
                                    type="button"
                                    onClick={() => setExpenseModal(null)}
                                    style={{ padding: '0.55rem 1rem', borderRadius: '8px', border: '1px solid var(--border-hover)', background: 'transparent', color: 'var(--text-secondary)', fontWeight: 600, cursor: 'pointer' }}
                                >
                                    Batal
                                </button>
                                <button
                                    type="submit"
                                    disabled={saving}
                                    style={{ padding: '0.55rem 1.2rem', borderRadius: '8px', border: 'none', background: 'var(--gradient-primary)', color: '#fff', fontWeight: 700, cursor: 'pointer' }}
                                >
                                    {saving ? 'Menyimpan...' : 'Simpan Biaya'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* ══════════════════════════════════════════════════════════════════
                MODAL 2: EDIT SALDO AWAL (STARTING POINT)
               ══════════════════════════════════════════════════════════════════ */}
            {settingsModal && (
                <div style={modalOverlayStyle} onClick={() => !saving && setSettingsModal(null)}>
                    <div style={modalBoxStyle} onClick={(e) => e.stopPropagation()}>
                        <div style={{ padding: '1.15rem 1.35rem', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700 }}>Edit Saldo Awal (Starting Point)</h3>
                            <button onClick={() => setSettingsModal(null)} style={{ background: 'transparent', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer' }}>
                                <span className="material-icons-round">close</span>
                            </button>
                        </div>

                        <form onSubmit={handleSaveSettings} style={{ padding: '1.25rem 1.35rem', display: 'flex', flexDirection: 'column', gap: '0.95rem' }}>
                            <div style={{ padding: '0.7rem 0.85rem', borderRadius: '8px', background: 'rgba(59,130,246,0.1)', border: '1px solid rgba(59,130,246,0.25)', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                                Masukkan saldo awal saat launching aplikasi. Hanya Laba Kotor Arus Kas & Biaya <strong>mulai Tanggal Mulai ke depan</strong> yang akan dihitung ke Card Laba Bersih.
                            </div>

                            <div>
                                <label style={labelStyle}>Tanggal Mulai (Starting Date) *</label>
                                <input
                                    type="date"
                                    required
                                    value={settingsModal.starting_date}
                                    onChange={(e) => setSettingsModal(s => ({ ...s, starting_date: e.target.value }))}
                                    style={inputStyle}
                                />
                            </div>

                            <div>
                                <label style={labelStyle}>Saldo Awal Kas Bank (Rp) *</label>
                                <input
                                    type="number"
                                    min="0"
                                    required
                                    value={settingsModal.starting_bank}
                                    onChange={(e) => setSettingsModal(s => ({ ...s, starting_bank: e.target.value }))}
                                    style={inputStyle}
                                />
                                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
                                    {formatCurrency(settingsModal.starting_bank)}
                                </div>
                            </div>

                            <div>
                                <label style={labelStyle}>Saldo Awal Cash (Rp) *</label>
                                <input
                                    type="number"
                                    min="0"
                                    required
                                    value={settingsModal.starting_cash}
                                    onChange={(e) => setSettingsModal(s => ({ ...s, starting_cash: e.target.value }))}
                                    style={inputStyle}
                                />
                                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
                                    {formatCurrency(settingsModal.starting_cash)}
                                </div>
                            </div>

                            <div style={{ padding: '0.65rem 0.85rem', borderRadius: '8px', background: 'var(--bg-primary)', display: 'flex', justifyContent: 'space-between', fontWeight: 700, fontSize: '0.9rem' }}>
                                <span>Total Starting Point:</span>
                                <span style={{ color: '#10b981' }}>
                                    {formatCurrency((parseInt(settingsModal.starting_bank, 10) || 0) + (parseInt(settingsModal.starting_cash, 10) || 0))}
                                </span>
                            </div>

                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.3rem' }}>
                                <button type="button" onClick={() => setSettingsModal(null)} style={{ padding: '0.55rem 1rem', borderRadius: '8px', border: '1px solid var(--border-hover)', background: 'transparent', color: 'var(--text-secondary)', fontWeight: 600, cursor: 'pointer' }}>
                                    Batal
                                </button>
                                <button type="submit" disabled={saving} style={{ padding: '0.55rem 1.2rem', borderRadius: '8px', border: 'none', background: 'var(--gradient-green)', color: '#fff', fontWeight: 700, cursor: 'pointer' }}>
                                    {saving ? 'Menyimpan...' : 'Simpan Saldo Awal'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* ══════════════════════════════════════════════════════════════════
                MODAL 3: ALOKASIKAN LABA BARU KE BANK / CASH
               ══════════════════════════════════════════════════════════════════ */}
            {allocateModal && (
                <div style={modalOverlayStyle} onClick={() => !saving && setAllocateModal(null)}>
                    <div style={modalBoxStyle} onClick={(e) => e.stopPropagation()}>
                        <div style={{ padding: '1.15rem 1.35rem', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700 }}>Alokasikan Laba Baru</h3>
                            <button onClick={() => setAllocateModal(null)} style={{ background: 'transparent', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer' }}>
                                <span className="material-icons-round">close</span>
                            </button>
                        </div>

                        <form onSubmit={handleSaveAllocate} style={{ padding: '1.25rem 1.35rem', display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
                            <div style={{ padding: '0.75rem 0.9rem', borderRadius: '10px', background: 'rgba(245, 158, 11, 0.12)', border: '1px solid rgba(245, 158, 11, 0.3)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                <span style={{ fontSize: '0.82rem', fontWeight: 600 }}>Laba Belum Dialokasikan:</span>
                                <span style={{ fontSize: '1rem', fontWeight: 800, color: '#f59e0b' }}>{formatCurrency(allocateModal.unallocated)}</span>
                            </div>

                            {(() => {
                                const bankVal = parseInt(allocateModal.bank_amount, 10) || 0;
                                const cashVal = parseInt(allocateModal.cash_amount, 10) || 0;
                                const isAllBank = allocateModal.unallocated !== 0 && bankVal === allocateModal.unallocated && cashVal === 0;
                                const isAllCash = allocateModal.unallocated !== 0 && cashVal === allocateModal.unallocated && bankVal === 0;
                                return (
                                    <>
                                        <div style={{ display: 'flex', gap: '0.6rem' }}>
                                            <button
                                                type="button"
                                                onClick={() => setAllocateModal(a => ({ ...a, bank_amount: String(a.unallocated), cash_amount: '0' }))}
                                                style={{
                                                    flex: 1,
                                                    display: 'inline-flex',
                                                    alignItems: 'center',
                                                    justifyContent: 'center',
                                                    gap: '0.4rem',
                                                    padding: '0.58rem 0.75rem',
                                                    borderRadius: '10px',
                                                    border: isAllBank ? '2px solid #2563eb' : '1px solid var(--border-hover)',
                                                    background: isAllBank ? '#3b82f6' : 'var(--bg-primary)',
                                                    color: isAllBank ? '#ffffff' : 'var(--text-secondary)',
                                                    fontSize: '0.82rem',
                                                    fontWeight: 700,
                                                    cursor: 'pointer',
                                                    boxShadow: isAllBank ? '0 4px 12px rgba(59, 130, 246, 0.35)' : 'none',
                                                    transition: 'all 0.18s ease',
                                                }}
                                            >
                                                <span className="material-icons-round" style={{ fontSize: '1.05rem' }}>
                                                    {isAllBank ? 'check_circle' : 'account_balance'}
                                                </span>
                                                Semua ke Bank
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setAllocateModal(a => ({ ...a, bank_amount: '0', cash_amount: String(a.unallocated) }))}
                                                style={{
                                                    flex: 1,
                                                    display: 'inline-flex',
                                                    alignItems: 'center',
                                                    justifyContent: 'center',
                                                    gap: '0.4rem',
                                                    padding: '0.58rem 0.75rem',
                                                    borderRadius: '10px',
                                                    border: isAllCash ? '2px solid #059669' : '1px solid var(--border-hover)',
                                                    background: isAllCash ? '#10b981' : 'var(--bg-primary)',
                                                    color: isAllCash ? '#ffffff' : 'var(--text-secondary)',
                                                    fontSize: '0.82rem',
                                                    fontWeight: 700,
                                                    cursor: 'pointer',
                                                    boxShadow: isAllCash ? '0 4px 12px rgba(16, 185, 129, 0.35)' : 'none',
                                                    transition: 'all 0.18s ease',
                                                }}
                                            >
                                                <span className="material-icons-round" style={{ fontSize: '1.05rem' }}>
                                                    {isAllCash ? 'check_circle' : 'payments'}
                                                </span>
                                                Semua ke Cash
                                            </button>
                                        </div>

                                        <div>
                                            <label style={{ ...labelStyle, color: bankVal !== 0 ? '#3b82f6' : 'var(--text-secondary)' }}>
                                                Masuk ke Kas Bank (Rp)
                                            </label>
                                            <input
                                                type="number"
                                                value={allocateModal.bank_amount}
                                                onChange={(e) => setAllocateModal(a => ({ ...a, bank_amount: e.target.value }))}
                                                style={{
                                                    ...inputStyle,
                                                    border: bankVal !== 0 ? '1.5px solid #3b82f6' : inputStyle.border,
                                                    fontWeight: bankVal !== 0 ? 700 : 400,
                                                }}
                                            />
                                        </div>

                                        <div>
                                            <label style={{ ...labelStyle, color: cashVal !== 0 ? '#10b981' : 'var(--text-secondary)' }}>
                                                Masuk ke Cash (Rp)
                                            </label>
                                            <input
                                                type="number"
                                                value={allocateModal.cash_amount}
                                                onChange={(e) => setAllocateModal(a => ({ ...a, cash_amount: e.target.value }))}
                                                style={{
                                                    ...inputStyle,
                                                    border: cashVal !== 0 ? '1.5px solid #10b981' : inputStyle.border,
                                                    fontWeight: cashVal !== 0 ? 700 : 400,
                                                }}
                                            />
                                        </div>
                                    </>
                                );
                            })()}

                            <div>
                                <label style={labelStyle}>Tanggal Alokasi</label>
                                <input
                                    type="date"
                                    required
                                    value={allocateModal.date}
                                    onChange={(e) => setAllocateModal(a => ({ ...a, date: e.target.value }))}
                                    style={inputStyle}
                                />
                            </div>

                            <div>
                                <label style={labelStyle}>Catatan (Opsional)</label>
                                <input
                                    type="text"
                                    placeholder="Contoh: Alokasi laba order bulan Desember"
                                    value={allocateModal.note}
                                    onChange={(e) => setAllocateModal(a => ({ ...a, note: e.target.value }))}
                                    style={inputStyle}
                                />
                            </div>

                            {(() => {
                                const bankNum = parseInt(allocateModal.bank_amount, 10) || 0;
                                const cashNum = parseInt(allocateModal.cash_amount, 10) || 0;
                                const totalNum = bankNum + cashNum;
                                const limit = allocateModal.unallocated || 0;

                                let validationError = '';
                                if (limit > 0) {
                                    if (bankNum < 0 || cashNum < 0) {
                                        validationError = 'Nominal Bank dan Cash tidak boleh bernilai negatif.';
                                    } else if (totalNum > limit) {
                                        validationError = `Inputan melebihi batas alokasi sebesar ${formatCurrency(totalNum - limit)}. Kurangi nominal Bank atau Cash.`;
                                    }
                                } else if (limit < 0) {
                                    if (bankNum > 0 || cashNum > 0) {
                                        validationError = 'Saat laba negatif, nominal pengurangan tidak boleh bernilai positif.';
                                    } else if (totalNum < limit) {
                                        validationError = `Total pengurangan melebihi batas sebesar ${formatCurrency(Math.abs(totalNum - limit))}.`;
                                    }
                                }

                                const isZero = bankNum === 0 && cashNum === 0;
                                const isExact = !validationError && !isZero && totalNum === limit;
                                const remaining = limit - totalNum;
                                const isDisabled = saving || Boolean(validationError) || isZero;

                                return (
                                    <>
                                        {validationError && (
                                            <div style={{
                                                padding: '0.65rem 0.85rem',
                                                borderRadius: '8px',
                                                background: 'rgba(239, 68, 68, 0.12)',
                                                border: '1px solid rgba(239, 68, 68, 0.4)',
                                                color: '#ef4444',
                                                fontSize: '0.8rem',
                                                fontWeight: 600,
                                                display: 'flex',
                                                alignItems: 'flex-start',
                                                gap: '0.45rem',
                                            }}>
                                                <span className="material-icons-round" style={{ fontSize: '1.1rem', flexShrink: 0, marginTop: '1px' }}>warning</span>
                                                <span>{validationError}</span>
                                            </div>
                                        )}

                                        <div style={{
                                            padding: '0.65rem 0.85rem',
                                            borderRadius: '8px',
                                            background: validationError ? 'rgba(239, 68, 68, 0.08)' : isExact ? 'rgba(16, 185, 129, 0.1)' : 'var(--bg-primary)',
                                            border: validationError ? '1px solid rgba(239, 68, 68, 0.3)' : isExact ? '1px solid rgba(16, 185, 129, 0.3)' : '1px solid var(--border-color)',
                                            fontSize: '0.82rem',
                                        }}>
                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                                <span>Total Dialokasikan Sekarang:</span>
                                                <strong style={{ color: validationError ? '#ef4444' : isExact ? '#10b981' : 'var(--text-primary)' }}>
                                                    {formatCurrency(totalNum)}
                                                </strong>
                                            </div>
                                            {!validationError && !isZero && (
                                                <div style={{ fontSize: '0.74rem', marginTop: '0.25rem', color: isExact ? '#10b981' : 'var(--text-secondary)', fontWeight: isExact ? 700 : 500 }}>
                                                    {isExact
                                                        ? '✓ Pas 100% teralokasi'
                                                        : `Sisa belum dialokasikan setelah simpan: ${formatCurrency(remaining)}`}
                                                </div>
                                            )}
                                        </div>

                                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.3rem' }}>
                                            <button type="button" onClick={() => setAllocateModal(null)} style={{ padding: '0.55rem 1rem', borderRadius: '8px', border: '1px solid var(--border-hover)', background: 'transparent', color: 'var(--text-secondary)', fontWeight: 600, cursor: 'pointer' }}>
                                                Batal
                                            </button>
                                            <button
                                                type="submit"
                                                disabled={isDisabled}
                                                style={{
                                                    padding: '0.55rem 1.2rem',
                                                    borderRadius: '8px',
                                                    border: 'none',
                                                    background: isDisabled ? 'var(--border-hover)' : '#f59e0b',
                                                    color: isDisabled ? 'var(--text-muted)' : '#111827',
                                                    fontWeight: 700,
                                                    cursor: isDisabled ? 'not-allowed' : 'pointer',
                                                    opacity: isDisabled ? 0.7 : 1,
                                                }}
                                            >
                                                {saving ? 'Menyimpan...' : 'Simpan Alokasi'}
                                            </button>
                                        </div>
                                    </>
                                );
                            })()}
                        </form>
                    </div>
                </div>
            )}

            {/* ══════════════════════════════════════════════════════════════════
                MODAL 4: PINDAH DANA (BANK <-> CASH)
               ══════════════════════════════════════════════════════════════════ */}
            {transferModal && (
                <div style={modalOverlayStyle} onClick={() => !saving && setTransferModal(null)}>
                    <div style={modalBoxStyle} onClick={(e) => e.stopPropagation()}>
                        <div style={{ padding: '1.15rem 1.35rem', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700 }}>Pindah Dana (Bank ↔ Cash)</h3>
                            <button onClick={() => setTransferModal(null)} style={{ background: 'transparent', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer' }}>
                                <span className="material-icons-round">close</span>
                            </button>
                        </div>

                        <form onSubmit={handleSaveTransfer} style={{ padding: '1.25rem 1.35rem', display: 'flex', flexDirection: 'column', gap: '0.95rem' }}>
                            <div>
                                <label style={labelStyle}>Arah Perpindahan *</label>
                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.6rem' }}>
                                    {[
                                        { value: 'bank_to_cash', label: 'Bank → Cash', sub: 'Tarik Tunai' },
                                        { value: 'cash_to_bank', label: 'Cash → Bank', sub: 'Setor Tunai' },
                                    ].map(opt => {
                                        const active = transferModal.direction === opt.value;
                                        return (
                                            <button
                                                type="button"
                                                key={opt.value}
                                                onClick={() => setTransferModal(t => ({ ...t, direction: opt.value }))}
                                                style={{
                                                    padding: '0.65rem',
                                                    borderRadius: '8px',
                                                    border: active ? '2px solid #3b82f6' : '1px solid var(--border-hover)',
                                                    background: active ? 'rgba(59,130,246,0.12)' : 'var(--bg-primary)',
                                                    color: active ? '#3b82f6' : 'var(--text-secondary)',
                                                    cursor: 'pointer',
                                                    textAlign: 'center',
                                                }}
                                            >
                                                <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>{opt.label}</div>
                                                <div style={{ fontSize: '0.72rem', opacity: 0.8 }}>{opt.sub}</div>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>

                            <div>
                                <label style={labelStyle}>Nominal Pindah Dana (Rp) *</label>
                                <input
                                    type="number"
                                    min="1"
                                    required
                                    placeholder="Contoh: 500000"
                                    value={transferModal.amount}
                                    onChange={(e) => setTransferModal(t => ({ ...t, amount: e.target.value }))}
                                    style={inputStyle}
                                />
                                {Number(transferModal.amount) > 0 && (
                                    <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
                                        Preview: <strong>{formatCurrency(transferModal.amount)}</strong>
                                    </div>
                                )}
                            </div>

                            <div>
                                <label style={labelStyle}>Tanggal</label>
                                <input
                                    type="date"
                                    required
                                    value={transferModal.date}
                                    onChange={(e) => setTransferModal(t => ({ ...t, date: e.target.value }))}
                                    style={inputStyle}
                                />
                            </div>

                            <div>
                                <label style={labelStyle}>Catatan (Opsional)</label>
                                <input
                                    type="text"
                                    placeholder="Contoh: Tarik tunai ATM untuk kas laci"
                                    value={transferModal.note}
                                    onChange={(e) => setTransferModal(t => ({ ...t, note: e.target.value }))}
                                    style={inputStyle}
                                />
                            </div>

                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.3rem' }}>
                                <button type="button" onClick={() => setTransferModal(null)} style={{ padding: '0.55rem 1rem', borderRadius: '8px', border: '1px solid var(--border-hover)', background: 'transparent', color: 'var(--text-secondary)', fontWeight: 600, cursor: 'pointer' }}>
                                    Batal
                                </button>
                                <button type="submit" disabled={saving} style={{ padding: '0.55rem 1.2rem', borderRadius: '8px', border: 'none', background: '#3b82f6', color: '#fff', fontWeight: 700, cursor: 'pointer' }}>
                                    {saving ? 'Memproses...' : 'Pindahkan Dana'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* ══════════════════════════════════════════════════════════════════
                MODAL 5: KONFIRMASI HAPUS BIAYA
               ══════════════════════════════════════════════════════════════════ */}
            {deleteTarget && (
                <div style={modalOverlayStyle} onClick={() => !saving && setDeleteTarget(null)}>
                    <div style={{ ...modalBoxStyle, maxWidth: '420px' }} onClick={(e) => e.stopPropagation()}>
                        <div style={{ padding: '1.35rem', textAlign: 'center' }}>
                            <div style={{
                                width: '48px',
                                height: '48px',
                                borderRadius: '50%',
                                background: 'rgba(239, 68, 68, 0.14)',
                                color: '#ef4444',
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                marginBottom: '0.85rem',
                            }}>
                                <span className="material-icons-round" style={{ fontSize: '1.6rem' }}>delete_outline</span>
                            </div>
                            <h3 style={{ margin: '0 0 0.4rem', fontSize: '1.05rem', fontWeight: 700 }}>Hapus Catatan Biaya?</h3>
                            <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', margin: '0 0 1rem' }}>
                                Biaya <strong>{deleteTarget.category}</strong> sebesar <strong>{formatCurrency(deleteTarget.amount)}</strong> ({deleteTarget.source === 'bank' ? 'Kas Bank' : 'Cash'}) akan dihapus permanen dan saldo akan otomatis dikembalikan.
                            </p>
                            <div style={{ display: 'flex', justifyContent: 'center', gap: '0.6rem' }}>
                                <button
                                    type="button"
                                    onClick={() => setDeleteTarget(null)}
                                    style={{ padding: '0.55rem 1.1rem', borderRadius: '8px', border: '1px solid var(--border-hover)', background: 'transparent', color: 'var(--text-secondary)', fontWeight: 600, cursor: 'pointer' }}
                                >
                                    Batal
                                </button>
                                <button
                                    type="button"
                                    disabled={saving}
                                    onClick={handleConfirmDelete}
                                    style={{ padding: '0.55rem 1.15rem', borderRadius: '8px', border: 'none', background: '#ef4444', color: '#fff', fontWeight: 700, cursor: 'pointer' }}
                                >
                                    {saving ? 'Menghapus...' : 'Ya, Hapus'}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* ══════════════════════════════════════════════════════════════════
                MODAL 6: KONFIRMASI HAPUS RIWAYAT ALOKASI / PINDAH DANA
               ══════════════════════════════════════════════════════════════════ */}
            {deleteTransferTarget && (
                <div style={modalOverlayStyle} onClick={() => !saving && setDeleteTransferTarget(null)}>
                    <div style={{ ...modalBoxStyle, maxWidth: '420px' }} onClick={(e) => e.stopPropagation()}>
                        <div style={{ padding: '1.35rem', textAlign: 'center' }}>
                            <div style={{
                                width: '48px',
                                height: '48px',
                                borderRadius: '50%',
                                background: 'rgba(239, 68, 68, 0.14)',
                                color: '#ef4444',
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                marginBottom: '0.85rem',
                            }}>
                                <span className="material-icons-round" style={{ fontSize: '1.6rem' }}>undo</span>
                            </div>
                            <h3 style={{ margin: '0 0 0.4rem', fontSize: '1.05rem', fontWeight: 700 }}>Batalkan Riwayat Ini?</h3>
                            <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', margin: '0 0 1rem' }}>
                                Riwayat <strong>{deleteTransferTarget.type === 'allocation' ? 'Alokasi Laba' : 'Pindah Dana'}</strong> tanggal {formatDate(deleteTransferTarget.date)} akan dihapus dan saldo Bank/Cash akan disesuaikan kembali.
                            </p>
                            <div style={{ display: 'flex', justifyContent: 'center', gap: '0.6rem' }}>
                                <button
                                    type="button"
                                    onClick={() => setDeleteTransferTarget(null)}
                                    style={{ padding: '0.55rem 1.1rem', borderRadius: '8px', border: '1px solid var(--border-hover)', background: 'transparent', color: 'var(--text-secondary)', fontWeight: 600, cursor: 'pointer' }}
                                >
                                    Batal
                                </button>
                                <button
                                    type="button"
                                    disabled={saving}
                                    onClick={handleConfirmDeleteTransfer}
                                    style={{ padding: '0.55rem 1.15rem', borderRadius: '8px', border: 'none', background: '#ef4444', color: '#fff', fontWeight: 700, cursor: 'pointer' }}
                                >
                                    {saving ? 'Memproses...' : 'Ya, Batalkan'}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
