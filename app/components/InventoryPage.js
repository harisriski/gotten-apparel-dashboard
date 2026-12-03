'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useDialog } from './DialogProvider';
import { paginateList, ListPaginationTop, ListPaginationBottom } from './ListPagination';

const UNITS = ['Kg', 'Meter', 'Pcs'];
const TOKO_LOCATIONS = ['Toko', 'Gudang'];

function formatQty(num) {
    const n = Number(num) || 0;
    return n.toLocaleString('id-ID', { maximumFractionDigits: 3 });
}

function parseQtyInput(raw) {
    const normalized = String(raw ?? '').trim().replace(',', '.');
    if (!normalized || !/^\d+(\.\d+)?$/.test(normalized)) return NaN;
    const n = Number(normalized);
    if (!Number.isFinite(n) || n < 0) return NaN;
    return Math.round(n * 1000) / 1000;
}

export default function InventoryPage() {
    const { confirmDialog } = useDialog();
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [toast, setToast] = useState(null);

    // Tab & Filters
    const [activeTab, setActiveTab] = useState('kain'); // 'kain' | 'toko'
    const [searchQuery, setSearchQuery] = useState('');
    const [filterUnit, setFilterUnit] = useState('');
    const [filterLocation, setFilterLocation] = useState('');
    const [pageSize, setPageSize] = useState('25'); // '25' | '50' | 'all'
    const [currentPage, setCurrentPage] = useState(1);

    // Add / Edit Modal
    const [itemModal, setItemModal] = useState(null); // null | { mode: 'add' | 'edit', form: {...} }

    function showToast(message, type = 'success') {
        setToast({ message, type });
        setTimeout(() => setToast(null), 2800);
    }

    function fetchData() {
        setLoading(true);
        fetch('/api/inventory')
            .then(r => r.json())
            .then(d => {
                if (!d.error) setData(d);
                setLoading(false);
            })
            .catch(() => setLoading(false));
    }

    useEffect(() => {
        fetchData();
    }, []);

    useEffect(() => {
        setCurrentPage(1);
    }, [activeTab, searchQuery, filterUnit, filterLocation, pageSize]);

    const kainList = data?.kain || [];
    const tokoList = data?.toko || [];
    const rawList = activeTab === 'kain' ? kainList : tokoList;

    const filteredItems = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return rawList.filter(item => {
            if (filterUnit && item.unit !== filterUnit) return false;
            if (activeTab === 'toko' && filterLocation && item.note !== filterLocation) return false;
            if (q) {
                const haystack = `${item.name || ''} ${item.note || ''}`.toLowerCase();
                if (!haystack.includes(q)) return false;
            }
            return true;
        });
    }, [rawList, activeTab, searchQuery, filterUnit, filterLocation]);

    const unitTotals = useMemo(() => {
        const sums = {};
        for (const u of UNITS) sums[u] = 0;
        for (const item of filteredItems) {
            const u = item.unit || 'Kg';
            sums[u] = Math.round(((sums[u] || 0) + (Number(item.qty) || 0)) * 1000) / 1000;
        }
        return Object.entries(sums)
            .filter(([, total]) => total > 0)
            .map(([unit, total]) => `${formatQty(total)} ${unit}`);
    }, [filteredItems]);

    const { perPage, safePage, pagedItems } = paginateList(filteredItems, currentPage, pageSize);

    const hasActiveFilter = Boolean(searchQuery.trim() || filterUnit || (activeTab === 'toko' && filterLocation));

    function handleResetFilters() {
        setSearchQuery('');
        setFilterUnit('');
        setFilterLocation('');
        setCurrentPage(1);
    }

    function openAddModal() {
        setItemModal({
            mode: 'add',
            form: {
                storage_type: activeTab,
                name: '',
                qty: '',
                unit: 'Kg',
                note: activeTab === 'toko' ? 'Toko' : '',
            },
        });
    }

    function openEditModal(item) {
        setItemModal({
            mode: 'edit',
            form: {
                id: item.id,
                storage_type: item.storage_type,
                name: item.name,
                qty: String(item.qty ?? 0).replace('.', ','),
                unit: item.unit || 'Kg',
                note: item.storage_type === 'toko'
                    ? (TOKO_LOCATIONS.includes(item.note) ? item.note : 'Toko')
                    : (item.note || ''),
            },
        });
    }

    async function handleSaveModal(e) {
        e.preventDefault();
        if (!itemModal) return;
        const { mode, form } = itemModal;
        const trimmedName = form.name.trim();
        const parsedQty = parseQtyInput(form.qty === '' ? '0' : form.qty);

        if (!trimmedName) {
            showToast('Nama barang wajib diisi.', 'error');
            return;
        }
        if (Number.isNaN(parsedQty)) {
            showToast('Banyak harus berupa angka >= 0 (gunakan titik atau koma untuk desimal).', 'error');
            return;
        }

        const payload = {
            ...(mode === 'edit' ? { id: form.id } : {}),
            storage_type: form.storage_type,
            name: trimmedName,
            qty: parsedQty,
            unit: form.unit,
            note: form.storage_type === 'toko'
                ? (TOKO_LOCATIONS.includes(form.note) ? form.note : 'Toko')
                : form.note.trim(),
        };

        setSaving(true);
        try {
            const res = await fetch('/api/inventory', {
                method: mode === 'edit' ? 'PUT' : 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
            });
            const json = await res.json();
            if (!res.ok) {
                showToast(json.error || 'Gagal menyimpan barang.', 'error');
            } else {
                setItemModal(null);
                setActiveTab(payload.storage_type);
                showToast(mode === 'edit' ? `"${trimmedName}" berhasil diperbarui.` : `"${trimmedName}" berhasil ditambahkan.`);
                fetchData();
            }
        } catch {
            showToast('Terjadi kesalahan jaringan.', 'error');
        }
        setSaving(false);
    }

    async function handleDeleteItem(item) {
        const ok = await confirmDialog({
            title: 'Hapus Barang Inventaris?',
            message: `"${item.name}" (${formatQty(item.qty)} ${item.unit}) akan dihapus permanen dari daftar ${item.storage_type === 'kain' ? 'Kain' : 'Toko'}.`,
            variant: 'danger',
            icon: 'delete_outline',
            confirmText: 'Ya, Hapus',
            cancelText: 'Batal',
        });
        if (!ok) return;

        try {
            const res = await fetch(`/api/inventory?id=${item.id}`, { method: 'DELETE' });
            const json = await res.json();
            if (!res.ok) {
                showToast(json.error || 'Gagal menghapus barang.', 'error');
            } else {
                showToast(`"${item.name}" berhasil dihapus.`);
                fetchData();
            }
        } catch {
            showToast('Terjadi kesalahan jaringan.', 'error');
        }
    }

    const inputStyle = {
        width: '100%',
        padding: '0.58rem 0.85rem',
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

    if (loading && !data) {
        return (
            <div className="page-content">
                <div className="skeleton" style={{ height: 420, borderRadius: 14 }} />
            </div>
        );
    }

    if (!data) {
        return <div className="page-content"><p>Gagal memuat data inventaris.</p></div>;
    }

    return (
        <div className="page-content" style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
            {/* Toast Notification */}
            {toast && (
                <div style={{
                    position: 'fixed',
                    bottom: '1.5rem',
                    right: '1.5rem',
                    zIndex: 1200,
                    padding: '0.72rem 1.15rem',
                    borderRadius: '10px',
                    background: toast.type === 'error' ? '#dc2626' : '#059669',
                    color: '#fff',
                    fontWeight: 600,
                    fontSize: '0.86rem',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                    boxShadow: '0 8px 24px rgba(0,0,0,0.35)',
                }}>
                    <span className="material-icons-round" style={{ fontSize: '1.1rem' }}>
                        {toast.type === 'error' ? 'error_outline' : 'check_circle'}
                    </span>
                    {toast.message}
                </div>
            )}

            {/* Top Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
                <div>
                    <h2 style={{ fontSize: '1.35rem', fontWeight: 700, margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--text-primary)' }}>
                        <span className="material-icons-round" style={{ color: '#6366f1', fontSize: '1.6rem' }}>
                            inventory_2
                        </span>
                        Inventaris Konveksi
                    </h2>
                    <p style={{ margin: '0.25rem 0 0', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                        Daftar stok konveksi untuk penyimpanan Kain dan Toko (Gudang/Toko).
                    </p>
                </div>

                <button className="btn-add" onClick={openAddModal} style={{ padding: '0.55rem 1.15rem' }}>
                    <span className="material-icons-round" style={{ fontSize: '1.15rem' }}>add</span>
                    Tambah Barang
                </button>
            </div>

            {/* Tabs: Kain | Toko + Summary Strip */}
            <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '0.75rem',
            }}>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                    {[
                        { key: 'kain', label: 'Kain', count: kainList.length, icon: 'texture', color: '#3b82f6' },
                        { key: 'toko', label: 'Toko', count: tokoList.length, icon: 'storefront', color: '#10b981' },
                    ].map(tab => {
                        const active = activeTab === tab.key;
                        return (
                            <button
                                type="button"
                                key={tab.key}
                                onClick={() => setActiveTab(tab.key)}
                                style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '0.5rem',
                                    padding: '0.55rem 1.05rem',
                                    borderRadius: '10px',
                                    border: active ? `2px solid ${tab.color}` : '1px solid var(--border-color)',
                                    background: active ? `${tab.color}1a` : 'var(--bg-card)',
                                    color: active ? tab.color : 'var(--text-secondary)',
                                    fontWeight: 700,
                                    fontSize: '0.9rem',
                                    cursor: 'pointer',
                                }}
                            >
                                <span className="material-icons-round" style={{ fontSize: '1.15rem' }}>{tab.icon}</span>
                                <span>{tab.label}</span>
                                <span style={{
                                    padding: '0.1rem 0.5rem',
                                    borderRadius: '999px',
                                    fontSize: '0.74rem',
                                    fontWeight: 800,
                                    background: active ? tab.color : 'var(--bg-secondary)',
                                    color: active ? '#fff' : 'var(--text-muted)',
                                }}>
                                    {tab.count}
                                </span>
                            </button>
                        );
                    })}
                </div>

                {/* Compact Summary Strip */}
                <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: '0.65rem',
                    padding: '0.5rem 0.9rem',
                    borderRadius: '10px',
                    background: 'var(--bg-card)',
                    border: '1px solid var(--border-color)',
                    fontSize: '0.82rem',
                    color: 'var(--text-secondary)',
                }}>
                    <span>
                        Menampilkan <strong style={{ color: 'var(--text-primary)' }}>{filteredItems.length}</strong> barang
                    </span>
                    {unitTotals.length > 0 && (
                        <>
                            <span style={{ color: 'var(--border-hover)' }}>•</span>
                            <span>
                                Total: <strong style={{ color: '#10b981' }}>{unitTotals.join('  |  ')}</strong>
                            </span>
                        </>
                    )}
                </div>
            </div>

            {/* Filter & Search Bar */}
            <div style={{
                background: 'var(--bg-card)',
                border: '1px solid var(--border-color)',
                borderRadius: '12px',
                padding: '0.85rem 1.15rem',
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: '0.75rem',
            }}>
                <div style={{ position: 'relative', flex: '1 1 240px', minWidth: '200px' }}>
                    <input
                        type="text"
                        className="form-input"
                        placeholder={activeTab === 'kain' ? 'Cari nama kain atau keterangan...' : 'Cari nama barang toko atau lokasi...'}
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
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

                {/* Filter Satuan */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                    <span className="material-icons-round" style={{ fontSize: '1.15rem', color: 'var(--text-secondary)' }}>
                        scale
                    </span>
                    <select
                        className="form-select"
                        value={filterUnit}
                        onChange={(e) => setFilterUnit(e.target.value)}
                        style={{
                            width: 'auto',
                            height: '38px',
                            fontSize: '0.85rem',
                            padding: '0.35rem 0.75rem',
                            borderRadius: '8px',
                            border: '1px solid var(--border-color)',
                            background: 'var(--bg-secondary)',
                            color: 'var(--text-primary)',
                            minWidth: '135px',
                            fontWeight: filterUnit ? 700 : 500,
                        }}
                    >
                        <option value="">Semua Satuan</option>
                        {UNITS.map(u => (
                            <option key={u} value={u}>Satuan: {u}</option>
                        ))}
                    </select>
                </div>

                {/* Filter Lokasi (Khusus Toko) */}
                {activeTab === 'toko' && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                        <span className="material-icons-round" style={{ fontSize: '1.15rem', color: 'var(--text-secondary)' }}>
                            place
                        </span>
                        <select
                            className="form-select"
                            value={filterLocation}
                            onChange={(e) => setFilterLocation(e.target.value)}
                            style={{
                                width: 'auto',
                                height: '38px',
                                fontSize: '0.85rem',
                                padding: '0.35rem 0.75rem',
                                borderRadius: '8px',
                                border: '1px solid var(--border-color)',
                                background: 'var(--bg-secondary)',
                                color: 'var(--text-primary)',
                                minWidth: '140px',
                                fontWeight: filterLocation ? 700 : 500,
                            }}
                        >
                            <option value="">Semua Lokasi</option>
                            {TOKO_LOCATIONS.map(loc => (
                                <option key={loc} value={loc}>Lokasi: {loc}</option>
                            ))}
                        </select>
                    </div>
                )}

                {hasActiveFilter && (
                    <button
                        type="button"
                        onClick={handleResetFilters}
                        style={{
                            height: '38px',
                            padding: '0 0.85rem',
                            borderRadius: '8px',
                            border: '1px solid var(--border-hover)',
                            background: 'transparent',
                            color: 'var(--text-secondary)',
                            fontSize: '0.82rem',
                            fontWeight: 600,
                            cursor: 'pointer',
                        }}
                    >
                        Reset Filter
                    </button>
                )}
            </div>

            {/* Table List */}
            <div className="content-card full-width" style={{ padding: 0, overflow: 'hidden' }}>
                <ListPaginationTop
                    totalItems={filteredItems.length}
                    pageSize={pageSize}
                    onPageSizeChange={setPageSize}
                    currentPage={safePage}
                    onPageChange={setCurrentPage}
                    itemLabel="barang"
                />

                <div className="table-responsive">
                    <table className="data-table">
                        <thead>
                            <tr>
                                <th style={{ width: '56px', textAlign: 'center' }}>No</th>
                                <th>Nama Barang</th>
                                <th style={{ width: '120px', textAlign: 'right' }}>Banyak</th>
                                <th style={{ width: '135px' }}>Satuan</th>
                                <th style={{ minWidth: '175px' }}>Keterangan</th>
                                <th style={{ width: '105px', textAlign: 'center' }}>Aksi</th>
                            </tr>
                        </thead>
                        <tbody>
                            {pagedItems.length === 0 ? (
                                <tr>
                                    <td colSpan={6} style={{ textAlign: 'center', padding: '2.25rem', color: 'var(--text-muted)' }}>
                                        {hasActiveFilter
                                            ? 'Tidak ada barang yang cocok dengan pencarian/filter.'
                                            : `Belum ada data barang di daftar ${activeTab === 'kain' ? 'Kain' : 'Toko'}.`}
                                    </td>
                                </tr>
                            ) : pagedItems.map((item, idx) => {
                                const rowNum = (pageSize === 'all' ? 0 : (safePage - 1) * perPage) + idx + 1;
                                const isZero = Number(item.qty) === 0;
                                const locationLabel = TOKO_LOCATIONS.includes(item.note) ? item.note : 'Toko';
                                const isGudang = locationLabel === 'Gudang';

                                return (
                                    <tr key={item.id}>
                                        <td style={{ textAlign: 'center', color: 'var(--text-muted)', fontWeight: 600 }}>
                                            {rowNum}
                                        </td>
                                        <td>
                                            <strong style={{ color: 'var(--text-primary)' }}>{item.name}</strong>
                                        </td>
                                        <td style={{ textAlign: 'right' }}>
                                            <span style={{
                                                fontWeight: 700,
                                                fontSize: '0.92rem',
                                                color: isZero ? '#f59e0b' : 'var(--text-primary)',
                                            }}>
                                                {formatQty(item.qty)}
                                            </span>
                                        </td>
                                        <td>
                                            <span style={{
                                                display: 'inline-block',
                                                padding: '0.2rem 0.6rem',
                                                borderRadius: '999px',
                                                border: '1px solid var(--border-color)',
                                                background: 'var(--bg-secondary)',
                                                color: 'var(--text-primary)',
                                                fontSize: '0.78rem',
                                                fontWeight: 600,
                                            }}>
                                                {item.unit || 'Kg'}
                                            </span>
                                        </td>
                                        <td>
                                            {activeTab === 'toko' ? (
                                                <span style={{
                                                    display: 'inline-block',
                                                    padding: '0.22rem 0.65rem',
                                                    borderRadius: '999px',
                                                    border: isGudang
                                                        ? '1px solid rgba(245, 158, 11, 0.45)'
                                                        : '1px solid rgba(59, 130, 246, 0.45)',
                                                    background: isGudang
                                                        ? 'rgba(245, 158, 11, 0.12)'
                                                        : 'rgba(59, 130, 246, 0.12)',
                                                    color: isGudang ? '#f59e0b' : '#3b82f6',
                                                    fontSize: '0.78rem',
                                                    fontWeight: 700,
                                                }}>
                                                    {locationLabel}
                                                </span>
                                            ) : (
                                                <span style={{ color: item.note ? 'var(--text-primary)' : 'var(--text-muted)', fontSize: '0.86rem' }}>
                                                    {item.note || '—'}
                                                </span>
                                            )}
                                        </td>
                                        <td style={{ textAlign: 'center', whiteSpace: 'nowrap' }}>
                                            <button
                                                type="button"
                                                className="action-btn"
                                                onClick={() => openEditModal(item)}
                                                title="Edit Barang"
                                            >
                                                <span className="material-icons-round">edit</span>
                                            </button>
                                            {' '}
                                            <button
                                                type="button"
                                                className="action-btn"
                                                onClick={() => handleDeleteItem(item)}
                                                title="Hapus Barang"
                                                style={{ marginLeft: '0.25rem', color: '#ef4444' }}
                                            >
                                                <span className="material-icons-round">delete</span>
                                            </button>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>

                <ListPaginationBottom
                    totalItems={filteredItems.length}
                    pageSize={pageSize}
                    currentPage={safePage}
                    onPageChange={setCurrentPage}
                    itemLabel="barang"
                />
            </div>

            {/* Add / Edit Modal */}
            {itemModal && (
                <div
                    style={{
                        position: 'fixed',
                        inset: 0,
                        background: 'rgba(0, 0, 0, 0.65)',
                        backdropFilter: 'blur(4px)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        zIndex: 1000,
                        padding: '1rem',
                    }}
                    onClick={() => !saving && setItemModal(null)}
                >
                    <div
                        style={{
                            background: 'var(--bg-secondary)',
                            border: '1px solid var(--border-hover)',
                            borderRadius: '16px',
                            width: '100%',
                            maxWidth: '470px',
                            boxShadow: 'var(--shadow-lg)',
                            overflow: 'hidden',
                        }}
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div style={{ padding: '1.15rem 1.35rem', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700 }}>
                                {itemModal.mode === 'edit' ? 'Edit Barang Inventaris' : 'Tambah Barang Baru'}
                            </h3>
                            <button
                                type="button"
                                onClick={() => !saving && setItemModal(null)}
                                style={{ background: 'transparent', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer' }}
                            >
                                <span className="material-icons-round">close</span>
                            </button>
                        </div>

                        <form onSubmit={handleSaveModal} style={{ padding: '1.25rem 1.35rem', display: 'flex', flexDirection: 'column', gap: '0.95rem' }}>
                            <div>
                                <label style={labelStyle}>Jenis Penyimpanan *</label>
                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.6rem' }}>
                                    {[
                                        { value: 'kain', label: 'Kain', icon: 'texture', color: '#3b82f6' },
                                        { value: 'toko', label: 'Toko', icon: 'storefront', color: '#10b981' },
                                    ].map(opt => {
                                        const active = itemModal.form.storage_type === opt.value;
                                        return (
                                            <button
                                                type="button"
                                                key={opt.value}
                                                onClick={() => setItemModal(m => ({
                                                    ...m,
                                                    form: {
                                                        ...m.form,
                                                        storage_type: opt.value,
                                                        note: opt.value === 'toko'
                                                            ? (TOKO_LOCATIONS.includes(m.form.note) ? m.form.note : 'Toko')
                                                            : (TOKO_LOCATIONS.includes(m.form.note) ? '' : m.form.note),
                                                    },
                                                }))}
                                                style={{
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    justifyContent: 'center',
                                                    gap: '0.4rem',
                                                    padding: '0.58rem',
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
                                <label style={labelStyle}>Nama Barang *</label>
                                <input
                                    type="text"
                                    required
                                    placeholder={itemModal.form.storage_type === 'kain' ? 'Contoh: CC Maroon 24s' : 'Contoh: Jersey Gotten Navy'}
                                    value={itemModal.form.name}
                                    onChange={(e) => setItemModal(m => ({ ...m, form: { ...m.form, name: e.target.value } }))}
                                    style={inputStyle}
                                />
                            </div>

                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 140px', gap: '0.75rem' }}>
                                <div>
                                    <label style={labelStyle}>Banyak *</label>
                                    <input
                                        type="text"
                                        inputMode="decimal"
                                        required
                                        placeholder="Contoh: 3,5 atau 0"
                                        value={itemModal.form.qty}
                                        onChange={(e) => setItemModal(m => ({ ...m, form: { ...m.form, qty: e.target.value } }))}
                                        style={inputStyle}
                                    />
                                </div>

                                <div>
                                    <label style={labelStyle}>Satuan *</label>
                                    <select
                                        value={itemModal.form.unit}
                                        onChange={(e) => setItemModal(m => ({ ...m, form: { ...m.form, unit: e.target.value } }))}
                                        style={inputStyle}
                                    >
                                        {UNITS.map(u => (
                                            <option key={u} value={u}>{u}</option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            <div>
                                <label style={labelStyle}>Keterangan</label>
                                {itemModal.form.storage_type === 'toko' ? (
                                    <select
                                        value={TOKO_LOCATIONS.includes(itemModal.form.note) ? itemModal.form.note : 'Toko'}
                                        onChange={(e) => setItemModal(m => ({ ...m, form: { ...m.form, note: e.target.value } }))}
                                        style={inputStyle}
                                    >
                                        {TOKO_LOCATIONS.map(loc => (
                                            <option key={loc} value={loc}>{loc}</option>
                                        ))}
                                    </select>
                                ) : (
                                    <input
                                        type="text"
                                        placeholder="Catatan tambahan (opsional, mis: Rak A / Roll baru)"
                                        value={itemModal.form.note}
                                        onChange={(e) => setItemModal(m => ({ ...m, form: { ...m.form, note: e.target.value } }))}
                                        style={inputStyle}
                                    />
                                )}
                            </div>

                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.35rem' }}>
                                <button
                                    type="button"
                                    onClick={() => setItemModal(null)}
                                    style={{ padding: '0.55rem 1rem', borderRadius: '8px', border: '1px solid var(--border-hover)', background: 'transparent', color: 'var(--text-secondary)', fontWeight: 600, cursor: 'pointer' }}
                                >
                                    Batal
                                </button>
                                <button
                                    type="submit"
                                    disabled={saving}
                                    style={{ padding: '0.55rem 1.2rem', borderRadius: '8px', border: 'none', background: 'var(--gradient-primary)', color: '#fff', fontWeight: 700, cursor: 'pointer' }}
                                >
                                    {saving ? 'Menyimpan...' : (itemModal.mode === 'edit' ? 'Simpan Perubahan' : 'Simpan Barang')}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}
