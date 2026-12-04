'use client';

import { useEffect, useMemo, useState } from 'react';
import { useDialog } from './DialogProvider';
import { paginateList, ListPaginationTop, ListPaginationBottom } from './ListPagination';

function formatCurrency(num) {
    const n = Number(num) || 0;
    return (n < 0 ? '-Rp ' : 'Rp ') + Math.abs(n).toLocaleString('id-ID');
}

function formatDate(dateStr) {
    if (!dateStr) return '-';
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agt', 'Sep', 'Okt', 'Nov', 'Des'];
    return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
}

function getTodayStr() {
    return new Date().toISOString().split('T')[0];
}

function getStatusMeta(status) {
    if (status === 'settled') {
        return { label: 'Selesai • Masuk Kas', bg: 'rgba(16, 185, 129, 0.14)', color: '#10b981', border: 'rgba(16, 185, 129, 0.35)' };
    }
    if (status === 'closed_outside') {
        return { label: 'Selesai • Di Luar Kas', bg: 'rgba(148, 163, 184, 0.16)', color: 'var(--text-secondary)', border: 'rgba(148, 163, 184, 0.35)' };
    }
    return { label: 'Aktif Berjalan', bg: 'rgba(59, 130, 246, 0.15)', color: '#3b82f6', border: 'rgba(59, 130, 246, 0.35)' };
}

const modalOverlayStyle = {
    position: 'fixed',
    inset: 0,
    background: 'rgba(0, 0, 0, 0.6)',
    backdropFilter: 'blur(4px)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: '1rem',
    zIndex: 1000,
};

const modalBoxStyle = {
    background: 'var(--bg-card)',
    border: '1px solid var(--border-color)',
    borderRadius: '14px',
    width: '100%',
    maxWidth: '520px',
    maxHeight: '90vh',
    overflowY: 'auto',
    boxShadow: '0 20px 50px rgba(0,0,0,0.35)',
};

const inputStyle = {
    width: '100%',
    height: '38px',
    padding: '0 0.75rem',
    borderRadius: '8px',
    border: '1px solid var(--border-color)',
    background: 'var(--bg-secondary)',
    color: 'var(--text-primary)',
    fontSize: '0.86rem',
    boxSizing: 'border-box',
};

const labelStyle = {
    display: 'block',
    fontSize: '0.78rem',
    fontWeight: 600,
    color: 'var(--text-secondary)',
    marginBottom: '0.35rem',
};

