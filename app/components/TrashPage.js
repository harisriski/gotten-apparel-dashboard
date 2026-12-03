'use client';

import { useEffect, useState } from 'react';
import { useDialog } from './DialogProvider';
import { paginateList, ListPaginationTop, ListPaginationBottom } from './ListPagination';

function formatCurrency(num) {
    if (!num && num !== 0) return 'Rp 0';
    return 'Rp ' + Number(num).toLocaleString('id-ID');
}

function formatIndoDateTime(dateStr) {
    if (!dateStr) return '-';
    try {
        // Konversi string SQLite UTC (misal: "2026-11-22 16:47:26") ke objek Date UTC agar dikonversi presisi ke WIB
        let parsedStr = dateStr;
        if (typeof dateStr === 'string' && !dateStr.includes('Z') && !dateStr.includes('+')) {
            parsedStr = dateStr.replace(' ', 'T') + 'Z';
        }
        const d = new Date(parsedStr);
        if (isNaN(d.getTime())) return dateStr;
        return d.toLocaleDateString('id-ID', {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        }) + ' WIB';
    } catch {
        return dateStr;
    }
}

export default function TrashPage({ isSuperadmin = false }) {
    const { confirmDialog, alertDialog } = useDialog();
    const [trashItems, setTrashItems] = useState([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState('');
    const [pageSize, setPageSize] = useState('25');
    const [currentPage, setCurrentPage] = useState(1);
    const [detailModal, setDetailModal] = useState(null);
    const [actionLoading, setActionLoading] = useState(false);

    function fetchTrash() {
        setLoading(true);
        const params = new URLSearchParams();
        if (search) params.set('search', search);

        fetch(`/api/trash?${params.toString()}`)
            .then(r => r.json())
            .then(data => {
                if (data && data.items) {
                    setTrashItems(data.items);
                } else if (Array.isArray(data)) {
                    setTrashItems(data);
                } else {
                    setTrashItems([]);
                }
                setLoading(false);
            })
            .catch(err => {
                console.error('Fetch trash error:', err);
                setTrashItems([]);
                setLoading(false);
            });
    }

    useEffect(() => {
        fetchTrash();
    }, [search]);

    useEffect(() => {
        setCurrentPage(1);
    }, [search, pageSize]);

    async function handleRestore(id, customerName) {
        const ok = await confirmDialog({
            title: 'Pulihkan Pesanan?',
            message: `Pesanan "${id}" (${customerName}) akan dipulihkan kembali ke daftar pesanan aktif beserta Work Order dan transaksinya.`,
            variant: 'success',
            icon: 'restore',
            confirmText: 'Ya, Pulihkan',
            cancelText: 'Batal',
        });
        if (!ok) return;

        setActionLoading(true);
        try {
            const res = await fetch('/api/trash', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'restore', id })
            });
            if (res.ok) {
                if (detailModal?.id === id) setDetailModal(null);
                fetchTrash();
            } else {
                const err = await res.json();
                await alertDialog({ title: 'Gagal Memulihkan', message: err.error || 'Gagal memulihkan pesanan.', variant: 'danger', icon: 'error_outline' });
            }
        } catch (err) {
            console.error('Restore error:', err);
            await alertDialog({ title: 'Kesalahan', message: 'Terjadi kesalahan saat memulihkan pesanan.', variant: 'danger', icon: 'error_outline' });
        }
        setActionLoading(false);
    }

    async function handleRestoreAll() {
        if (trashItems.length === 0) return;
        const ok = await confirmDialog({
            title: 'Pulihkan Semua Pesanan?',
            message: `Seluruh (${trashItems.length}) pesanan di tempat sampah akan dipulihkan kembali ke daftar pesanan aktif.`,
            variant: 'success',
            icon: 'restore',
            confirmText: 'Ya, Pulihkan Semua',
            cancelText: 'Batal',
        });
        if (!ok) return;

        setActionLoading(true);
        try {
            const res = await fetch('/api/trash', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'restore_all' })
            });
            if (res.ok) {
                setDetailModal(null);
                fetchTrash();
            } else {
                const err = await res.json();
                await alertDialog({ title: 'Gagal Memulihkan', message: err.error || 'Gagal memulihkan semua pesanan.', variant: 'danger', icon: 'error_outline' });
            }
        } catch (err) {
            console.error('Restore all error:', err);
            await alertDialog({ title: 'Kesalahan', message: 'Terjadi kesalahan saat memulihkan semua pesanan.', variant: 'danger', icon: 'error_outline' });
        }
        setActionLoading(false);
    }

    async function handleDestroy(id, customerName) {
        const ok = await confirmDialog({
            title: 'Hapus Permanen Pesanan?',
            message: `Pesanan "${id}" (${customerName}) akan dihapus seutuhnya beserta Work Order, file desain, dan transaksi terkait.`,
            note: 'PERINGATAN: Tindakan ini tidak dapat dibatalkan dan data tidak dapat dipulihkan lagi.',
            variant: 'danger',
            icon: 'delete_forever',
            confirmText: 'Ya, Hapus Permanen',
            cancelText: 'Batal',
        });
        if (!ok) return;

        setActionLoading(true);
        try {
            const res = await fetch('/api/trash', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'destroy', id })
            });
            if (res.ok) {
                if (detailModal?.id === id) setDetailModal(null);
                fetchTrash();
            } else {
                const err = await res.json();
                await alertDialog({ title: 'Gagal Menghapus', message: err.error || 'Gagal menghapus permanen.', variant: 'danger', icon: 'error_outline' });
            }
        } catch (err) {
            console.error('Destroy error:', err);
            await alertDialog({ title: 'Kesalahan', message: 'Terjadi kesalahan saat menghapus permanen.', variant: 'danger', icon: 'error_outline' });
        }
        setActionLoading(false);
    }

    async function handleDestroyAll() {
        if (trashItems.length === 0) return;
        const ok = await confirmDialog({
            title: 'Kosongkan Tempat Sampah?',
            message: `Seluruh (${trashItems.length}) pesanan di tempat sampah akan dihapus permanen beserta Work Order, file desain, dan transaksi terkait.`,
            note: 'PERINGATAN KERAS: Seluruh data tidak akan dapat dipulihkan lagi.',
            variant: 'danger',
            icon: 'delete_forever',
            confirmText: 'Ya, Kosongkan Semua',
            cancelText: 'Batal',
        });
        if (!ok) return;

        setActionLoading(true);
        try {
            const res = await fetch('/api/trash', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'destroy_all' })
            });
            if (res.ok) {
                setDetailModal(null);
                fetchTrash();
            } else {
                const err = await res.json();
                await alertDialog({ title: 'Gagal Mengosongkan', message: err.error || 'Gagal mengosongkan tempat sampah.', variant: 'danger', icon: 'error_outline' });
            }
        } catch (err) {
            console.error('Destroy all error:', err);
            await alertDialog({ title: 'Kesalahan', message: 'Terjadi kesalahan saat mengosongkan tempat sampah.', variant: 'danger', icon: 'error_outline' });
        }
        setActionLoading(false);
    }

    // Totals
    const totalPotentialValue = trashItems.reduce((sum, item) => sum + (Number(item.price) || 0), 0);
    const totalQty = trashItems.reduce((sum, item) => sum + (Number(item.qty) || 0), 0);
    const { safePage, pagedItems: pagedTrashItems } = paginateList(trashItems, currentPage, pageSize);

    return (
        <div className="page-content" style={{ paddingBottom: '3rem' }}>
            {/* ── HEADER HALAMAN ── */}
            <div style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '1rem',
                marginBottom: '1.25rem'
            }}>
                <div>
                    <h1 style={{
                        fontSize: '1.45rem',
                        fontWeight: 800,
                        color: 'var(--text-primary)',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.5rem',
                        margin: 0
                    }}>
                        <span className="material-icons-round" style={{ fontSize: '1.65rem', color: '#ef4444' }}>
                            auto_delete
                        </span>
                        Tempat Sampah (Recycle Bin)
                    </h1>
                    <p style={{
                        margin: '0.25rem 0 0 0',
                        fontSize: '0.85rem',
                        color: 'var(--text-secondary)'
                    }}>
                        Kelola pesanan yang telah dihapus sementara. Anda dapat memulihkan (*restore*) ke antrean aktif atau menghapus permanen.
                    </p>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                    {isSuperadmin && trashItems.length > 0 && (
                        <>
                            <button
                                onClick={handleRestoreAll}
                                disabled={actionLoading}
                                className="btn-secondary"
                                style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '0.4rem',
                                    padding: '0.55rem 0.95rem',
                                    borderRadius: '8px',
                                    fontWeight: 600,
                                    fontSize: '0.85rem',
                                    color: 'var(--accent-primary)',
                                    borderColor: 'rgba(16, 185, 129, 0.3)'
                                }}
                                title="Pulihkan semua pesanan di tempat sampah"
                            >
                                <span className="material-icons-round" style={{ fontSize: '1.1rem' }}>restore</span>
                                Pulihkan Semua
                            </button>

                            <button
                                onClick={handleDestroyAll}
                                disabled={actionLoading}
                                style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '0.4rem',
                                    padding: '0.55rem 0.95rem',
                                    borderRadius: '8px',
                                    fontWeight: 600,
                                    fontSize: '0.85rem',
                                    background: '#fee2e2',
                                    color: '#dc2626',
                                    border: '1px solid #fecaca',
                                    cursor: 'pointer'
                                }}
                                title="Hapus permanen seluruh pesanan di tempat sampah"
                            >
                                <span className="material-icons-round" style={{ fontSize: '1.1rem' }}>delete_forever</span>
                                Kosongkan Sampah
                            </button>
                        </>
                    )}
                </div>
            </div>

            {/* ── SEARCH BAR ── */}
            <div style={{
                background: 'var(--bg-card)',
                borderRadius: '12px',
                border: '1px solid var(--border-color)',
                padding: '0.85rem 1.15rem',
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: '0.75rem',
                boxShadow: '0 2px 6px rgba(0,0,0,0.03)',
                marginBottom: '1.25rem'
            }}>
                <div style={{ position: 'relative', flex: '1 1 240px', minWidth: '200px' }}>
                    <input
                        type="text"
                        value={search}
                        onChange={e => setSearch(e.target.value)}
                        placeholder="Cari ID pesanan, nama pemesan, tim, atau produk..."
                        className="form-input"
                        style={{
                            height: '38px',
                            paddingLeft: '2.25rem',
                            paddingRight: '0.75rem',
                            fontSize: '0.875rem',
                            width: '100%',
                            borderRadius: '8px',
                            background: 'var(--bg-secondary)',
                            color: 'var(--text-primary)',
                            border: '1px solid var(--border-color)',
                            boxSizing: 'border-box'
                        }}
                    />
                    <span className="material-icons-round" style={{
                        position: 'absolute',
                        left: '0.75rem',
                        top: '50%',
                        transform: 'translateY(-50%)',
                        fontSize: '1.15rem',
                        color: 'var(--text-secondary)'
                    }}>
                        search
                    </span>
                </div>

                {search && (
                    <button
                        type="button"
                        onClick={() => setSearch('')}
                        style={{
                            height: '38px',
                            background: 'rgba(239, 68, 68, 0.1)',
                            color: '#ef4444',
                            border: '1px solid rgba(239, 68, 68, 0.25)',
                            padding: '0.35rem 0.85rem',
                            borderRadius: '8px',
                            fontSize: '0.82rem',
                            fontWeight: 600,
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.35rem',
                        }}
                        title="Bersihkan pencarian"
                    >
                        <span className="material-icons-round" style={{ fontSize: '1.05rem' }}>restart_alt</span>
                        Reset
                    </button>
                )}
            </div>

            {/* ── TABEL PESANAN TERHAPUS ── */}
            <div className="content-card full-width" style={{ padding: 0, overflow: 'hidden' }}>
                <ListPaginationTop
                    totalItems={trashItems.length}
                    pageSize={pageSize}
                    onPageSizeChange={setPageSize}
                    currentPage={safePage}
                    onPageChange={setCurrentPage}
                    itemLabel="pesanan terhapus"
                />
                <div className="table-responsive">
                    <table className="data-table">
                        <thead>
                            <tr>
                                <th style={{ width: '13%' }}>ID Pesanan</th>
                                <th style={{ width: '22%' }}>Pelanggan &amp; Tim</th>
                                <th style={{ width: '20%' }}>Produk &amp; Qty</th>
                                <th style={{ width: '16%' }}>Nilai Pesanan</th>
                                <th style={{ width: '14%' }}>Waktu Dihapus</th>
                                <th style={{ width: '15%', textAlign: 'center' }}>Aksi</th>
                            </tr>
                        </thead>
                        <tbody>
                            {loading ? (
                                [1, 2, 3].map(i => (
                                    <tr key={i}>
                                        <td colSpan={6}><div className="skeleton skeleton-row" /></td>
                                    </tr>
                                ))
                            ) : trashItems.length === 0 ? (
                                <tr>
                                    <td colSpan={6} style={{ textAlign: 'center', padding: '3rem 1.5rem', color: 'var(--text-secondary)' }}>
                                        <span className="material-icons-round" style={{ fontSize: '3rem', color: search ? '#94a3b8' : '#10b981', opacity: 0.85, display: 'block', marginBottom: '0.5rem' }}>
                                            {search ? 'search_off' : 'delete_sweep'}
                                        </span>
                                        <div style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--text-primary)', marginBottom: '0.25rem' }}>
                                            {search ? 'Tidak ada pesanan terhapus yang cocok' : 'Tempat Sampah Bersih!'}
                                        </div>
                                        <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                                            {search ? `Tidak ditemukan hasil untuk "${search}".` : 'Tidak ada data pesanan yang dihapus saat ini.'}
                                        </div>
                                    </td>
                                </tr>
                            ) : (
                                pagedTrashItems.map(item => (
                                    <tr key={item.id} style={{ opacity: 0.95 }}>
                                        <td>
                                            <div style={{ fontWeight: 700, color: 'var(--text-primary)', fontSize: '0.9rem' }}>
                                                {item.id}
                                            </div>
                                            {item.wo_number && (
                                                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                                                    {item.wo_number}
                                                </div>
                                            )}
                                        </td>
                                        <td>
                                            <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                                                {item.customer || '-'}
                                            </div>
                                            {item.company && (
                                                <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                                                    {item.company}
                                                </div>
                                            )}
                                            {item.phone && (
                                                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                                                    📞 {item.phone}
                                                </div>
                                            )}
                                        </td>
                                        <td>
                                            <div style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '0.88rem' }}>
                                                {item.product || '-'}
                                            </div>
                                            <div style={{ fontSize: '0.8rem', color: 'var(--accent-primary)', fontWeight: 600 }}>
                                                {Number(item.qty || 0).toLocaleString('id-ID')} pcs
                                            </div>
                                        </td>
                                        <td>
                                            <div style={{ fontWeight: 700, color: 'var(--text-primary)', fontSize: '0.9rem' }}>
                                                {formatCurrency(item.price)}
                                            </div>
                                            {Number(item.dp) > 0 && (
                                                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                                                    DP: {formatCurrency(item.dp)}
                                                </div>
                                            )}
                                        </td>
                                        <td>
                                            <div style={{ fontSize: '0.82rem', color: '#ef4444', fontWeight: 600 }}>
                                                {formatIndoDateTime(item.deleted_at)}
                                            </div>
                                        </td>
                                        <td>
                                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem' }}>
                                                {/* Intip Detail */}
                                                <button
                                                    className="action-btn"
                                                    onClick={() => setDetailModal(item)}
                                                    title="Intip detail pesanan ini"
                                                    style={{ color: 'var(--text-secondary)' }}
                                                >
                                                    <span className="material-icons-round" style={{ fontSize: '1.05rem' }}>visibility</span>
                                                </button>

                                                {isSuperadmin && (
                                                    <>
                                                        {/* Pulihkan */}
                                                        <button
                                                            className="action-btn"
                                                            onClick={() => handleRestore(item.id, item.customer)}
                                                            title="Pulihkan pesanan ini ke antrean aktif"
                                                            style={{ color: '#10b981' }}
                                                        >
                                                            <span className="material-icons-round" style={{ fontSize: '1.15rem' }}>restore</span>
                                                        </button>

                                                        {/* Hapus Permanen */}
                                                        <button
                                                            className="action-btn"
                                                            onClick={() => handleDestroy(item.id, item.customer)}
                                                            title="Hapus permanen dari database"
                                                            style={{ color: '#dc2626' }}
                                                        >
                                                            <span className="material-icons-round" style={{ fontSize: '1.1rem' }}>delete_forever</span>
                                                        </button>
                                                    </>
                                                )}
                                            </div>
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
                <ListPaginationBottom
                    totalItems={trashItems.length}
                    pageSize={pageSize}
                    currentPage={safePage}
                    onPageChange={setCurrentPage}
                    itemLabel="pesanan terhapus"
                />
            </div>

            {/* ── MODAL PRATINJAU DETAIL PESANAN SAMPAH ── */}
            {detailModal && (
                <div style={{
                    position: 'fixed',
                    inset: 0,
                    backgroundColor: 'rgba(0, 0, 0, 0.55)',
                    zIndex: 9999,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: '1rem',
                    backdropFilter: 'blur(3px)'
                }}>
                    <div style={{
                        background: 'var(--bg-card)',
                        borderRadius: '16px',
                        border: '1px solid var(--border-color)',
                        width: '100%',
                        maxWidth: '680px',
                        maxHeight: '88vh',
                        display: 'flex',
                        flexDirection: 'column',
                        boxShadow: '0 20px 40px rgba(0,0,0,0.3)',
                        overflow: 'hidden'
                    }}>
                        {/* Header Modal */}
                        <div style={{
                            padding: '1.25rem 1.5rem',
                            borderBottom: '1px solid var(--border-color)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            background: 'var(--bg-card)'
                        }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                                <span className="material-icons-round" style={{ color: '#ef4444', fontSize: '1.5rem' }}>
                                    auto_delete
                                </span>
                                <div>
                                    <h3 style={{ margin: 0, fontSize: '1.15rem', color: 'var(--text-primary)', fontWeight: 700 }}>
                                        Detail Pesanan: {detailModal.id}
                                    </h3>
                                    <span style={{ fontSize: '0.78rem', color: '#ef4444', fontWeight: 600 }}>
                                        Dihapus pada: {formatIndoDateTime(detailModal.deleted_at)}
                                    </span>
                                </div>
                            </div>
                            <button
                                onClick={() => setDetailModal(null)}
                                style={{
                                    background: 'none',
                                    border: 'none',
                                    cursor: 'pointer',
                                    color: 'var(--text-muted)',
                                    display: 'flex',
                                    padding: '4px'
                                }}
                            >
                                <span className="material-icons-round">close</span>
                            </button>
                        </div>

                        {/* Body Modal */}
                        <div style={{ padding: '1.5rem', overflowY: 'auto', flex: 1 }}>
                            {/* Ringkasan Profil */}
                            <div style={{
                                display: 'grid',
                                gridTemplateColumns: '1fr 1fr',
                                gap: '1rem',
                                background: 'var(--bg-secondary)',
                                padding: '1rem',
                                borderRadius: '10px',
                                marginBottom: '1.25rem',
                                fontSize: '0.85rem'
                            }}>
                                <div>
                                    <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: '0.75rem', textTransform: 'uppercase', fontWeight: 600 }}>
                                        Pemesan / Tim
                                    </span>
                                    <strong style={{ color: 'var(--text-primary)', fontSize: '0.95rem' }}>
                                        {detailModal.customer}
                                    </strong>
                                    {detailModal.company && (
                                        <div style={{ color: 'var(--text-secondary)' }}>{detailModal.company}</div>
                                    )}
                                </div>

                                <div>
                                    <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: '0.75rem', textTransform: 'uppercase', fontWeight: 600 }}>
                                        Kontak
                                    </span>
                                    <div style={{ color: 'var(--text-primary)' }}>📞 {detailModal.phone || '-'}</div>
                                    <div style={{ color: 'var(--text-secondary)' }}>✉️ {detailModal.email || '-'}</div>
                                </div>

                                <div>
                                    <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: '0.75rem', textTransform: 'uppercase', fontWeight: 600 }}>
                                        Produk Utama
                                    </span>
                                    <strong style={{ color: 'var(--text-primary)' }}>{detailModal.product}</strong>
                                    <div style={{ color: 'var(--accent-primary)', fontWeight: 600 }}>
                                        Total: {Number(detailModal.qty || 0).toLocaleString('id-ID')} pcs
                                    </div>
                                </div>

                                <div>
                                    <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: '0.75rem', textTransform: 'uppercase', fontWeight: 600 }}>
                                        Status Keuangan
                                    </span>
                                    <strong style={{ color: 'var(--text-primary)' }}>
                                        Total: {formatCurrency(detailModal.price)}
                                    </strong>
                                    <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>
                                        DP: {formatCurrency(detailModal.dp)}
                                    </div>
                                </div>
                            </div>

                            {/* Alamat Pengiriman */}
                            {detailModal.address && (
                                <div style={{ marginBottom: '1.25rem', fontSize: '0.85rem' }}>
                                    <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: '0.75rem', textTransform: 'uppercase', fontWeight: 600, marginBottom: '0.2rem' }}>
                                        Alamat Pengiriman
                                    </span>
                                    <div style={{ color: 'var(--text-secondary)', background: 'var(--bg-secondary)', padding: '0.75rem 1rem', borderRadius: '8px' }}>
                                        {detailModal.address}
                                    </div>
                                </div>
                            )}

                            {/* Daftar Item / Rincian Pesanan */}
                            <div>
                                <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: '0.75rem', textTransform: 'uppercase', fontWeight: 600, marginBottom: '0.5rem' }}>
                                    Rincian Item Produk ({detailModal.items?.length || 0} item)
                                </span>
                                {detailModal.items && detailModal.items.length > 0 ? (
                                    <table style={{ width: '100%', fontSize: '0.82rem', borderCollapse: 'collapse' }}>
                                        <thead>
                                            <tr style={{ borderBottom: '1px solid var(--border-color)', color: 'var(--text-muted)', textAlign: 'left' }}>
                                                <th style={{ padding: '0.5rem 0' }}>Deskripsi</th>
                                                <th style={{ padding: '0.5rem 0', width: '70px', textAlign: 'center' }}>Qty</th>
                                                <th style={{ padding: '0.5rem 0', width: '110px', textAlign: 'right' }}>Harga Satuan</th>
                                                <th style={{ padding: '0.5rem 0', width: '120px', textAlign: 'right' }}>Subtotal</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {detailModal.items.map((it, idx) => (
                                                <tr key={idx} style={{ borderBottom: '1px solid var(--border-color)' }}>
                                                    <td style={{ padding: '0.5rem 0', color: 'var(--text-primary)' }}>
                                                        {it.description || 'Item'}
                                                    </td>
                                                    <td style={{ padding: '0.5rem 0', textAlign: 'center', color: 'var(--text-secondary)' }}>
                                                        {it.qty}
                                                    </td>
                                                    <td style={{ padding: '0.5rem 0', textAlign: 'right', color: 'var(--text-secondary)' }}>
                                                        {formatCurrency(it.unit_price)}
                                                    </td>
                                                    <td style={{ padding: '0.5rem 0', textAlign: 'right', fontWeight: 600, color: 'var(--text-primary)' }}>
                                                        {formatCurrency(Number(it.qty || 0) * Number(it.unit_price || 0))}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                ) : (
                                    <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--text-muted)', fontStyle: 'italic' }}>
                                        Tidak ada rincian item spesifik.
                                    </p>
                                )}
                            </div>
                        </div>

                        {/* Footer Modal Actions */}
                        <div style={{
                            padding: '1rem 1.5rem',
                            borderTop: '1px solid var(--border-color)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            background: 'var(--bg-secondary)'
                        }}>
                            {isSuperadmin ? (
                                <button
                                    onClick={() => handleDestroy(detailModal.id, detailModal.customer)}
                                    disabled={actionLoading}
                                    style={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '0.35rem',
                                        padding: '0.5rem 0.85rem',
                                        borderRadius: '8px',
                                        fontSize: '0.82rem',
                                        fontWeight: 600,
                                        background: '#fee2e2',
                                        color: '#dc2626',
                                        border: '1px solid #fecaca',
                                        cursor: 'pointer'
                                    }}
                                >
                                    <span className="material-icons-round" style={{ fontSize: '1rem' }}>delete_forever</span>
                                    Hapus Permanen
                                </button>
                            ) : <div />}

                            <div style={{ display: 'flex', gap: '0.5rem' }}>
                                <button
                                    onClick={() => setDetailModal(null)}
                                    className="btn-secondary"
                                    style={{ padding: '0.5rem 1rem', fontSize: '0.85rem' }}
                                >
                                    Tutup
                                </button>
                                {isSuperadmin && (
                                    <button
                                        onClick={() => handleRestore(detailModal.id, detailModal.customer)}
                                        disabled={actionLoading}
                                        className="btn-primary"
                                        style={{
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: '0.35rem',
                                            padding: '0.5rem 1.15rem',
                                            fontSize: '0.85rem',
                                            fontWeight: 600
                                        }}
                                    >
                                        <span className="material-icons-round" style={{ fontSize: '1rem' }}>restore</span>
                                        Pulihkan Pesanan
                                    </button>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