export default function BazaarPage({ isSuperadmin = false }) {
    const { confirmDialog, alertDialog } = useDialog();

    // List state
    const [events, setEvents] = useState([]);
    const [loadingList, setLoadingList] = useState(true);

    // Selected detail state
    const [selectedEventId, setSelectedEventId] = useState(null);
    const [detail, setDetail] = useState(null);
    const [loadingDetail, setLoadingDetail] = useState(false);
    const [activeTab, setActiveTab] = useState('items'); // 'items' | 'daily' | 'expenses'

    // Filters inside detail
    const [itemSearch, setItemSearch] = useState('');
    const [saleDateFilter, setSaleDateFilter] = useState('');
    const [saleSearch, setSaleSearch] = useState('');
    const [pageSize, setPageSize] = useState('25');
    const [currentPage, setCurrentPage] = useState(1);

    // Modals
    const [eventModal, setEventModal] = useState(null); // null | { mode: 'add'|'edit', data }
    const [itemModal, setItemModal] = useState(null); // null | { mode: 'add'|'edit', data }
    const [saleModal, setSaleModal] = useState(null); // null | { mode: 'add'|'edit', item, sale }
    const [expenseModal, setExpenseModal] = useState(null); // null | { mode: 'add'|'edit', data }
    const [settleModal, setSettleModal] = useState(false);
    const [saving, setSaving] = useState(false);

    // Form states
    const [evForm, setEvForm] = useState({ name: '', start_date: '', end_date: '', location: '', notes: '' });
    const [itForm, setItForm] = useState({ name: '', initial_qty: '', price: '', notes: '' });
    const [saleForm, setSaleForm] = useState({ date: '', qty: '1', unit_price: '', total_amount: '', payment_method: 'cash', notes: '', customTotal: false });
    const [expForm, setExpForm] = useState({ date: '', description: '', amount: '', source: 'cash', notes: '' });
    const [settleForm, setSettleForm] = useState({ mode: 'cash_bank', date: '', cash_amount: '0', bank_amount: '0', note: '' });

    async function fetchEvents() {
        setLoadingList(true);
        try {
            const res = await fetch('/api/bazaar', { cache: 'no-store' });
            const json = await res.json();
            if (Array.isArray(json.events)) setEvents(json.events);
        } catch (err) {
            console.error('Fetch bazaar events error:', err);
        } finally {
            setLoadingList(false);
        }
    }

    async function fetchEventDetail(eventId) {
        if (!eventId) return;
        setLoadingDetail(true);
        try {
            const res = await fetch(`/api/bazaar?id=${eventId}`, { cache: 'no-store' });
            const json = await res.json();
            if (res.ok && json.event) {
                setDetail(json);
            } else {
                await alertDialog({ title: 'Gagal Memuat Event', message: json.error || 'Event tidak ditemukan.', variant: 'danger' });
                setSelectedEventId(null);
            }
        } catch (err) {
            console.error('Fetch bazaar detail error:', err);
        } finally {
            setLoadingDetail(false);
        }
    }

    useEffect(() => {
        fetchEvents();
    }, []);

    useEffect(() => {
        if (selectedEventId) {
            setActiveTab('items');
            setItemSearch('');
            setSaleDateFilter('');
            setSaleSearch('');
            setCurrentPage(1);
            fetchEventDetail(selectedEventId);
        }
    }, [selectedEventId]);

    useEffect(() => {
        setCurrentPage(1);
    }, [activeTab, itemSearch, saleDateFilter, saleSearch, pageSize]);

    const currentEvent = detail?.event || null;
    const summary = detail?.summary || {};
    const items = Array.isArray(detail?.items) ? detail.items : [];
    const sales = Array.isArray(detail?.sales) ? detail.sales : [];
    const expenses = Array.isArray(detail?.expenses) ? detail.expenses : [];
    const dailySummary = Array.isArray(detail?.dailySummary) ? detail.dailySummary : [];
    const isActive = currentEvent?.status === 'active';

    const filteredItems = useMemo(() => {
        if (!itemSearch.trim()) return items;
        const q = itemSearch.trim().toLowerCase();
        return items.filter(it => `${it.name} ${it.notes || ''}`.toLowerCase().includes(q));
    }, [items, itemSearch]);

    const filteredSales = useMemo(() => {
        return sales.filter(s => {
            if (saleDateFilter && s.date !== saleDateFilter) return false;
            if (saleSearch.trim()) {
                const q = saleSearch.trim().toLowerCase();
                const hay = `${s.item_name || ''} ${s.notes || ''} ${s.created_by || ''} ${s.payment_method || ''}`.toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });
    }, [sales, saleDateFilter, saleSearch]);

    const { safePage: itemSafePage, pagedItems } = paginateList(filteredItems, currentPage, pageSize);
    const { safePage: saleSafePage, pagedItems: pagedSales } = paginateList(filteredSales, currentPage, pageSize);
    const { safePage: expSafePage, pagedItems: pagedExpenses } = paginateList(expenses, currentPage, pageSize);

    // ── Event Handlers (Superadmin) ──
    function openAddEventModal() {
        setEvForm({ name: '', start_date: getTodayStr(), end_date: '', location: '', notes: '' });
        setEventModal({ mode: 'add' });
    }

    function openEditEventModal(ev, e) {
        if (e) e.stopPropagation();
        setEvForm({
            name: ev.name || '',
            start_date: ev.start_date || '',
            end_date: ev.end_date || '',
            location: ev.location || '',
            notes: ev.notes || '',
        });
        setEventModal({ mode: 'edit', data: ev });
    }

    async function handleSaveEvent(e) {
        e.preventDefault();
        if (saving) return;
        setSaving(true);
        try {
            const isEdit = eventModal.mode === 'edit';
            const res = await fetch('/api/bazaar', {
                method: isEdit ? 'PUT' : 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(isEdit ? { id: eventModal.data.id, ...evForm } : evForm),
            });
            const json = await res.json();
            if (!res.ok) {
                await alertDialog({ title: 'Gagal Menyimpan Event', message: json.error || 'Terjadi kesalahan.', variant: 'danger' });
                return;
            }
            setEventModal(null);
            await fetchEvents();
            if (selectedEventId) await fetchEventDetail(selectedEventId);
        } finally {
            setSaving(false);
        }
    }

    async function handleDeleteEvent(ev, e) {
        if (e) e.stopPropagation();
        const isSettled = ev.status === 'settled';
        const ok = await confirmDialog({
            title: 'Hapus Event Bazaar?',
            message: `Event "${ev.name}" beserta seluruh daftar barang, catatan penjualan, dan pengeluarannya akan dihapus permanen.`,
            note: isSettled
                ? `Catatan: Pemasukan Hasil Bazaar sebesar Cash ${formatCurrency(ev.settled_cash)} & Bank ${formatCurrency(ev.settled_bank)} di menu Biaya akan otomatis ikut terhapus dan saldo dikembalikan.`
                : '',
            variant: 'danger',
            confirmText: 'Ya, Hapus Event',
            cancelText: 'Batal',
        });
        if (!ok) return;
        const res = await fetch(`/api/bazaar?id=${ev.id}`, { method: 'DELETE' });
        const json = await res.json();
        if (!res.ok) {
            await alertDialog({ title: 'Gagal Menghapus', message: json.error || 'Tidak dapat menghapus event.', variant: 'danger' });
            return;
        }
        if (selectedEventId === ev.id) setSelectedEventId(null);
        fetchEvents();
    }

    async function handleReopenEvent() {
        if (!currentEvent || saving) return;
        const isSettled = currentEvent.status === 'settled';
        const ok = await confirmDialog({
            title: 'Buka Kembali Event Bazaar?',
            message: `Status "${currentEvent.name}" akan dikembalikan menjadi Aktif sehingga Anda dapat mengubah stok, penjualan harian (+ Laku), maupun pengeluaran event.`,
            note: isSettled
                ? `Catatan: Pemasukan Hasil Bazaar di menu Biaya (Cash ${formatCurrency(currentEvent.settled_cash)} / Bank ${formatCurrency(currentEvent.settled_bank)}) akan ditarik sementara sampai Anda menutup dan menyetor ulang event ini.`
                : '',
            variant: 'warning',
            icon: 'lock_open',
            confirmText: 'Ya, Buka Kembali',
            cancelText: 'Batal',
        });
        if (!ok) return;
        setSaving(true);
        try {
            const res = await fetch('/api/bazaar', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ id: currentEvent.id, action: 'reopen' }),
            });
            const json = await res.json();
            if (!res.ok) {
                await alertDialog({ title: 'Gagal Membuka Kembali Event', message: json.error || 'Terjadi kesalahan.', variant: 'danger' });
                return;
            }
            await fetchEventDetail(currentEvent.id);
            await fetchEvents();
        } finally {
            setSaving(false);
        }
    }

    // ── Item Handlers (Superadmin & Staff while active) ──
    function openAddItemModal() {
        setItForm({ name: '', initial_qty: '', price: '', notes: '' });
        setItemModal({ mode: 'add' });
    }

    function openEditItemModal(item) {
        setItForm({
            name: item.name || '',
            initial_qty: String(item.initial_qty ?? ''),
            price: String(item.price ?? ''),
            notes: item.notes || '',
        });
        setItemModal({ mode: 'edit', data: item });
    }

    async function handleSaveItem(e) {
        e.preventDefault();
        if (saving) return;
        setSaving(true);
        try {
            const isEdit = itemModal.mode === 'edit';
            const res = await fetch('/api/bazaar/items', {
                method: isEdit ? 'PUT' : 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(
                    isEdit
                        ? { id: itemModal.data.id, ...itForm }
                        : { event_id: selectedEventId, ...itForm }
                ),
            });
            const json = await res.json();
            if (!res.ok) {
                await alertDialog({ title: 'Gagal Menyimpan Barang', message: json.error || 'Terjadi kesalahan.', variant: 'danger' });
                return;
            }
            setItemModal(null);
            await fetchEventDetail(selectedEventId);
            fetchEvents();
        } finally {
            setSaving(false);
        }
    }

    async function handleDeleteItem(item) {
        const ok = await confirmDialog({
            title: 'Hapus Barang Bazaar?',
            message: `Barang "${item.name}"${item.sold_qty > 0 ? ` beserta ${item.sold_qty} pcs riwayat penjualannya` : ''} akan dihapus dari event ini.`,
            variant: 'danger',
            confirmText: 'Ya, Hapus',
            cancelText: 'Batal',
        });
        if (!ok) return;
        const res = await fetch(`/api/bazaar/items?id=${item.id}`, { method: 'DELETE' });
        const json = await res.json();
        if (!res.ok) {
            await alertDialog({ title: 'Gagal Menghapus Barang', message: json.error || 'Terjadi kesalahan.', variant: 'danger' });
            return;
        }
        await fetchEventDetail(selectedEventId);
        fetchEvents();
    }

    // ── Quick "+ Laku" / Edit Sale Handlers ──
    function openAddSaleModal(item) {
        const unitPrice = Number(item.price) || 0;
        setSaleForm({
            date: getTodayStr(),
            qty: '1',
            unit_price: String(unitPrice),
            total_amount: String(unitPrice),
            payment_method: 'cash',
            notes: '',
            customTotal: false,
        });
        setSaleModal({ mode: 'add', item });
    }

    function openEditSaleModal(sale) {
        const linkedItem = items.find(i => i.id === sale.item_id);
        const qty = Number(sale.qty) || 1;
        const unitPrice = Number(sale.unit_price) || 0;
        const total = Number(sale.total_amount) || 0;
        setSaleForm({
            date: sale.date || getTodayStr(),
            qty: String(qty),
            unit_price: String(unitPrice),
            total_amount: String(total),
            payment_method: sale.payment_method === 'transfer' ? 'transfer' : 'cash',
            notes: sale.notes || '',
            customTotal: total !== qty * unitPrice,
        });
        setSaleModal({
            mode: 'edit',
            sale,
            item: linkedItem || { id: sale.item_id, name: sale.item_name, remaining_qty: 0 },
        });
    }

    function updateSaleQtyOrPrice(nextQty, nextPrice) {
        setSaleForm((prev) => {
            const q = Math.max(0, parseInt(nextQty, 10) || 0);
            const p = Math.max(0, parseInt(nextPrice, 10) || 0);
            return {
                ...prev,
                qty: nextQty,
                unit_price: nextPrice,
                total_amount: prev.customTotal ? prev.total_amount : String(q * p),
            };
        });
    }

    async function handleSaveSale(e) {
        e.preventDefault();
        if (saving) return;
        setSaving(true);
        try {
            const isEdit = saleModal.mode === 'edit';
            const res = await fetch('/api/bazaar/sales', {
                method: isEdit ? 'PUT' : 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(
                    isEdit
                        ? { id: saleModal.sale.id, ...saleForm }
                        : { event_id: selectedEventId, item_id: saleModal.item.id, ...saleForm }
                ),
            });
            const json = await res.json();
            if (!res.ok) {
                await alertDialog({ title: 'Gagal Menyimpan Penjualan', message: json.error || 'Terjadi kesalahan.', variant: 'danger' });
                return;
            }
            setSaleModal(null);
            await fetchEventDetail(selectedEventId);
            fetchEvents();
        } finally {
            setSaving(false);
        }
    }

    async function handleDeleteSale(sale) {
        const ok = await confirmDialog({
            title: 'Hapus Catatan Penjualan?',
            message: `Catatan laku "${sale.item_name}" (${sale.qty} pcs • ${formatCurrency(sale.total_amount)}) tanggal ${formatDate(sale.date)} akan dihapus dan stok sisa dikembalikan.`,
            variant: 'warning',
            confirmText: 'Ya, Hapus',
            cancelText: 'Batal',
        });
        if (!ok) return;
        const res = await fetch(`/api/bazaar/sales?id=${sale.id}`, { method: 'DELETE' });
        const json = await res.json();
        if (!res.ok) {
            await alertDialog({ title: 'Gagal Menghapus', message: json.error || 'Terjadi kesalahan.', variant: 'danger' });
            return;
        }
        await fetchEventDetail(selectedEventId);
        fetchEvents();
    }

    // ── Event Expense Handlers ──
    function openAddExpenseModal() {
        setExpForm({ date: getTodayStr(), description: '', amount: '', source: 'cash', notes: '' });
        setExpenseModal({ mode: 'add' });
    }

    function openEditExpenseModal(exp) {
        setExpForm({
            date: exp.date || getTodayStr(),
            description: exp.description || '',
            amount: String(exp.amount ?? ''),
            source: exp.source === 'transfer' ? 'transfer' : 'cash',
            notes: exp.notes || '',
        });
        setExpenseModal({ mode: 'edit', data: exp });
    }

    async function handleSaveExpense(e) {
        e.preventDefault();
        if (saving) return;
        setSaving(true);
        try {
            const isEdit = expenseModal.mode === 'edit';
            const res = await fetch('/api/bazaar/expenses', {
                method: isEdit ? 'PUT' : 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(
                    isEdit
                        ? { id: expenseModal.data.id, ...expForm }
                        : { event_id: selectedEventId, ...expForm }
                ),
            });
            const json = await res.json();
            if (!res.ok) {
                await alertDialog({ title: 'Gagal Menyimpan Pengeluaran', message: json.error || 'Terjadi kesalahan.', variant: 'danger' });
                return;
            }
            setExpenseModal(null);
            await fetchEventDetail(selectedEventId);
            fetchEvents();
        } finally {
            setSaving(false);
        }
    }

    async function handleDeleteExpense(exp) {
        const ok = await confirmDialog({
            title: 'Hapus Pengeluaran Event?',
            message: `Pengeluaran "${exp.description}" sebesar ${formatCurrency(exp.amount)} akan dihapus.`,
            variant: 'warning',
            confirmText: 'Ya, Hapus',
            cancelText: 'Batal',
        });
        if (!ok) return;
        const res = await fetch(`/api/bazaar/expenses?id=${exp.id}`, { method: 'DELETE' });
        const json = await res.json();
        if (!res.ok) {
            await alertDialog({ title: 'Gagal Menghapus', message: json.error || 'Terjadi kesalahan.', variant: 'danger' });
            return;
        }
        await fetchEventDetail(selectedEventId);
        fetchEvents();
    }

    // ── Settle / Close Event Handlers (Superadmin) ──
    function openSettleModal(forceCashBank = false) {
        const net = Number(summary.netProfit) || 0;
        const canCashBank = net > 0;
        const alreadyClosed = currentEvent && currentEvent.status !== 'active';

        let defCash = Math.max(0, Number(summary.netCashReceipt) || 0);
        let defBank = Math.max(0, Number(summary.netTransferReceipt) || 0);
        if (canCashBank && (defCash + defBank > net || (defCash + defBank) === 0)) {
            defCash = Math.min(defCash, net);
            defBank = Math.max(0, net - defCash);
        }

        if (alreadyClosed && currentEvent.status === 'settled' && !forceCashBank) {
            defCash = Number(currentEvent.settled_cash) || 0;
            defBank = Number(currentEvent.settled_bank) || 0;
        }

        const initialMode = forceCashBank
            ? 'cash_bank'
            : (alreadyClosed
                ? (currentEvent.status === 'settled' ? 'cash_bank' : 'outside')
                : (canCashBank ? 'cash_bank' : 'outside'));

        setSettleForm({
            mode: initialMode,
            date: (alreadyClosed && currentEvent.settled_date) ? currentEvent.settled_date : getTodayStr(),
            cash_amount: String(defCash),
            bank_amount: String(defBank),
            note: alreadyClosed ? (currentEvent.settlement_note || '') : '',
        });
        setSettleModal(true);
    }

    async function handleSettleEvent(e) {
        e.preventDefault();
        if (saving) return;
        setSaving(true);
        try {
            const res = await fetch('/api/bazaar', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    id: currentEvent.id,
                    action: 'settle',
                    mode: settleForm.mode,
                    date: settleForm.date,
                    cash_amount: parseInt(settleForm.cash_amount, 10) || 0,
                    bank_amount: parseInt(settleForm.bank_amount, 10) || 0,
                    note: settleForm.note,
                }),
            });
            const json = await res.json();
            if (!res.ok) {
                await alertDialog({ title: 'Gagal Memproses Penutupan Event', message: json.error || 'Terjadi kesalahan.', variant: 'danger' });
                return;
            }
            setSettleModal(false);
            await fetchEventDetail(currentEvent.id);
            await fetchEvents();
        } finally {
            setSaving(false);
        }
    }

    // ── RENDER DETAIL VIEW ──
    if (selectedEventId) {
        const stMeta = getStatusMeta(currentEvent?.status);
        const netProfit = Number(summary.netProfit) || 0;

        return (
            <div className="page-content">
                {/* Header Back + Actions */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', flexWrap: 'wrap', marginBottom: '1.15rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                        <button
                            type="button"
                            className="btn-secondary"
                            onClick={() => setSelectedEventId(null)}
                            style={{ height: '36px', padding: '0 0.85rem', borderRadius: '8px', display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.84rem', fontWeight: 600 }}
                        >
                            <span className="material-icons-round" style={{ fontSize: '1.05rem' }}>arrow_back</span>
                            Daftar Event
                        </button>
                        {currentEvent && (
                            <div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', flexWrap: 'wrap' }}>
                                    <h2 style={{ margin: 0, fontSize: '1.3rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                                        {currentEvent.name}
                                    </h2>
                                    <span style={{
                                        fontSize: '0.74rem',
                                        fontWeight: 700,
                                        padding: '0.2rem 0.6rem',
                                        borderRadius: '999px',
                                        background: stMeta.bg,
                                        color: stMeta.color,
                                        border: `1px solid ${stMeta.border}`,
                                    }}>
                                        {stMeta.label}
                                    </span>
                                </div>
                                <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '0.15rem' }}>
                                    {currentEvent.start_date ? formatDate(currentEvent.start_date) : '-'}
                                    {currentEvent.end_date ? ` s/d ${formatDate(currentEvent.end_date)}` : ''}
                                    {currentEvent.location ? `  •  📍 ${currentEvent.location}` : ''}
                                </div>
                            </div>
                        )}
                    </div>

                    {isSuperadmin && currentEvent && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', flexWrap: 'wrap' }}>
                            <button
                                type="button"
                                className="btn-secondary"
                                onClick={() => openEditEventModal(currentEvent)}
                                style={{ height: '38px', padding: '0 0.85rem', borderRadius: '8px', display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.83rem', fontWeight: 600 }}
                            >
                                <span className="material-icons-round" style={{ fontSize: '1rem' }}>edit</span>
                                Edit Info Event
                            </button>
                            {currentEvent.status === 'active' ? (
                                <button
                                    type="button"
                                    className="btn-add"
                                    onClick={() => openSettleModal(false)}
                                    style={{ padding: '0.5rem 1rem', background: 'linear-gradient(135deg, #10b981, #059669)' }}
                                >
                                    <span className="material-icons-round" style={{ fontSize: '1.1rem' }}>task_alt</span>
                                    Selesaikan Event
                                </button>
                            ) : (
                                <>
                                    <button
                                        type="button"
                                        className="btn-secondary"
                                        onClick={() => openSettleModal(false)}
                                        style={{ height: '38px', padding: '0 0.85rem', borderRadius: '8px', display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.83rem', fontWeight: 600, borderColor: 'rgba(16, 185, 129, 0.4)', color: '#10b981' }}
                                    >
                                        <span className="material-icons-round" style={{ fontSize: '1rem' }}>account_balance_wallet</span>
                                        Edit Setoran
                                    </button>
                                    <button
                                        type="button"
                                        className="btn-secondary"
                                        disabled={saving}
                                        onClick={handleReopenEvent}
                                        style={{ height: '38px', padding: '0 0.85rem', borderRadius: '8px', display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.83rem', fontWeight: 700, borderColor: 'rgba(245, 158, 11, 0.45)', color: '#f59e0b' }}
                                        title="Kembalikan status event ke Aktif untuk revisi data"
                                    >
                                        <span className="material-icons-round" style={{ fontSize: '1rem' }}>lock_open</span>
                                        Buka Kembali Event
                                    </button>
                                    <button
                                        type="button"
                                        className="btn-secondary"
                                        onClick={() => handleDeleteEvent(currentEvent)}
                                        style={{ height: '38px', padding: '0 0.75rem', borderRadius: '8px', display: 'inline-flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.83rem', fontWeight: 600, borderColor: 'rgba(239, 68, 68, 0.4)', color: '#ef4444' }}
                                        title="Hapus event & sinkronkan saldo"
                                    >
                                        <span className="material-icons-round" style={{ fontSize: '1rem' }}>delete</span>
                                        Hapus
                                    </button>
                                </>
                            )}
                        </div>
                    )}
                </div>

                {/* Settlement Status Banner */}
                {currentEvent && currentEvent.status !== 'active' && (
                    <div style={{
                        padding: '0.85rem 1rem',
                        borderRadius: '10px',
                        marginBottom: '1rem',
                        border: `1px solid ${stMeta.border}`,
                        background: stMeta.bg,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '0.75rem',
                        flexWrap: 'wrap',
                        fontSize: '0.84rem',
                    }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                            <span className="material-icons-round" style={{ color: stMeta.color }}>
                                {currentEvent.status === 'settled' ? 'verified' : 'lock'}
                            </span>
                            <div>
                                {currentEvent.status === 'settled' ? (
                                    <span>
                                        <strong>Hasil disetor ke saldo perusahaan pada {formatDate(currentEvent.settled_date)}:</strong>{' '}
                                        Cash <strong style={{ color: '#10b981' }}>{formatCurrency(currentEvent.settled_cash)}</strong> &bull;{' '}
                                        Bank <strong style={{ color: '#3b82f6' }}>{formatCurrency(currentEvent.settled_bank)}</strong>
                                        {currentEvent.settlement_note ? ` — "${currentEvent.settlement_note}"` : ''}
                                    </span>
                                ) : (
                                    <span>
                                        <strong>Event ditutup di luar kas perusahaan ({formatDate(currentEvent.settled_date)}):</strong>{' '}
                                        {currentEvent.settlement_note || '-'}
                                    </span>
                                )}
                            </div>
                        </div>
                        <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                            Catatan stok &amp; penjualan terkunci
                        </span>
                    </div>
                )}

                {loadingDetail && !detail ? (
                    <div className="kpi-grid">{[1, 2, 3, 4].map(i => <div key={i} className="skeleton skeleton-card" />)}</div>
                ) : (
                    <>
                        {/* 4 KPI Summary Cards */}
                        <div className="kpi-grid" style={{ marginBottom: '1.15rem' }}>
                            <div className="kpi-card" style={{ '--accent': '#3b82f6' }}>
                                <div className="kpi-icon" style={{ background: 'rgba(59,130,246,0.12)' }}>
                                    <span className="material-icons-round" style={{ color: '#3b82f6' }}>inventory_2</span>
                                </div>
                                <div className="kpi-content">
                                    <span className="kpi-label">Potensi Omzet Stok Awal</span>
                                    <span className="kpi-value">{formatCurrency(summary.totalPotential)}</span>
                                    <span className="kpi-change">{summary.itemCount || 0} jenis barang &bull; {summary.totalInitialQty || 0} pcs</span>
                                </div>
                            </div>

                            <div className="kpi-card" style={{ '--accent': '#10b981' }}>
                                <div className="kpi-icon" style={{ background: 'rgba(16,185,129,0.12)' }}>
                                    <span className="material-icons-round" style={{ color: '#10b981' }}>point_of_sale</span>
                                </div>
                                <div className="kpi-content">
                                    <span className="kpi-label">Omzet Terjual ({summary.totalSoldQty || 0} / {summary.totalInitialQty || 0} pcs)</span>
                                    <span className="kpi-value">{formatCurrency(summary.totalSales)}</span>
                                    <span className="kpi-change positive">
                                        Cash {formatCurrency(summary.cashSales)} &bull; TF/QRIS {formatCurrency(summary.transferSales)}
                                    </span>
                                </div>
                            </div>

                            <div className="kpi-card" style={{ '--accent': '#f87171' }}>
                                <div className="kpi-icon" style={{ background: 'rgba(248,113,113,0.12)' }}>
                                    <span className="material-icons-round" style={{ color: '#f87171' }}>receipt</span>
                                </div>
                                <div className="kpi-content">
                                    <span className="kpi-label">Pengeluaran Event</span>
                                    <span className="kpi-value">{formatCurrency(summary.totalExpenses)}</span>
                                    <span className="kpi-change">
                                        Cash {formatCurrency(summary.cashExpenses)} &bull; TF {formatCurrency(summary.transferExpenses)}
                                    </span>
                                </div>
                            </div>

                            <div className="kpi-card" style={{ '--accent': netProfit >= 0 ? '#a78bfa' : '#ef4444' }}>
                                <div className="kpi-icon" style={{ background: 'rgba(167,139,250,0.12)' }}>
                                    <span className="material-icons-round" style={{ color: '#a78bfa' }}>savings</span>
                                </div>
                                <div className="kpi-content">
                                    <span className="kpi-label">Hasil Bersih Event</span>
                                    <span className="kpi-value" style={{ color: netProfit >= 0 ? '#10b981' : '#ef4444' }}>
                                        {formatCurrency(netProfit)}
                                    </span>
                                    <span className="kpi-change">Omzet Terjual − Pengeluaran Event</span>
                                </div>
                            </div>
                        </div>

                        {/* Tabs */}
                        <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1rem', flexWrap: 'wrap' }}>
                            {[
                                { key: 'items', label: `Stok & Barang (${items.length})`, icon: 'inventory' },
                                { key: 'daily', label: `Rekap Harian & Riwayat (${sales.length})`, icon: 'calendar_month' },
                                { key: 'expenses', label: `Pengeluaran Event (${expenses.length})`, icon: 'payments' },
                            ].map(t => (
                                <button
                                    key={t.key}
                                    type="button"
                                    className={`filter-btn ${activeTab === t.key ? 'active' : ''}`}
                                    onClick={() => setActiveTab(t.key)}
                                    style={{ height: '38px', padding: '0 0.9rem', display: 'inline-flex', alignItems: 'center', gap: '0.4rem', borderRadius: '8px', fontWeight: activeTab === t.key ? 700 : 500 }}
                                >
                                    <span className="material-icons-round" style={{ fontSize: '1.05rem' }}>{t.icon}</span>
                                    {t.label}
                                </button>
                            ))}
                        </div>

                        {/* TAB 1: STOK & BARANG BAZAAR */}
                        {activeTab === 'items' && (
                            <div className="content-card full-width">
                                <div style={{ padding: '1rem 1.15rem', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                                    <div style={{ position: 'relative', flex: '1 1 240px', maxWidth: '340px' }}>
                                        <input
                                            type="text"
                                            className="form-input"
                                            style={{ ...inputStyle, paddingLeft: '2.2rem' }}
                                            placeholder="Cari nama barang..."
                                            value={itemSearch}
                                            onChange={e => setItemSearch(e.target.value)}
                                        />
                                        <span className="material-icons-round" style={{ position: 'absolute', left: '0.7rem', top: '50%', transform: 'translateY(-50%)', fontSize: '1.1rem', color: 'var(--text-secondary)' }}>search</span>
                                    </div>

                                    {isActive && (
                                        <button type="button" className="btn-add" onClick={openAddItemModal} style={{ padding: '0.5rem 1rem' }}>
                                            <span className="material-icons-round" style={{ fontSize: '1.1rem' }}>add</span>
                                            Tambah Barang
                                        </button>
                                    )}
                                </div>

                                <ListPaginationTop
                                    totalItems={filteredItems.length}
                                    pageSize={pageSize}
                                    onPageSizeChange={setPageSize}
                                    currentPage={itemSafePage}
                                    onPageChange={setCurrentPage}
                                    itemLabel="barang"
                                />

                                <div className="table-wrap">
                                    <table className="data-table">
                                        <thead>
                                            <tr>
                                                <th>Nama Barang</th>
                                                <th style={{ textAlign: 'right' }}>Stok Awal</th>
                                                <th style={{ textAlign: 'right' }}>Harga Jual</th>
                                                <th style={{ textAlign: 'right' }}>Potensi Omzet</th>
                                                <th style={{ textAlign: 'right' }}>Terjual</th>
                                                <th style={{ textAlign: 'right' }}>Sisa</th>
                                                <th style={{ textAlign: 'right' }}>Omzet Masuk</th>
                                                <th style={{ textAlign: 'center' }}>Aksi</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {pagedItems.length === 0 ? (
                                                <tr>
                                                    <td colSpan={8} style={{ textAlign: 'center', padding: '2.5rem 1rem', color: 'var(--text-secondary)' }}>
                                                        {items.length === 0
                                                            ? 'Belum ada barang bazaar. Klik "+ Tambah Barang" untuk memasukkan stok awal event.'
                                                            : 'Tidak ada barang yang sesuai pencarian.'}
                                                    </td>
                                                </tr>
                                            ) : pagedItems.map(it => (
                                                <tr key={it.id}>
                                                    <td>
                                                        <strong style={{ color: 'var(--text-primary)' }}>{it.name}</strong>
                                                        {it.notes && <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>{it.notes}</div>}
                                                    </td>
                                                    <td style={{ textAlign: 'right', fontWeight: 600 }}>{it.initial_qty} pcs</td>
                                                    <td style={{ textAlign: 'right' }}>{formatCurrency(it.price)}</td>
                                                    <td style={{ textAlign: 'right', color: 'var(--text-secondary)' }}>{formatCurrency(it.potential)}</td>
                                                    <td style={{ textAlign: 'right', fontWeight: 700, color: '#3b82f6' }}>{it.sold_qty} pcs</td>
                                                    <td style={{ textAlign: 'right' }}>
                                                        <span style={{
                                                            fontWeight: 700,
                                                            padding: '0.15rem 0.5rem',
                                                            borderRadius: '6px',
                                                            fontSize: '0.78rem',
                                                            background: it.remaining_qty === 0 ? 'rgba(148,163,184,0.16)' : 'rgba(16,185,129,0.12)',
                                                            color: it.remaining_qty === 0 ? 'var(--text-secondary)' : '#10b981',
                                                        }}>
                                                            {it.remaining_qty} pcs
                                                        </span>
                                                    </td>
                                                    <td style={{ textAlign: 'right', fontWeight: 700, color: '#10b981' }}>{formatCurrency(it.sold_amount)}</td>
                                                    <td style={{ textAlign: 'center', whiteSpace: 'nowrap' }}>
                                                        {isActive ? (
                                                            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                                                                <button
                                                                    type="button"
                                                                    disabled={it.remaining_qty <= 0}
                                                                    onClick={() => openAddSaleModal(it)}
                                                                    style={{
                                                                        padding: '0.32rem 0.65rem',
                                                                        borderRadius: '6px',
                                                                        border: 'none',
                                                                        background: it.remaining_qty > 0 ? '#10b981' : 'var(--bg-secondary)',
                                                                        color: it.remaining_qty > 0 ? '#ffffff' : 'var(--text-muted)',
                                                                        fontSize: '0.76rem',
                                                                        fontWeight: 700,
                                                                        cursor: it.remaining_qty > 0 ? 'pointer' : 'not-allowed',
                                                                        display: 'inline-flex',
                                                                        alignItems: 'center',
                                                                        gap: '0.2rem',
                                                                    }}
                                                                    title={it.remaining_qty > 0 ? 'Catat penjualan / laku untuk barang ini' : 'Stok habis'}
                                                                >
                                                                    <span className="material-icons-round" style={{ fontSize: '0.95rem' }}>add_shopping_cart</span>
                                                                    + Laku
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => openEditItemModal(it)}
                                                                    style={{ background: 'transparent', border: '1px solid var(--border-color)', borderRadius: '6px', padding: '0.3rem 0.45rem', color: 'var(--text-primary)', cursor: 'pointer' }}
                                                                    title="Edit stok / harga barang"
                                                                >
                                                                    <span className="material-icons-round" style={{ fontSize: '0.95rem', verticalAlign: 'middle' }}>edit</span>
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleDeleteItem(it)}
                                                                    style={{ background: 'transparent', border: '1px solid rgba(239,68,68,0.35)', borderRadius: '6px', padding: '0.3rem 0.45rem', color: '#ef4444', cursor: 'pointer' }}
                                                                    title="Hapus barang"
                                                                >
                                                                    <span className="material-icons-round" style={{ fontSize: '0.95rem', verticalAlign: 'middle' }}>delete</span>
                                                                </button>
                                                            </div>
                                                        ) : (
                                                            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Terkunci</span>
                                                        )}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>

                                <ListPaginationBottom
                                    totalItems={filteredItems.length}
                                    pageSize={pageSize}
                                    onPageSizeChange={setPageSize}
                                    currentPage={itemSafePage}
                                    onPageChange={setCurrentPage}
                                    itemLabel="barang"
                                />
                            </div>
                        )}

                        {/* TAB 2: REKAP HARIAN & RIWAYAT PENJUALAN */}
                        {activeTab === 'daily' && (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
                                {/* Rekap Per Hari */}
                                <div className="content-card full-width">
                                    <div style={{ padding: '0.95rem 1.15rem', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                                        <div>
                                            <h3 style={{ margin: 0, fontSize: '0.98rem', fontWeight: 700 }}>Rekap Penjualan Per Hari</h3>
                                            <p style={{ margin: '0.15rem 0 0', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                                                Klik baris tanggal untuk memfilter rincian transaksi laku di hari tersebut.
                                            </p>
                                        </div>
                                        {saleDateFilter && (
                                            <button
                                                type="button"
                                                className="btn-secondary"
                                                onClick={() => setSaleDateFilter('')}
                                                style={{ height: '32px', padding: '0 0.75rem', borderRadius: '6px', fontSize: '0.78rem' }}
                                            >
                                                Tampilkan Semua Hari
                                            </button>
                                        )}
                                    </div>
                                    <div className="table-wrap">
                                        <table className="data-table">
                                            <thead>
                                                <tr>
                                                    <th>Tanggal</th>
                                                    <th style={{ textAlign: 'right' }}>Qty Terjual</th>
                                                    <th style={{ textAlign: 'right' }}>Cash</th>
                                                    <th style={{ textAlign: 'right' }}>Transfer / QRIS</th>
                                                    <th style={{ textAlign: 'right' }}>Total Penjualan</th>
                                                    <th style={{ textAlign: 'right' }}>Pengeluaran</th>
                                                    <th style={{ textAlign: 'right' }}>Hasil Bersih Hari Ini</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {dailySummary.length === 0 ? (
                                                    <tr>
                                                        <td colSpan={7} style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-secondary)' }}>
                                                            Belum ada transaksi penjualan atau pengeluaran harian.
                                                        </td>
                                                    </tr>
                                                ) : dailySummary.map(d => (
                                                    <tr
                                                        key={d.date}
                                                        onClick={() => setSaleDateFilter(prev => prev === d.date ? '' : d.date)}
                                                        style={{
                                                            cursor: 'pointer',
                                                            background: saleDateFilter === d.date ? 'rgba(59,130,246,0.08)' : undefined,
                                                        }}
                                                    >
                                                        <td><strong>{formatDate(d.date)}</strong></td>
                                                        <td style={{ textAlign: 'right', fontWeight: 600 }}>{d.soldQty} pcs</td>
                                                        <td style={{ textAlign: 'right', color: '#10b981' }}>{formatCurrency(d.cashSales)}</td>
                                                        <td style={{ textAlign: 'right', color: '#3b82f6' }}>{formatCurrency(d.transferSales)}</td>
                                                        <td style={{ textAlign: 'right', fontWeight: 700 }}>{formatCurrency(d.totalSales)}</td>
                                                        <td style={{ textAlign: 'right', color: '#f87171' }}>{formatCurrency(d.totalExpenses)}</td>
                                                        <td style={{ textAlign: 'right', fontWeight: 800, color: d.netDaily >= 0 ? '#10b981' : '#ef4444' }}>
                                                            {formatCurrency(d.netDaily)}
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>

                                {/* Riwayat Transaksi Laku */}
                                <div className="content-card full-width">
                                    <div style={{ padding: '0.95rem 1.15rem', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
                                        <h3 style={{ margin: 0, fontSize: '0.98rem', fontWeight: 700 }}>
                                            Riwayat Transaksi Laku {saleDateFilter ? `(${formatDate(saleDateFilter)})` : ''}
                                        </h3>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                                            <input
                                                type="text"
                                                className="form-input"
                                                style={{ ...inputStyle, width: '210px', height: '36px' }}
                                                placeholder="Cari barang / catatan..."
                                                value={saleSearch}
                                                onChange={e => setSaleSearch(e.target.value)}
                                            />
                                            <select
                                                className="form-select"
                                                style={{ width: 'auto', height: '36px', borderRadius: '8px', padding: '0 0.7rem', fontSize: '0.84rem' }}
                                                value={saleDateFilter}
                                                onChange={e => setSaleDateFilter(e.target.value)}
                                            >
                                                <option value="">Semua Tanggal</option>
                                                {dailySummary.map(d => (
                                                    <option key={d.date} value={d.date}>{formatDate(d.date)}</option>
                                                ))}
                                            </select>
                                        </div>
                                    </div>

                                    <ListPaginationTop
                                        totalItems={filteredSales.length}
                                        pageSize={pageSize}
                                        onPageSizeChange={setPageSize}
                                        currentPage={saleSafePage}
                                        onPageChange={setCurrentPage}
                                        itemLabel="transaksi"
                                    />

                                    <div className="table-wrap">
                                        <table className="data-table">
                                            <thead>
                                                <tr>
                                                    <th>Tanggal</th>
                                                    <th>Barang</th>
                                                    <th style={{ textAlign: 'right' }}>Qty</th>
                                                    <th style={{ textAlign: 'right' }}>Harga Satuan</th>
                                                    <th style={{ textAlign: 'right' }}>Total</th>
                                                    <th style={{ textAlign: 'center' }}>Metode</th>
                                                    <th>Catatan / Input Oleh</th>
                                                    <th style={{ textAlign: 'center' }}>Aksi</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {pagedSales.length === 0 ? (
                                                    <tr>
                                                        <td colSpan={8} style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-secondary)' }}>
                                                            Belum ada catatan penjualan pada filter ini.
                                                        </td>
                                                    </tr>
                                                ) : pagedSales.map(s => (
                                                    <tr key={s.id}>
                                                        <td style={{ whiteSpace: 'nowrap' }}>{formatDate(s.date)}</td>
                                                        <td><strong>{s.item_name || '-'}</strong></td>
                                                        <td style={{ textAlign: 'right', fontWeight: 600 }}>{s.qty} pcs</td>
                                                        <td style={{ textAlign: 'right' }}>{formatCurrency(s.unit_price)}</td>
                                                        <td style={{ textAlign: 'right', fontWeight: 700, color: '#10b981' }}>{formatCurrency(s.total_amount)}</td>
                                                        <td style={{ textAlign: 'center' }}>
                                                            <span style={{
                                                                fontSize: '0.73rem',
                                                                fontWeight: 700,
                                                                padding: '0.15rem 0.55rem',
                                                                borderRadius: '6px',
                                                                background: s.payment_method === 'cash' ? 'rgba(16,185,129,0.14)' : 'rgba(59,130,246,0.14)',
                                                                color: s.payment_method === 'cash' ? '#10b981' : '#3b82f6',
                                                            }}>
                                                                {s.payment_method === 'cash' ? 'Cash' : 'Transfer / QRIS'}
                                                            </span>
                                                        </td>
                                                        <td>
                                                            <div>{s.notes || '-'}</div>
                                                            {s.created_by && <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>oleh {s.created_by}</div>}
                                                        </td>
                                                        <td style={{ textAlign: 'center', whiteSpace: 'nowrap' }}>
                                                            {isActive ? (
                                                                <div style={{ display: 'inline-flex', gap: '0.35rem' }}>
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => openEditSaleModal(s)}
                                                                        style={{ background: 'transparent', border: '1px solid var(--border-color)', borderRadius: '6px', padding: '0.28rem 0.45rem', color: 'var(--text-primary)', cursor: 'pointer' }}
                                                                        title="Edit catatan laku"
                                                                    >
                                                                        <span className="material-icons-round" style={{ fontSize: '0.95rem', verticalAlign: 'middle' }}>edit</span>
                                                                    </button>
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => handleDeleteSale(s)}
                                                                        style={{ background: 'transparent', border: '1px solid rgba(239,68,68,0.35)', borderRadius: '6px', padding: '0.28rem 0.45rem', color: '#ef4444', cursor: 'pointer' }}
                                                                        title="Hapus catatan laku"
                                                                    >
                                                                        <span className="material-icons-round" style={{ fontSize: '0.95rem', verticalAlign: 'middle' }}>delete</span>
                                                                    </button>
                                                                </div>
                                                            ) : (
                                                                <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>Terkunci</span>
                                                            )}
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>

                                    <ListPaginationBottom
                                        totalItems={filteredSales.length}
                                        pageSize={pageSize}
                                        onPageSizeChange={setPageSize}
                                        currentPage={saleSafePage}
                                        onPageChange={setCurrentPage}
                                        itemLabel="transaksi"
                                    />
                                </div>
                            </div>
                        )}

                        {/* TAB 3: PENGELUARAN KHUSUS EVENT */}
                        {activeTab === 'expenses' && (
                            <div className="content-card full-width">
                                <div style={{ padding: '1rem 1.15rem', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
                                    <div>
                                        <h3 style={{ margin: 0, fontSize: '0.98rem', fontWeight: 700 }}>Pengeluaran Operasional Bazaar</h3>
                                        <p style={{ margin: '0.15rem 0 0', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                                            Contoh: plastik packing, konsumsi jaga toko, hanger, sewa tenda/lapak.
                                        </p>
                                    </div>
                                    {isActive && (
                                        <button type="button" className="btn-add" onClick={openAddExpenseModal} style={{ padding: '0.5rem 1rem' }}>
                                            <span className="material-icons-round" style={{ fontSize: '1.1rem' }}>add</span>
                                            Catat Pengeluaran
                                        </button>
                                    )}
                                </div>

                                <ListPaginationTop
                                    totalItems={expenses.length}
                                    pageSize={pageSize}
                                    onPageSizeChange={setPageSize}
                                    currentPage={expSafePage}
                                    onPageChange={setCurrentPage}
                                    itemLabel="pengeluaran"
                                />

                                <div className="table-wrap">
                                    <table className="data-table">
                                        <thead>
                                            <tr>
                                                <th>Tanggal</th>
                                                <th>Keterangan</th>
                                                <th style={{ textAlign: 'center' }}>Sumber</th>
                                                <th>Diinput Oleh</th>
                                                <th style={{ textAlign: 'right' }}>Nominal</th>
                                                <th style={{ textAlign: 'center' }}>Aksi</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {pagedExpenses.length === 0 ? (
                                                <tr>
                                                    <td colSpan={6} style={{ textAlign: 'center', padding: '2.5rem 1rem', color: 'var(--text-secondary)' }}>
                                                        Belum ada pengeluaran khusus event ini.
                                                    </td>
                                                </tr>
                                            ) : pagedExpenses.map(exp => (
                                                <tr key={exp.id}>
                                                    <td style={{ whiteSpace: 'nowrap' }}>{formatDate(exp.date)}</td>
                                                    <td>
                                                        <strong>{exp.description}</strong>
                                                        {exp.notes && <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>{exp.notes}</div>}
                                                    </td>
                                                    <td style={{ textAlign: 'center' }}>
                                                        <span style={{
                                                            fontSize: '0.73rem',
                                                            fontWeight: 700,
                                                            padding: '0.15rem 0.55rem',
                                                            borderRadius: '6px',
                                                            background: exp.source === 'cash' ? 'rgba(16,185,129,0.14)' : 'rgba(59,130,246,0.14)',
                                                            color: exp.source === 'cash' ? '#10b981' : '#3b82f6',
                                                        }}>
                                                            {exp.source === 'cash' ? 'Cash' : 'Transfer'}
                                                        </span>
                                                    </td>
                                                    <td style={{ color: 'var(--text-secondary)', fontSize: '0.82rem' }}>{exp.created_by || '-'}</td>
                                                    <td style={{ textAlign: 'right', fontWeight: 700, color: '#f87171' }}>{formatCurrency(exp.amount)}</td>
                                                    <td style={{ textAlign: 'center', whiteSpace: 'nowrap' }}>
                                                        {isActive ? (
                                                            <div style={{ display: 'inline-flex', gap: '0.35rem' }}>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => openEditExpenseModal(exp)}
                                                                    style={{ background: 'transparent', border: '1px solid var(--border-color)', borderRadius: '6px', padding: '0.28rem 0.45rem', color: 'var(--text-primary)', cursor: 'pointer' }}
                                                                    title="Edit pengeluaran"
                                                                >
                                                                    <span className="material-icons-round" style={{ fontSize: '0.95rem', verticalAlign: 'middle' }}>edit</span>
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleDeleteExpense(exp)}
                                                                    style={{ background: 'transparent', border: '1px solid rgba(239,68,68,0.35)', borderRadius: '6px', padding: '0.28rem 0.45rem', color: '#ef4444', cursor: 'pointer' }}
                                                                    title="Hapus pengeluaran"
                                                                >
                                                                    <span className="material-icons-round" style={{ fontSize: '0.95rem', verticalAlign: 'middle' }}>delete</span>
                                                                </button>
                                                            </div>
                                                        ) : (
                                                            <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>Terkunci</span>
                                                        )}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>

                                <ListPaginationBottom
                                    totalItems={expenses.length}
                                    pageSize={pageSize}
                                    onPageSizeChange={setPageSize}
                                    currentPage={expSafePage}
                                    onPageChange={setCurrentPage}
                                    itemLabel="pengeluaran"
                                />
                            </div>
                        )}
                    </>
                )}

                {/* MODAL: ITEM CREATE / EDIT */}
                {itemModal && (
                    <div style={modalOverlayStyle} onClick={() => setItemModal(null)}>
                        <div style={modalBoxStyle} onClick={e => e.stopPropagation()}>
                            <div style={{ padding: '1rem 1.25rem', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700 }}>
                                    {itemModal.mode === 'edit' ? 'Edit Barang Bazaar' : 'Tambah Barang Bazaar'}
                                </h3>
                                <button type="button" onClick={() => setItemModal(null)} style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer' }}>
                                    <span className="material-icons-round">close</span>
                                </button>
                            </div>
                            <form onSubmit={handleSaveItem} style={{ padding: '1.15rem 1.25rem', display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
                                <div>
                                    <label style={labelStyle}>Nama Barang *</label>
                                    <input
                                        type="text"
                                        required
                                        style={inputStyle}
                                        placeholder="Contoh: Kaos Gotten Reject / Celana Jersey"
                                        value={itForm.name}
                                        onChange={e => setItForm(f => ({ ...f, name: e.target.value }))}
                                    />
                                </div>
                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                                    <div>
                                        <label style={labelStyle}>Stok Awal (pcs) *</label>
                                        <input
                                            type="number"
                                            min="1"
                                            required
                                            style={inputStyle}
                                            value={itForm.initial_qty}
                                            onChange={e => setItForm(f => ({ ...f, initial_qty: e.target.value }))}
                                        />
                                    </div>
                                    <div>
                                        <label style={labelStyle}>Harga Jual Satuan (Rp) *</label>
                                        <input
                                            type="number"
                                            min="0"
                                            required
                                            style={inputStyle}
                                            value={itForm.price}
                                            onChange={e => setItForm(f => ({ ...f, price: e.target.value }))}
                                        />
                                    </div>
                                </div>
                                <div style={{ padding: '0.65rem 0.85rem', borderRadius: '8px', background: 'rgba(59,130,246,0.09)', border: '1px solid rgba(59,130,246,0.25)', fontSize: '0.83rem', display: 'flex', justifyContent: 'space-between' }}>
                                    <span style={{ color: 'var(--text-secondary)' }}>Potensi Omzet Otomatis:</span>
                                    <strong style={{ color: '#3b82f6' }}>
                                        {formatCurrency((parseInt(itForm.initial_qty, 10) || 0) * (parseInt(itForm.price, 10) || 0))}
                                    </strong>
                                </div>
                                <div>
                                    <label style={labelStyle}>Catatan (Opsional)</label>
                                    <input
                                        type="text"
                                        style={inputStyle}
                                        placeholder="Misal: Ukuran campur M-XL"
                                        value={itForm.notes}
                                        onChange={e => setItForm(f => ({ ...f, notes: e.target.value }))}
                                    />
                                </div>
                                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.25rem' }}>
                                    <button type="button" className="btn-secondary" onClick={() => setItemModal(null)} style={{ height: '38px', padding: '0 1rem', borderRadius: '8px' }}>Batal</button>
                                    <button type="submit" className="btn-add" disabled={saving}>{saving ? 'Menyimpan...' : 'Simpan Barang'}</button>
                                </div>
                            </form>
                        </div>
                    </div>
                )}

                {/* MODAL: QUICK + LAKU / EDIT SALE */}
                {saleModal && (
                    <div style={modalOverlayStyle} onClick={() => setSaleModal(null)}>
                        <div style={modalBoxStyle} onClick={e => e.stopPropagation()}>
                            <div style={{ padding: '1rem 1.25rem', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                <div>
                                    <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700 }}>
                                        {saleModal.mode === 'edit' ? 'Edit Catatan Penjualan' : 'Catat Barang Laku'}
                                    </h3>
                                    <p style={{ margin: '0.15rem 0 0', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                                        {saleModal.item?.name}
                                        {saleModal.mode === 'add' ? `  •  Sisa stok: ${saleModal.item?.remaining_qty ?? 0} pcs` : ''}
                                    </p>
                                </div>
                                <button type="button" onClick={() => setSaleModal(null)} style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer' }}>
                                    <span className="material-icons-round">close</span>
                                </button>
                            </div>
                            <form onSubmit={handleSaveSale} style={{ padding: '1.15rem 1.25rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                                    <div>
                                        <label style={labelStyle}>Tanggal Penjualan *</label>
                                        <input
                                            type="date"
                                            required
                                            style={inputStyle}
                                            value={saleForm.date}
                                            onChange={e => setSaleForm(f => ({ ...f, date: e.target.value }))}
                                        />
                                    </div>
                                    <div>
                                        <label style={labelStyle}>Qty Laku (pcs) *</label>
                                        <input
                                            type="number"
                                            min="1"
                                            required
                                            style={inputStyle}
                                            value={saleForm.qty}
                                            onChange={e => updateSaleQtyOrPrice(e.target.value, saleForm.unit_price)}
                                        />
                                    </div>
                                </div>
                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                                    <div>
                                        <label style={labelStyle}>Harga Satuan (Rp) *</label>
                                        <input
                                            type="number"
                                            min="0"
                                            required
                                            style={inputStyle}
                                            value={saleForm.unit_price}
                                            onChange={e => updateSaleQtyOrPrice(saleForm.qty, e.target.value)}
                                        />
                                    </div>
                                    <div>
                                        <label style={labelStyle}>Total Diterima (Rp) *</label>
                                        <input
                                            type="number"
                                            min="0"
                                            required
                                            style={{ ...inputStyle, fontWeight: 700, color: '#10b981' }}
                                            value={saleForm.total_amount}
                                            onChange={e => setSaleForm(f => ({ ...f, total_amount: e.target.value, customTotal: true }))}
                                        />
                                    </div>
                                </div>
                                <div>
                                    <label style={labelStyle}>Metode Pembayaran *</label>
                                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.6rem' }}>
                                        {[
                                            { val: 'cash', label: 'Cash / Tunai', icon: 'payments', color: '#10b981' },
                                            { val: 'transfer', label: 'Transfer / QRIS', icon: 'qr_code_2', color: '#3b82f6' },
                                        ].map(opt => {
                                            const active = saleForm.payment_method === opt.val;
                                            return (
                                                <button
                                                    key={opt.val}
                                                    type="button"
                                                    onClick={() => setSaleForm(f => ({ ...f, payment_method: opt.val }))}
                                                    style={{
                                                        height: '40px',
                                                        borderRadius: '8px',
                                                        border: `1.5px solid ${active ? opt.color : 'var(--border-color)'}`,
                                                        background: active ? `${opt.color}1a` : 'var(--bg-secondary)',
                                                        color: active ? opt.color : 'var(--text-primary)',
                                                        fontWeight: 700,
                                                        fontSize: '0.84rem',
                                                        cursor: 'pointer',
                                                        display: 'flex',
                                                        alignItems: 'center',
                                                        justifyContent: 'center',
                                                        gap: '0.4rem',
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
                                    <label style={labelStyle}>Catatan (Opsional)</label>
                                    <input
                                        type="text"
                                        style={inputStyle}
                                        placeholder="Contoh: Pembeli sore / diskon paket"
                                        value={saleForm.notes}
                                        onChange={e => setSaleForm(f => ({ ...f, notes: e.target.value }))}
                                    />
                                </div>
                                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.25rem' }}>
                                    <button type="button" className="btn-secondary" onClick={() => setSaleModal(null)} style={{ height: '38px', padding: '0 1rem', borderRadius: '8px' }}>Batal</button>
                                    <button type="submit" className="btn-add" disabled={saving}>{saving ? 'Menyimpan...' : 'Simpan Penjualan'}</button>
                                </div>
                            </form>
                        </div>
                    </div>
                )}

                {/* MODAL: EXPENSE CREATE / EDIT */}
                {expenseModal && (
                    <div style={modalOverlayStyle} onClick={() => setExpenseModal(null)}>
                        <div style={modalBoxStyle} onClick={e => e.stopPropagation()}>
                            <div style={{ padding: '1rem 1.25rem', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700 }}>
                                    {expenseModal.mode === 'edit' ? 'Edit Pengeluaran Event' : 'Catat Pengeluaran Event'}
                                </h3>
                                <button type="button" onClick={() => setExpenseModal(null)} style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer' }}>
                                    <span className="material-icons-round">close</span>
                                </button>
                            </div>
                            <form onSubmit={handleSaveExpense} style={{ padding: '1.15rem 1.25rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                                    <div>
                                        <label style={labelStyle}>Tanggal *</label>
                                        <input
                                            type="date"
                                            required
                                            style={inputStyle}
                                            value={expForm.date}
                                            onChange={e => setExpForm(f => ({ ...f, date: e.target.value }))}
                                        />
                                    </div>
                                    <div>
                                        <label style={labelStyle}>Nominal (Rp) *</label>
                                        <input
                                            type="number"
                                            min="1"
                                            required
                                            style={inputStyle}
                                            value={expForm.amount}
                                            onChange={e => setExpForm(f => ({ ...f, amount: e.target.value }))}
                                        />
                                    </div>
                                </div>
                                <div>
                                    <label style={labelStyle}>Keterangan Pengeluaran *</label>
                                    <input
                                        type="text"
                                        required
                                        style={inputStyle}
                                        placeholder="Contoh: Plastik packing & konsumsi jaga"
                                        value={expForm.description}
                                        onChange={e => setExpForm(f => ({ ...f, description: e.target.value }))}
                                    />
                                </div>
                                <div>
                                    <label style={labelStyle}>Sumber Dana</label>
                                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.6rem' }}>
                                        {[
                                            { val: 'cash', label: 'Cash Laci Bazaar', color: '#10b981' },
                                            { val: 'transfer', label: 'Transfer / Rekening', color: '#3b82f6' },
                                        ].map(opt => {
                                            const active = expForm.source === opt.val;
                                            return (
                                                <button
                                                    key={opt.val}
                                                    type="button"
                                                    onClick={() => setExpForm(f => ({ ...f, source: opt.val }))}
                                                    style={{
                                                        height: '38px',
                                                        borderRadius: '8px',
                                                        border: `1.5px solid ${active ? opt.color : 'var(--border-color)'}`,
                                                        background: active ? `${opt.color}1a` : 'var(--bg-secondary)',
                                                        color: active ? opt.color : 'var(--text-primary)',
                                                        fontWeight: 700,
                                                        fontSize: '0.83rem',
                                                        cursor: 'pointer',
                                                    }}
                                                >
                                                    {opt.label}
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>
                                <div>
                                    <label style={labelStyle}>Catatan Tambahan (Opsional)</label>
                                    <input
                                        type="text"
                                        style={inputStyle}
                                        value={expForm.notes}
                                        onChange={e => setExpForm(f => ({ ...f, notes: e.target.value }))}
                                    />
                                </div>
                                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.25rem' }}>
                                    <button type="button" className="btn-secondary" onClick={() => setExpenseModal(null)} style={{ height: '38px', padding: '0 1rem', borderRadius: '8px' }}>Batal</button>
                                    <button type="submit" className="btn-add" disabled={saving}>{saving ? 'Menyimpan...' : 'Simpan Pengeluaran'}</button>
                                </div>
                            </form>
                        </div>
                    </div>
                )}

                {/* MODAL: SETTLE / CLOSE EVENT (SUPERADMIN) */}
                {settleModal && currentEvent && (
                    <div style={modalOverlayStyle} onClick={() => setSettleModal(false)}>
                        <div style={{ ...modalBoxStyle, maxWidth: '560px' }} onClick={e => e.stopPropagation()}>
                            <div style={{ padding: '1rem 1.25rem', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700 }}>
                                    {currentEvent.status === 'active' ? 'Selesaikan Event Bazaar' : 'Edit Setoran / Penutupan Event'}
                                </h3>
                                <button type="button" onClick={() => setSettleModal(false)} style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer' }}>
                                    <span className="material-icons-round">close</span>
                                </button>
                            </div>
                            <form onSubmit={handleSettleEvent} style={{ padding: '1.15rem 1.25rem', display: 'flex', flexDirection: 'column', gap: '0.95rem' }}>
                                <div style={{ padding: '0.85rem', borderRadius: '10px', background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', fontSize: '0.83rem', display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                        <span>Total Omzet Terjual ({summary.totalSoldQty || 0} pcs)</span>
                                        <strong>{formatCurrency(summary.totalSales)}</strong>
                                    </div>
                                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                        <span>Pengeluaran Event</span>
                                        <strong style={{ color: '#f87171' }}>- {formatCurrency(summary.totalExpenses)}</strong>
                                    </div>
                                    <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: '0.35rem', display: 'flex', justifyContent: 'space-between', fontSize: '0.92rem' }}>
                                        <strong>Hasil Bersih Event</strong>
                                        <strong style={{ color: netProfit > 0 ? '#10b981' : '#ef4444' }}>{formatCurrency(netProfit)}</strong>
                                    </div>
                                </div>

                                <div>
                                    <label style={labelStyle}>Pilih Perlakuan Hasil Event</label>
                                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.6rem' }}>
                                        <button
                                            type="button"
                                            disabled={netProfit <= 0}
                                            onClick={() => setSettleForm(f => ({ ...f, mode: 'cash_bank' }))}
                                            style={{
                                                padding: '0.65rem',
                                                borderRadius: '8px',
                                                border: `1.5px solid ${settleForm.mode === 'cash_bank' ? '#10b981' : 'var(--border-color)'}`,
                                                background: settleForm.mode === 'cash_bank' ? 'rgba(16,185,129,0.12)' : 'var(--bg-secondary)',
                                                color: netProfit <= 0 ? 'var(--text-muted)' : (settleForm.mode === 'cash_bank' ? '#10b981' : 'var(--text-primary)'),
                                                fontWeight: 700,
                                                fontSize: '0.81rem',
                                                cursor: netProfit <= 0 ? 'not-allowed' : 'pointer',
                                                textAlign: 'left',
                                            }}
                                        >
                                            <div>Masuk Saldo Cash / Bank</div>
                                            <div style={{ fontWeight: 400, fontSize: '0.72rem', opacity: 0.85, marginTop: '2px' }}>
                                                {netProfit > 0 ? 'Tambah saldo perusahaan di menu Biaya' : 'Hasil bersih ≤ Rp 0'}
                                            </div>
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setSettleForm(f => ({ ...f, mode: 'outside' }))}
                                            style={{
                                                padding: '0.65rem',
                                                borderRadius: '8px',
                                                border: `1.5px solid ${settleForm.mode === 'outside' ? '#6366f1' : 'var(--border-color)'}`,
                                                background: settleForm.mode === 'outside' ? 'rgba(99,102,241,0.12)' : 'var(--bg-secondary)',
                                                color: settleForm.mode === 'outside' ? '#818cf8' : 'var(--text-primary)',
                                                fontWeight: 700,
                                                fontSize: '0.81rem',
                                                cursor: 'pointer',
                                                textAlign: 'left',
                                            }}
                                        >
                                            <div>Tutup Di Luar Kas</div>
                                            <div style={{ fontWeight: 400, fontSize: '0.72rem', opacity: 0.85, marginTop: '2px' }}>
                                                Saldo Cash/Bank tidak berubah
                                            </div>
                                        </button>
                                    </div>
                                </div>

                                <div>
                                    <label style={labelStyle}>Tanggal Penutupan / Setor *</label>
                                    <input
                                        type="date"
                                        required
                                        style={inputStyle}
                                        value={settleForm.date}
                                        onChange={e => setSettleForm(f => ({ ...f, date: e.target.value }))}
                                    />
                                    {settleForm.mode === 'cash_bank' && detail?.startingDate && (
                                        <div style={{ fontSize: '0.73rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
                                            Tanggal mulai saldo aktif: {detail.startingDate}
                                        </div>
                                    )}
                                </div>

                                {settleForm.mode === 'cash_bank' && (
                                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                                        <div>
                                            <label style={labelStyle}>Masuk ke Cash / Tunai (Rp)</label>
                                            <input
                                                type="number"
                                                min="0"
                                                style={inputStyle}
                                                value={settleForm.cash_amount}
                                                onChange={e => setSettleForm(f => ({ ...f, cash_amount: e.target.value }))}
                                            />
                                        </div>
                                        <div>
                                            <label style={labelStyle}>Masuk ke Bank (Rp)</label>
                                            <input
                                                type="number"
                                                min="0"
                                                style={inputStyle}
                                                value={settleForm.bank_amount}
                                                onChange={e => setSettleForm(f => ({ ...f, bank_amount: e.target.value }))}
                                            />
                                        </div>
                                    </div>
                                )}

                                <div>
                                    <label style={labelStyle}>
                                        {settleForm.mode === 'outside' ? 'Catatan Penutupan (Wajib) *' : 'Catatan Setoran (Opsional)'}
                                    </label>
                                    <input
                                        type="text"
                                        required={settleForm.mode === 'outside'}
                                        style={inputStyle}
                                        placeholder={settleForm.mode === 'outside' ? 'Contoh: Dibagikan untuk THR tim / disimpan terpisah oleh Owner' : 'Contoh: Setoran hasil bersih bazaar ke rekening operasional'}
                                        value={settleForm.note}
                                        onChange={e => setSettleForm(f => ({ ...f, note: e.target.value }))}
                                    />
                                </div>

                                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.25rem' }}>
                                    <button type="button" className="btn-secondary" onClick={() => setSettleModal(false)} style={{ height: '38px', padding: '0 1rem', borderRadius: '8px' }}>Batal</button>
                                    <button type="submit" className="btn-add" disabled={saving} style={{ background: 'linear-gradient(135deg, #10b981, #059669)' }}>
                                        {saving ? 'Memproses...' : (settleForm.mode === 'cash_bank' ? 'Simpan & Setor ke Saldo' : 'Tutup Event')}
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                )}

                {/* MODAL: EVENT CREATE / EDIT */}
                {eventModal && (
                    <div style={modalOverlayStyle} onClick={() => setEventModal(null)}>
                        <div style={modalBoxStyle} onClick={e => e.stopPropagation()}>
                            <div style={{ padding: '1rem 1.25rem', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700 }}>
                                    {eventModal.mode === 'edit' ? 'Edit Info Event' : 'Buat Event Bazaar Baru'}
                                </h3>
                                <button type="button" onClick={() => setEventModal(null)} style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer' }}>
                                    <span className="material-icons-round">close</span>
                                </button>
                            </div>
                            <form onSubmit={handleSaveEvent} style={{ padding: '1.15rem 1.25rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                                <div>
                                    <label style={labelStyle}>Nama Event *</label>
                                    <input
                                        type="text"
                                        required
                                        style={inputStyle}
                                        placeholder="Contoh: Bazaar Ramadhan 2026"
                                        value={evForm.name}
                                        onChange={e => setEvForm(f => ({ ...f, name: e.target.value }))}
                                    />
                                </div>
                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                                    <div>
                                        <label style={labelStyle}>Tanggal Mulai</label>
                                        <input type="date" style={inputStyle} value={evForm.start_date} onChange={e => setEvForm(f => ({ ...f, start_date: e.target.value }))} />
                                    </div>
                                    <div>
                                        <label style={labelStyle}>Tanggal Selesai</label>
                                        <input type="date" style={inputStyle} value={evForm.end_date} onChange={e => setEvForm(f => ({ ...f, end_date: e.target.value }))} />
                                    </div>
                                </div>
                                <div>
                                    <label style={labelStyle}>Lokasi / Tempat</label>
                                    <input type="text" style={inputStyle} placeholder="Contoh: Toko Gotten / Stand Alun-Alun" value={evForm.location} onChange={e => setEvForm(f => ({ ...f, location: e.target.value }))} />
                                </div>
                                <div>
                                    <label style={labelStyle}>Catatan Event</label>
                                    <input type="text" style={inputStyle} value={evForm.notes} onChange={e => setEvForm(f => ({ ...f, notes: e.target.value }))} />
                                </div>
                                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.25rem' }}>
                                    <button type="button" className="btn-secondary" onClick={() => setEventModal(null)} style={{ height: '38px', padding: '0 1rem', borderRadius: '8px' }}>Batal</button>
                                    <button type="submit" className="btn-add" disabled={saving}>{saving ? 'Menyimpan...' : 'Simpan Event'}</button>
                                </div>
                            </form>
                        </div>
                    </div>
                )}
            </div>
        );
    }

    // ── RENDER EVENT LIST VIEW ──
    return (
        <div className="page-content">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '1rem' }}>
                <div>
                    <h2 style={{ fontSize: '1.35rem', fontWeight: 700, margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--text-primary)' }}>
                        <span className="material-icons-round" style={{ color: '#f59e0b', fontSize: '1.6rem' }}>storefront</span>
                        Bazaar &amp; Event
                    </h2>
                    <p style={{ margin: '0.25rem 0 0', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                        Catat stok barang reject/cuci gudang, update penjualan harian (+ Laku), pengeluaran bazaar, hingga setoran hasil ke Cash / Bank.
                    </p>
                </div>

                {isSuperadmin && (
                    <button type="button" className="btn-add" onClick={openAddEventModal} style={{ padding: '0.55rem 1.15rem' }}>
                        <span className="material-icons-round" style={{ fontSize: '1.15rem' }}>add</span>
                        Buat Event Baru
                    </button>
                )}
            </div>

            {loadingList ? (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', gap: '1.15rem' }}>
                    {[1, 2].map(i => <div key={i} className="skeleton" style={{ height: 220, borderRadius: '12px' }} />)}
                </div>
            ) : events.length === 0 ? (
                <div style={{ padding: '3.5rem 1.5rem', textAlign: 'center', background: 'var(--bg-card)', borderRadius: '12px', border: '1px dashed var(--border-color)' }}>
                    <span className="material-icons-round" style={{ fontSize: '3.2rem', color: 'var(--text-secondary)', marginBottom: '0.5rem' }}>storefront</span>
                    <h3 style={{ margin: '0 0 0.35rem', fontSize: '1.08rem', fontWeight: 700 }}>Belum ada Event Bazaar</h3>
                    <p style={{ color: 'var(--text-secondary)', fontSize: '0.86rem', maxWidth: '460px', margin: '0 auto 1.2rem' }}>
                        {isSuperadmin
                            ? 'Klik "Buat Event Baru" untuk memulai event seperti Bazaar Ramadhan, Cuci Gudang, atau Garage Sale.'
                            : 'Belum ada event bazaar yang dibuat oleh Superadmin.'}
                    </p>
                    {isSuperadmin && (
                        <button type="button" className="btn-add" onClick={openAddEventModal} style={{ margin: '0 auto' }}>
                            <span className="material-icons-round" style={{ fontSize: '1.1rem' }}>add</span>
                            Buat Event Baru
                        </button>
                    )}
                </div>
            ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(350px, 1fr))', gap: '1.15rem' }}>
                    {events.map(ev => {
                        const s = ev.summary || {};
                        const stMeta = getStatusMeta(ev.status);
                        const soldPct = s.totalInitialQty > 0 ? Math.min(100, Math.round((s.totalSoldQty / s.totalInitialQty) * 100)) : 0;

                        return (
                            <div
                                key={ev.id}
                                onClick={() => setSelectedEventId(ev.id)}
                                style={{
                                    background: 'var(--bg-card)',
                                    border: '1px solid var(--border-color)',
                                    borderRadius: '12px',
                                    padding: '1.15rem',
                                    cursor: 'pointer',
                                    display: 'flex',
                                    flexDirection: 'column',
                                    justifyContent: 'space-between',
                                    gap: '0.85rem',
                                    boxShadow: '0 4px 14px rgba(0,0,0,0.08)',
                                }}
                            >
                                <div>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem', marginBottom: '0.55rem' }}>
                                        <span style={{
                                            fontSize: '0.72rem',
                                            fontWeight: 700,
                                            padding: '0.18rem 0.55rem',
                                            borderRadius: '999px',
                                            background: stMeta.bg,
                                            color: stMeta.color,
                                            border: `1px solid ${stMeta.border}`,
                                        }}>
                                            {stMeta.label}
                                        </span>

                                        {isSuperadmin && (
                                            <div style={{ display: 'flex', gap: '0.3rem' }}>
                                                <button
                                                    type="button"
                                                    onClick={(e) => openEditEventModal(ev, e)}
                                                    style={{ background: 'transparent', border: '1px solid var(--border-color)', borderRadius: '6px', padding: '0.25rem 0.4rem', color: 'var(--text-primary)', cursor: 'pointer' }}
                                                    title="Edit Event"
                                                >
                                                    <span className="material-icons-round" style={{ fontSize: '0.95rem', verticalAlign: 'middle' }}>edit</span>
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={(e) => handleDeleteEvent(ev, e)}
                                                    style={{ background: 'transparent', border: '1px solid rgba(239,68,68,0.35)', borderRadius: '6px', padding: '0.25rem 0.4rem', color: '#ef4444', cursor: 'pointer' }}
                                                    title="Hapus Event"
                                                >
                                                    <span className="material-icons-round" style={{ fontSize: '0.95rem', verticalAlign: 'middle' }}>delete</span>
                                                </button>
                                            </div>
                                        )}
                                    </div>

                                    <h3 style={{ margin: '0 0 0.2rem', fontSize: '1.08rem', fontWeight: 700, color: 'var(--text-primary)' }}>{ev.name}</h3>
                                    <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                                        {ev.start_date ? formatDate(ev.start_date) : '-'}
                                        {ev.end_date ? ` s/d ${formatDate(ev.end_date)}` : ''}
                                        {ev.location ? `  •  ${ev.location}` : ''}
                                    </div>
                                </div>

                                <div>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', marginBottom: '0.3rem', color: 'var(--text-secondary)' }}>
                                        <span>Terjual: <strong>{s.totalSoldQty || 0}</strong> / {s.totalInitialQty || 0} pcs</span>
                                        <span>{soldPct}%</span>
                                    </div>
                                    <div style={{ height: '6px', borderRadius: '999px', background: 'var(--bg-secondary)', overflow: 'hidden' }}>
                                        <div style={{ width: `${soldPct}%`, height: '100%', background: '#10b981' }} />
                                    </div>
                                </div>

                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem', fontSize: '0.8rem', background: 'var(--bg-secondary)', padding: '0.65rem 0.75rem', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
                                    <div>
                                        <span style={{ color: 'var(--text-secondary)', display: 'block', fontSize: '0.72rem' }}>Omzet Terjual</span>
                                        <strong style={{ color: '#3b82f6' }}>{formatCurrency(s.totalSales)}</strong>
                                    </div>
                                    <div style={{ textAlign: 'right' }}>
                                        <span style={{ color: 'var(--text-secondary)', display: 'block', fontSize: '0.72rem' }}>Hasil Bersih</span>
                                        <strong style={{ color: (s.netProfit || 0) >= 0 ? '#10b981' : '#ef4444' }}>{formatCurrency(s.netProfit)}</strong>
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            {/* MODAL: EVENT CREATE / EDIT IN LIST VIEW */}
            {eventModal && (
                <div style={modalOverlayStyle} onClick={() => setEventModal(null)}>
                    <div style={modalBoxStyle} onClick={e => e.stopPropagation()}>
                        <div style={{ padding: '1rem 1.25rem', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700 }}>
                                {eventModal.mode === 'edit' ? 'Edit Info Event' : 'Buat Event Bazaar Baru'}
                            </h3>
                            <button type="button" onClick={() => setEventModal(null)} style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer' }}>
                                <span className="material-icons-round">close</span>
                            </button>
                        </div>
                        <form onSubmit={handleSaveEvent} style={{ padding: '1.15rem 1.25rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                            <div>
                                <label style={labelStyle}>Nama Event *</label>
                                <input
                                    type="text"
                                    required
                                    style={inputStyle}
                                    placeholder="Contoh: Bazaar Ramadhan 2026"
                                    value={evForm.name}
                                    onChange={e => setEvForm(f => ({ ...f, name: e.target.value }))}
                                />
                            </div>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                                <div>
                                    <label style={labelStyle}>Tanggal Mulai</label>
                                    <input type="date" style={inputStyle} value={evForm.start_date} onChange={e => setEvForm(f => ({ ...f, start_date: e.target.value }))} />
                                </div>
                                <div>
                                    <label style={labelStyle}>Tanggal Selesai</label>
                                    <input type="date" style={inputStyle} value={evForm.end_date} onChange={e => setEvForm(f => ({ ...f, end_date: e.target.value }))} />
                                </div>
                            </div>
                            <div>
                                <label style={labelStyle}>Lokasi / Tempat</label>
                                <input type="text" style={inputStyle} placeholder="Contoh: Toko Gotten / Stand Alun-Alun" value={evForm.location} onChange={e => setEvForm(f => ({ ...f, location: e.target.value }))} />
                            </div>
                            <div>
                                <label style={labelStyle}>Catatan Event</label>
                                <input type="text" style={inputStyle} value={evForm.notes} onChange={e => setEvForm(f => ({ ...f, notes: e.target.value }))} />
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.25rem' }}>
                                <button type="button" className="btn-secondary" onClick={() => setEventModal(null)} style={{ height: '38px', padding: '0 1rem', borderRadius: '8px' }}>Batal</button>
                                <button type="submit" className="btn-add" disabled={saving}>{saving ? 'Menyimpan...' : 'Simpan Event'}</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}
