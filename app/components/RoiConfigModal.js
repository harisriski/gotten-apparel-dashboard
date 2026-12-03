'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useDialog } from './DialogProvider';

const INVESTOR_COLORS = ['#3b82f6', '#10b981', '#8b5cf6', '#f59e0b', '#ec4899', '#06b6d4'];

export default function RoiConfigModal({ isOpen, onClose, roiConfig, onConfigUpdated, showToast }) {
    const { confirmDialog } = useDialog();
    const [activeTab, setActiveTab] = useState('matrix'); // 'matrix' | 'garments'
    const [showInactive, setShowInactive] = useState(false);
    const [saving, setSaving] = useState(false);

    // Local draft of rates: { [machineIdStr]: { [garmentIdStr]: string } }
    const [rateDraft, setRateDraft] = useState({});

    // Inline editing state
    const [editingMachine, setEditingMachine] = useState(null); // { id, investor_name, machine_name }
    const [editingGarment, setEditingGarment] = useState(null); // { id, name }

    // Add Machine form
    const [newMachineInvestor, setNewMachineInvestor] = useState('');
    const [newMachineName, setNewMachineName] = useState('');
    const [newMachineRates, setNewMachineRates] = useState({});

    // Add Garment form
    const [newGarmentName, setNewGarmentName] = useState('');
    const [newGarmentRates, setNewGarmentRates] = useState({});

    const garmentTypes = roiConfig?.garmentTypes || [];
    const machines = roiConfig?.machines || [];
    const savedRates = roiConfig?.rates || {};

    const activeGarments = useMemo(() => garmentTypes.filter(g => g.is_active === 1), [garmentTypes]);
    const activeMachines = useMemo(() => machines.filter(m => m.is_active === 1), [machines]);
    const inactiveMachinesCount = useMemo(() => machines.filter(m => m.is_active === 0).length, [machines]);
    const inactiveGarmentsCount = useMemo(() => garmentTypes.filter(g => g.is_active === 0).length, [garmentTypes]);
    const totalInactiveCount = inactiveMachinesCount + inactiveGarmentsCount;

    const visibleGarments = useMemo(
        () => (showInactive ? garmentTypes : activeGarments),
        [garmentTypes, activeGarments, showInactive]
    );
    const visibleMachines = useMemo(
        () => (showInactive ? machines : activeMachines),
        [machines, activeMachines, showInactive]
    );

    const existingInvestors = useMemo(() => {
        const seen = new Set();
        const list = [];
        for (const m of machines) {
            const name = (m.investor_name || '').trim();
            if (name && !seen.has(name.toLowerCase())) {
                seen.add(name.toLowerCase());
                list.push(name);
            }
        }
        return list;
    }, [machines]);

    const investorColorMap = useMemo(() => {
        const map = {};
        existingInvestors.forEach((inv, idx) => {
            map[inv] = INVESTOR_COLORS[idx % INVESTOR_COLORS.length];
        });
        return map;
    }, [existingInvestors]);

    // Sync rateDraft & defaults whenever modal opens or roiConfig changes
    useEffect(() => {
        if (!isOpen || !roiConfig) return;
        const draft = {};
        for (const m of machines) {
            const mKey = String(m.id);
            draft[mKey] = {};
            for (const gt of garmentTypes) {
                const gKey = String(gt.id);
                const val = savedRates[mKey]?.[gKey] ?? 0;
                draft[mKey][gKey] = String(val);
            }
        }
        setRateDraft(draft);
    }, [isOpen, roiConfig]);

    // Dirty check for matrix rates
    const dirtyUpdates = useMemo(() => {
        const list = [];
        for (const m of machines) {
            const mKey = String(m.id);
            for (const gt of garmentTypes) {
                const gKey = String(gt.id);
                const orig = Number(savedRates[mKey]?.[gKey] ?? 0);
                const curRaw = rateDraft[mKey]?.[gKey];
                const cur = Math.max(0, parseInt(curRaw, 10) || 0);
                if (cur !== orig) {
                    list.push({ machine_id: m.id, garment_type_id: gt.id, rate: cur });
                }
            }
        }
        return list;
    }, [machines, garmentTypes, savedRates, rateDraft]);

    if (!isOpen) return null;

    const inputStyle = {
        width: '100%',
        padding: '0.52rem 0.75rem',
        borderRadius: '8px',
        border: '1px solid var(--border-hover)',
        background: 'var(--bg-primary)',
        color: 'var(--text-primary)',
        fontSize: '0.86rem',
        outline: 'none',
    };

    const labelStyle = {
        display: 'block',
        fontSize: '0.78rem',
        fontWeight: 600,
        color: 'var(--text-secondary)',
        marginBottom: '0.3rem',
    };

    async function callApi(method, payload, successMessage) {
        setSaving(true);
        try {
            const res = await fetch('/api/expenses/roi-config', {
                method,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
            });
            const json = await res.json();
            if (!res.ok) {
                showToast(json.error || 'Gagal menyimpan pengaturan ROI.', 'error');
                setSaving(false);
                return null;
            }
            if (json.config && onConfigUpdated) {
                onConfigUpdated(json.config);
            }
            if (successMessage) showToast(successMessage);
            setSaving(false);
            return json;
        } catch {
            showToast('Terjadi kesalahan jaringan.', 'error');
            setSaving(false);
            return null;
        }
    }

    async function handleSaveRates() {
        if (dirtyUpdates.length === 0) return;
        await callApi(
            'PUT',
            { action: 'update_rates', updates: dirtyUpdates },
            `Berhasil menyimpan ${dirtyUpdates.length} perubahan tarif ROI.`
        );
    }

    async function handleAddMachine(e) {
        e.preventDefault();
        const investor = newMachineInvestor.trim();
        const machine = newMachineName.trim();
        if (!investor || !machine) {
            showToast('Nama investor dan nama mesin wajib diisi.', 'error');
            return;
        }
        const ratesPayload = {};
        for (const gt of garmentTypes) {
            ratesPayload[gt.id] = Math.max(0, parseInt(newMachineRates[String(gt.id)], 10) || 0);
        }
        const ok = await callApi(
            'POST',
            { action: 'add_machine', investor_name: investor, machine_name: machine, rates: ratesPayload },
            `Mesin "${machine}" (${investor}) berhasil ditambahkan.`
        );
        if (ok) {
            setNewMachineName('');
            setNewMachineInvestor('');
            setNewMachineRates({});
        }
    }

    async function handleSaveEditMachine() {
        if (!editingMachine) return;
        const investor = editingMachine.investor_name.trim();
        const machine = editingMachine.machine_name.trim();
        if (!investor || !machine) {
            showToast('Nama investor dan nama mesin tidak boleh kosong.', 'error');
            return;
        }
        const ok = await callApi(
            'PUT',
            {
                action: 'update_machine',
                id: editingMachine.id,
                investor_name: investor,
                machine_name: machine,
            },
            'Data mesin berhasil diperbarui.'
        );
        if (ok) setEditingMachine(null);
    }

    async function handleToggleMachineActive(m) {
        const nextActive = m.is_active === 1 ? 0 : 1;
        await callApi(
            'PUT',
            { action: 'update_machine', id: m.id, is_active: nextActive },
            nextActive === 1 ? `${m.machine_name} diaktifkan kembali.` : `${m.machine_name} dinonaktifkan.`
        );
    }

    async function handleAddGarment(e) {
        e.preventDefault();
        const name = newGarmentName.trim();
        if (!name) {
            showToast('Nama jenis jahitan wajib diisi.', 'error');
            return;
        }
        const ratesPayload = {};
        for (const m of machines) {
            ratesPayload[m.id] = Math.max(0, parseInt(newGarmentRates[String(m.id)], 10) || 0);
        }
        const ok = await callApi(
            'POST',
            { action: 'add_garment_type', name, rates: ratesPayload },
            `Jenis jahitan "${name}" berhasil ditambahkan.`
        );
        if (ok) {
            setNewGarmentName('');
            setNewGarmentRates({});
        }
    }

    async function handleSaveEditGarment() {
        if (!editingGarment) return;
        const name = editingGarment.name.trim();
        if (!name) {
            showToast('Nama jenis jahitan tidak boleh kosong.', 'error');
            return;
        }
        const ok = await callApi(
            'PUT',
            { action: 'update_garment_type', id: editingGarment.id, name },
            'Jenis jahitan berhasil diperbarui.'
        );
        if (ok) setEditingGarment(null);
    }

    async function handleToggleGarmentActive(gt) {
        const nextActive = gt.is_active === 1 ? 0 : 1;
        await callApi(
            'PUT',
            { action: 'update_garment_type', id: gt.id, is_active: nextActive },
            nextActive === 1 ? `"${gt.name}" diaktifkan kembali.` : `"${gt.name}" dinonaktifkan.`
        );
    }

    async function handleDeleteMachine(m) {
        const ok = await confirmDialog({
            title: 'Hapus Mesin Permanen?',
            message: `Hapus "${m.machine_name}" (${m.investor_name}) beserta seluruh tarifnya dari daftar?`,
            note: 'Riwayat biaya ROI yang sudah pernah tercatat sebelumnya tetap aman dan tidak ikut terhapus.',
            variant: 'danger',
            icon: 'delete_outline',
            confirmText: 'Ya, Hapus Permanen',
            cancelText: 'Batal',
        });
        if (!ok) return;

        setSaving(true);
        try {
            const res = await fetch(`/api/expenses/roi-config?type=machine&id=${m.id}`, { method: 'DELETE' });
            const json = await res.json();
            if (!res.ok) {
                showToast(json.error || 'Gagal menghapus mesin.', 'error');
            } else {
                if (json.config && onConfigUpdated) onConfigUpdated(json.config);
                if (editingMachine?.id === m.id) setEditingMachine(null);
                showToast(`${m.machine_name} (${m.investor_name}) berhasil dihapus permanen.`);
            }
        } catch {
            showToast('Terjadi kesalahan jaringan.', 'error');
        }
        setSaving(false);
    }

    async function handleDeleteGarment(gt) {
        const ok = await confirmDialog({
            title: 'Hapus Jenis Jahitan Permanen?',
            message: `Hapus jenis jahitan "${gt.name}" beserta seluruh tarifnya dari daftar?`,
            note: 'Riwayat biaya ROI yang sudah pernah tercatat sebelumnya tetap aman dan tidak ikut terhapus.',
            variant: 'danger',
            icon: 'delete_outline',
            confirmText: 'Ya, Hapus Permanen',
            cancelText: 'Batal',
        });
        if (!ok) return;

        setSaving(true);
        try {
            const res = await fetch(`/api/expenses/roi-config?type=garment_type&id=${gt.id}`, { method: 'DELETE' });
            const json = await res.json();
            if (!res.ok) {
                showToast(json.error || 'Gagal menghapus jenis jahitan.', 'error');
            } else {
                if (json.config && onConfigUpdated) onConfigUpdated(json.config);
                if (editingGarment?.id === gt.id) setEditingGarment(null);
                showToast(`Jenis jahitan "${gt.name}" berhasil dihapus permanen.`);
            }
        } catch {
            showToast('Terjadi kesalahan jaringan.', 'error');
        }
        setSaving(false);
    }

    return (
        <div
            style={{
                position: 'fixed',
                inset: 0,
                background: 'rgba(0, 0, 0, 0.68)',
                backdropFilter: 'blur(4px)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                zIndex: 1100,
                padding: '1rem',
            }}
            onClick={() => !saving && onClose()}
        >
            <div
                style={{
                    background: 'var(--bg-secondary)',
                    border: '1px solid var(--border-hover)',
                    borderRadius: '16px',
                    width: '100%',
                    maxWidth: '780px',
                    maxHeight: '90vh',
                    display: 'flex',
                    flexDirection: 'column',
                    boxShadow: 'var(--shadow-lg)',
                    overflow: 'hidden',
                }}
                onClick={(e) => e.stopPropagation()}
            >
                {/* Sticky Header */}
                <div style={{
                    padding: '1.1rem 1.35rem',
                    borderBottom: '1px solid var(--border-color)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    background: 'var(--bg-secondary)',
                }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                        <span className="material-icons-round" style={{ color: '#818cf8', fontSize: '1.35rem' }}>
                            tune
                        </span>
                        <div>
                            <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700 }}>
                                Atur Mesin, Investor & Tarif ROI
                            </h3>
                            <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                                Perubahan tarif hanya berlaku untuk input baru dan tidak mengubah riwayat lama.
                            </div>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={() => !saving && onClose()}
                        style={{ background: 'transparent', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer' }}
                    >
                        <span className="material-icons-round">close</span>
                    </button>
                </div>

                {/* Tabs + Inactive Toggle */}
                <div style={{
                    padding: '0.75rem 1.35rem',
                    borderBottom: '1px solid var(--border-color)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: '0.6rem',
                    background: 'var(--bg-primary)',
                }}>
                    <div style={{ display: 'flex', gap: '0.45rem' }}>
                        {[
                            { key: 'matrix', label: 'Matriks Tarif & Mesin', icon: 'precision_manufacturing' },
                            { key: 'garments', label: 'Jenis Jahitan', icon: 'checkroom' },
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
                                        gap: '0.35rem',
                                        padding: '0.45rem 0.85rem',
                                        borderRadius: '8px',
                                        border: active ? '1.5px solid #6366f1' : '1px solid var(--border-hover)',
                                        background: active ? 'rgba(99, 102, 241, 0.14)' : 'var(--bg-secondary)',
                                        color: active ? '#818cf8' : 'var(--text-secondary)',
                                        fontWeight: 700,
                                        fontSize: '0.82rem',
                                        cursor: 'pointer',
                                    }}
                                >
                                    <span className="material-icons-round" style={{ fontSize: '1rem' }}>{tab.icon}</span>
                                    {tab.label}
                                </button>
                            );
                        })}
                    </div>

                    <label style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.45rem',
                        fontSize: '0.78rem',
                        fontWeight: totalInactiveCount > 0 ? 700 : 500,
                        color: totalInactiveCount > 0 ? '#f59e0b' : 'var(--text-secondary)',
                        padding: totalInactiveCount > 0 ? '0.35rem 0.65rem' : '0.2rem 0',
                        borderRadius: '8px',
                        border: totalInactiveCount > 0 ? '1px solid rgba(245, 158, 11, 0.4)' : '1px solid transparent',
                        background: totalInactiveCount > 0 ? 'rgba(245, 158, 11, 0.14)' : 'transparent',
                        cursor: 'pointer',
                        userSelect: 'none',
                    }}>
                        <input
                            type="checkbox"
                            checked={showInactive}
                            onChange={(e) => setShowInactive(e.target.checked)}
                        />
                        <span>Tampilkan yang nonaktif</span>
                        {totalInactiveCount > 0 && (
                            <span style={{
                                padding: '0.08rem 0.42rem',
                                borderRadius: '999px',
                                background: '#f59e0b',
                                color: '#111827',
                                fontSize: '0.7rem',
                                fontWeight: 800,
                                lineHeight: 1.2,
                            }}>
                                {totalInactiveCount}
                            </span>
                        )}
                    </label>
                </div>

                {/* Scrollable Body */}
                <div style={{ padding: '1.2rem 1.35rem', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                    {activeTab === 'matrix' && (
                        <>
                            {/* Matriks Tarif Table */}
                            <div>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.6rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                                    <div>
                                        <h4 style={{ margin: 0, fontSize: '0.92rem', fontWeight: 700 }}>
                                            Matriks Tarif ROI (Rp / pcs)
                                        </h4>
                                        <p style={{ margin: '0.15rem 0 0', fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                                            Mesin dengan tarif Rp 0 untuk suatu jenis jahitan otomatis disembunyikan di kalkulator.
                                        </p>
                                    </div>
                                    <button
                                        type="button"
                                        disabled={saving || dirtyUpdates.length === 0}
                                        onClick={handleSaveRates}
                                        style={{
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: '0.35rem',
                                            padding: '0.5rem 0.95rem',
                                            borderRadius: '8px',
                                            border: 'none',
                                            background: dirtyUpdates.length > 0 ? 'var(--gradient-primary)' : 'var(--bg-primary)',
                                            color: dirtyUpdates.length > 0 ? '#fff' : 'var(--text-muted)',
                                            fontWeight: 700,
                                            fontSize: '0.82rem',
                                            cursor: dirtyUpdates.length > 0 ? 'pointer' : 'not-allowed',
                                            opacity: saving ? 0.65 : 1,
                                        }}
                                    >
                                        <span className="material-icons-round" style={{ fontSize: '1rem' }}>save</span>
                                        {saving ? 'Menyimpan...' : `Simpan Perubahan Tarif${dirtyUpdates.length > 0 ? ` (${dirtyUpdates.length})` : ''}`}
                                    </button>
                                </div>

                                <div style={{ overflowX: 'auto', border: '1px solid var(--border-color)', borderRadius: '10px', background: 'var(--bg-primary)' }}>
                                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
                                        <thead>
                                            <tr style={{ borderBottom: '1px solid var(--border-color)', background: 'var(--bg-secondary)' }}>
                                                <th style={{ textAlign: 'left', padding: '0.65rem 0.8rem', minWidth: '185px', fontWeight: 700 }}>
                                                    Mesin & Investor
                                                </th>
                                                {visibleGarments.map(gt => (
                                                    <th key={gt.id} style={{ textAlign: 'right', padding: '0.65rem 0.65rem', minWidth: '105px', fontWeight: 700 }}>
                                                        {gt.name}
                                                        {gt.is_active === 0 && (
                                                            <span style={{ display: 'block', fontSize: '0.65rem', color: '#f59e0b', fontWeight: 600 }}>Nonaktif</span>
                                                        )}
                                                    </th>
                                                ))}
                                                <th style={{ textAlign: 'right', padding: '0.65rem 0.8rem', minWidth: '125px', fontWeight: 700 }}>
                                                    Aksi
                                                </th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {visibleMachines.length === 0 ? (
                                                <tr>
                                                    <td colSpan={visibleGarments.length + 2} style={{ padding: '1rem', textAlign: 'center', color: 'var(--text-muted)' }}>
                                                        Belum ada mesin aktif. Tambahkan mesin baru di bawah.
                                                    </td>
                                                </tr>
                                            ) : visibleMachines.map(m => {
                                                const mKey = String(m.id);
                                                const isEditingThis = editingMachine && editingMachine.id === m.id;
                                                const invColor = investorColorMap[m.investor_name] || '#6366f1';

                                                return (
                                                    <tr key={m.id} style={{ borderBottom: '1px solid var(--border-color)', opacity: m.is_active === 1 ? 1 : 0.6 }}>
                                                        <td style={{ padding: '0.6rem 0.8rem', verticalAlign: 'middle' }}>
                                                            {isEditingThis ? (
                                                                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                                                                    <input
                                                                        type="text"
                                                                        value={editingMachine.machine_name}
                                                                        onChange={(e) => setEditingMachine(prev => ({ ...prev, machine_name: e.target.value }))}
                                                                        placeholder="Nama Mesin"
                                                                        style={{ ...inputStyle, padding: '0.32rem 0.5rem', fontSize: '0.78rem' }}
                                                                    />
                                                                    <input
                                                                        type="text"
                                                                        list="roi-investor-list"
                                                                        value={editingMachine.investor_name}
                                                                        onChange={(e) => setEditingMachine(prev => ({ ...prev, investor_name: e.target.value }))}
                                                                        placeholder="Investor"
                                                                        style={{ ...inputStyle, padding: '0.32rem 0.5rem', fontSize: '0.78rem' }}
                                                                    />
                                                                </div>
                                                            ) : (
                                                                <div>
                                                                    <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>
                                                                        {m.machine_name}
                                                                    </div>
                                                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', marginTop: '0.2rem' }}>
                                                                        <span style={{
                                                                            display: 'inline-block',
                                                                            padding: '0.1rem 0.45rem',
                                                                            borderRadius: '999px',
                                                                            fontSize: '0.7rem',
                                                                            fontWeight: 700,
                                                                            background: `${invColor}22`,
                                                                            color: invColor,
                                                                        }}>
                                                                            {m.investor_name}
                                                                        </span>
                                                                        {m.is_active === 0 && (
                                                                            <span style={{ fontSize: '0.68rem', color: '#f59e0b', fontWeight: 700 }}>
                                                                                • Nonaktif
                                                                            </span>
                                                                        )}
                                                                    </div>
                                                                </div>
                                                            )}
                                                        </td>

                                                        {visibleGarments.map(gt => {
                                                            const gKey = String(gt.id);
                                                            const valStr = rateDraft[mKey]?.[gKey] ?? '0';
                                                            const orig = Number(savedRates[mKey]?.[gKey] ?? 0);
                                                            const cur = Math.max(0, parseInt(valStr, 10) || 0);
                                                            const isDirty = cur !== orig;

                                                            return (
                                                                <td key={gt.id} style={{ padding: '0.5rem 0.6rem', textAlign: 'right' }}>
                                                                    <input
                                                                        type="number"
                                                                        min="0"
                                                                        value={valStr}
                                                                        onChange={(e) => {
                                                                            const v = e.target.value;
                                                                            setRateDraft(prev => ({
                                                                                ...prev,
                                                                                [mKey]: { ...(prev[mKey] || {}), [gKey]: v },
                                                                            }));
                                                                        }}
                                                                        style={{
                                                                            ...inputStyle,
                                                                            width: '88px',
                                                                            padding: '0.35rem 0.5rem',
                                                                            textAlign: 'right',
                                                                            fontWeight: isDirty ? 700 : 500,
                                                                            border: isDirty ? '1.5px solid #6366f1' : '1px solid var(--border-hover)',
                                                                            background: isDirty ? 'rgba(99, 102, 241, 0.1)' : 'var(--bg-secondary)',
                                                                        }}
                                                                    />
                                                                </td>
                                                            );
                                                        })}

                                                        <td style={{ padding: '0.5rem 0.8rem', textAlign: 'right', whiteSpace: 'nowrap' }}>
                                                            {isEditingThis ? (
                                                                <div style={{ display: 'inline-flex', gap: '0.3rem' }}>
                                                                    <button
                                                                        type="button"
                                                                        disabled={saving}
                                                                        onClick={handleSaveEditMachine}
                                                                        style={{ padding: '0.3rem 0.55rem', borderRadius: '6px', border: 'none', background: '#10b981', color: '#fff', fontSize: '0.72rem', fontWeight: 700, cursor: 'pointer' }}
                                                                    >
                                                                        Simpan
                                                                    </button>
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => setEditingMachine(null)}
                                                                        style={{ padding: '0.3rem 0.55rem', borderRadius: '6px', border: '1px solid var(--border-hover)', background: 'transparent', color: 'var(--text-secondary)', fontSize: '0.72rem', fontWeight: 600, cursor: 'pointer' }}
                                                                    >
                                                                        Batal
                                                                    </button>
                                                                </div>
                                                            ) : (
                                                                <div style={{ display: 'inline-flex', gap: '0.3rem' }}>
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => setEditingMachine({ id: m.id, investor_name: m.investor_name, machine_name: m.machine_name })}
                                                                        title="Edit nama mesin / investor"
                                                                        style={{ padding: '0.3rem 0.5rem', borderRadius: '6px', border: '1px solid var(--border-hover)', background: 'transparent', color: 'var(--text-secondary)', fontSize: '0.72rem', fontWeight: 600, cursor: 'pointer' }}
                                                                    >
                                                                        Edit
                                                                    </button>
                                                                    <button
                                                                        type="button"
                                                                        disabled={saving}
                                                                        onClick={() => handleToggleMachineActive(m)}
                                                                        style={{
                                                                            padding: '0.3rem 0.5rem',
                                                                            borderRadius: '6px',
                                                                            border: `1px solid ${m.is_active === 1 ? 'rgba(245,158,11,0.4)' : 'rgba(16,185,129,0.4)'}`,
                                                                            background: m.is_active === 1 ? 'rgba(245,158,11,0.1)' : 'rgba(16,185,129,0.1)',
                                                                            color: m.is_active === 1 ? '#f59e0b' : '#10b981',
                                                                            fontSize: '0.72rem',
                                                                            fontWeight: 700,
                                                                            cursor: 'pointer',
                                                                        }}
                                                                    >
                                                                        {m.is_active === 1 ? 'Nonaktifkan' : 'Aktifkan'}
                                                                    </button>
                                                                    <button
                                                                        type="button"
                                                                        disabled={saving}
                                                                        onClick={() => handleDeleteMachine(m)}
                                                                        title="Hapus mesin permanen"
                                                                        style={{
                                                                            display: 'inline-flex',
                                                                            alignItems: 'center',
                                                                            justifyContent: 'center',
                                                                            padding: '0.28rem 0.42rem',
                                                                            borderRadius: '6px',
                                                                            border: '1px solid rgba(239,68,68,0.4)',
                                                                            background: 'rgba(239,68,68,0.1)',
                                                                            color: '#ef4444',
                                                                            cursor: 'pointer',
                                                                        }}
                                                                    >
                                                                        <span className="material-icons-round" style={{ fontSize: '0.95rem' }}>delete_outline</span>
                                                                    </button>
                                                                </div>
                                                            )}
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            </div>

                            {/* Form Tambah Mesin / Investor Baru */}
                            <form
                                onSubmit={handleAddMachine}
                                style={{
                                    padding: '1rem',
                                    borderRadius: '12px',
                                    border: '1px solid var(--border-color)',
                                    background: 'var(--bg-primary)',
                                    display: 'flex',
                                    flexDirection: 'column',
                                    gap: '0.85rem',
                                }}
                            >
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontWeight: 700, fontSize: '0.9rem' }}>
                                    <span className="material-icons-round" style={{ fontSize: '1.1rem', color: '#10b981' }}>add_circle_outline</span>
                                    Tambah Mesin / Investor Baru
                                </div>

                                <datalist id="roi-investor-list">
                                    {existingInvestors.map(inv => (
                                        <option key={inv} value={inv} />
                                    ))}
                                </datalist>

                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '0.75rem' }}>
                                    <div>
                                        <label style={labelStyle}>Nama Investor *</label>
                                        <input
                                            type="text"
                                            list="roi-investor-list"
                                            required
                                            placeholder="Pilih atau ketik nama baru, mis: Budi"
                                            value={newMachineInvestor}
                                            onChange={(e) => setNewMachineInvestor(e.target.value)}
                                            style={inputStyle}
                                        />
                                        {existingInvestors.length > 0 && (
                                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', marginTop: '0.4rem' }}>
                                                {existingInvestors.map(inv => {
                                                    const selected = newMachineInvestor.trim().toLowerCase() === inv.toLowerCase();
                                                    return (
                                                        <button
                                                            type="button"
                                                            key={inv}
                                                            onClick={() => setNewMachineInvestor(inv)}
                                                            style={{
                                                                padding: '0.18rem 0.55rem',
                                                                borderRadius: '999px',
                                                                fontSize: '0.72rem',
                                                                fontWeight: 700,
                                                                border: selected ? '1px solid #6366f1' : '1px solid var(--border-hover)',
                                                                background: selected ? 'rgba(99,102,241,0.18)' : 'var(--bg-secondary)',
                                                                color: selected ? '#818cf8' : 'var(--text-secondary)',
                                                                cursor: 'pointer',
                                                            }}
                                                        >
                                                            {inv}
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                        )}
                                    </div>

                                    <div>
                                        <label style={labelStyle}>Nama Mesin *</label>
                                        <input
                                            type="text"
                                            required
                                            placeholder="Contoh: Mesin Bordir"
                                            value={newMachineName}
                                            onChange={(e) => setNewMachineName(e.target.value)}
                                            style={inputStyle}
                                        />
                                    </div>
                                </div>

                                <div>
                                    <label style={labelStyle}>
                                        Tarif ROI per Jenis Jahitan (Rp/pcs)
                                    </label>
                                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(155px, 1fr))', gap: '0.6rem' }}>
                                        {activeGarments.map(gt => (
                                            <div key={gt.id} style={{ padding: '0.5rem 0.65rem', borderRadius: '8px', background: 'var(--bg-secondary)', border: '1px solid var(--border-color)' }}>
                                                <div style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>
                                                    {gt.name}
                                                </div>
                                                <input
                                                    type="number"
                                                    min="0"
                                                    placeholder="0"
                                                    value={newMachineRates[String(gt.id)] ?? ''}
                                                    onChange={(e) => setNewMachineRates(prev => ({ ...prev, [String(gt.id)]: e.target.value }))}
                                                    style={{ ...inputStyle, padding: '0.35rem 0.5rem', textAlign: 'right' }}
                                                />
                                            </div>
                                        ))}
                                    </div>
                                    <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '0.35rem' }}>
                                        Isi 0 jika mesin tidak digunakan untuk jenis jahitan tersebut.
                                    </div>
                                </div>

                                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                                    <button
                                        type="submit"
                                        disabled={saving}
                                        style={{
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: '0.35rem',
                                            padding: '0.52rem 1rem',
                                            borderRadius: '8px',
                                            border: 'none',
                                            background: 'var(--gradient-green)',
                                            color: '#fff',
                                            fontWeight: 700,
                                            fontSize: '0.84rem',
                                            cursor: 'pointer',
                                        }}
                                    >
                                        <span className="material-icons-round" style={{ fontSize: '1rem' }}>add</span>
                                        {saving ? 'Menyimpan...' : 'Tambah Mesin'}
                                    </button>
                                </div>
                            </form>
                        </>
                    )}

                    {activeTab === 'garments' && (
                        <>
                            {/* Daftar Jenis Jahitan */}
                            <div>
                                <h4 style={{ margin: '0 0 0.6rem', fontSize: '0.92rem', fontWeight: 700 }}>
                                    Daftar Jenis Jahitan
                                </h4>
                                <div style={{ border: '1px solid var(--border-color)', borderRadius: '10px', overflow: 'hidden', background: 'var(--bg-primary)' }}>
                                    {visibleGarments.length === 0 ? (
                                        <div style={{ padding: '1rem', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.84rem' }}>
                                            Belum ada jenis jahitan aktif.
                                        </div>
                                    ) : visibleGarments.map((gt, idx) => {
                                        const isEditingThis = editingGarment && editingGarment.id === gt.id;
                                        return (
                                            <div
                                                key={gt.id}
                                                style={{
                                                    display: 'flex',
                                                    justifyContent: 'space-between',
                                                    alignItems: 'center',
                                                    gap: '0.75rem',
                                                    padding: '0.7rem 0.9rem',
                                                    borderTop: idx > 0 ? '1px solid var(--border-color)' : 'none',
                                                    opacity: gt.is_active === 1 ? 1 : 0.65,
                                                }}
                                            >
                                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', flex: 1 }}>
                                                    {isEditingThis ? (
                                                        <input
                                                            type="text"
                                                            value={editingGarment.name}
                                                            onChange={(e) => setEditingGarment(prev => ({ ...prev, name: e.target.value }))}
                                                            style={{ ...inputStyle, maxWidth: '280px', padding: '0.35rem 0.6rem' }}
                                                        />
                                                    ) : (
                                                        <>
                                                            <span style={{ fontWeight: 700, fontSize: '0.88rem' }}>{gt.name}</span>
                                                            <span style={{
                                                                padding: '0.12rem 0.5rem',
                                                                borderRadius: '999px',
                                                                fontSize: '0.68rem',
                                                                fontWeight: 700,
                                                                background: gt.is_active === 1 ? 'rgba(16,185,129,0.14)' : 'rgba(245,158,11,0.14)',
                                                                color: gt.is_active === 1 ? '#10b981' : '#f59e0b',
                                                            }}>
                                                                {gt.is_active === 1 ? 'Aktif' : 'Nonaktif'}
                                                            </span>
                                                        </>
                                                    )}
                                                </div>

                                                <div style={{ display: 'inline-flex', gap: '0.35rem' }}>
                                                    {isEditingThis ? (
                                                        <>
                                                            <button
                                                                type="button"
                                                                disabled={saving}
                                                                onClick={handleSaveEditGarment}
                                                                style={{ padding: '0.32rem 0.6rem', borderRadius: '6px', border: 'none', background: '#10b981', color: '#fff', fontSize: '0.74rem', fontWeight: 700, cursor: 'pointer' }}
                                                            >
                                                                Simpan
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => setEditingGarment(null)}
                                                                style={{ padding: '0.32rem 0.6rem', borderRadius: '6px', border: '1px solid var(--border-hover)', background: 'transparent', color: 'var(--text-secondary)', fontSize: '0.74rem', fontWeight: 600, cursor: 'pointer' }}
                                                            >
                                                                Batal
                                                            </button>
                                                        </>
                                                    ) : (
                                                        <>
                                                            <button
                                                                type="button"
                                                                onClick={() => setEditingGarment({ id: gt.id, name: gt.name })}
                                                                style={{ padding: '0.32rem 0.6rem', borderRadius: '6px', border: '1px solid var(--border-hover)', background: 'transparent', color: 'var(--text-secondary)', fontSize: '0.74rem', fontWeight: 600, cursor: 'pointer' }}
                                                            >
                                                                Edit Nama
                                                            </button>
                                                            <button
                                                                type="button"
                                                                disabled={saving}
                                                                onClick={() => handleToggleGarmentActive(gt)}
                                                                style={{
                                                                    padding: '0.32rem 0.6rem',
                                                                    borderRadius: '6px',
                                                                    border: `1px solid ${gt.is_active === 1 ? 'rgba(245,158,11,0.4)' : 'rgba(16,185,129,0.4)'}`,
                                                                    background: gt.is_active === 1 ? 'rgba(245,158,11,0.1)' : 'rgba(16,185,129,0.1)',
                                                                    color: gt.is_active === 1 ? '#f59e0b' : '#10b981',
                                                                    fontSize: '0.74rem',
                                                                    fontWeight: 700,
                                                                    cursor: 'pointer',
                                                                }}
                                                            >
                                                                {gt.is_active === 1 ? 'Nonaktifkan' : 'Aktifkan'}
                                                            </button>
                                                            <button
                                                                type="button"
                                                                disabled={saving}
                                                                onClick={() => handleDeleteGarment(gt)}
                                                                title="Hapus jenis jahitan permanen"
                                                                style={{
                                                                    display: 'inline-flex',
                                                                    alignItems: 'center',
                                                                    justifyContent: 'center',
                                                                    padding: '0.3rem 0.45rem',
                                                                    borderRadius: '6px',
                                                                    border: '1px solid rgba(239,68,68,0.4)',
                                                                    background: 'rgba(239,68,68,0.1)',
                                                                    color: '#ef4444',
                                                                    cursor: 'pointer',
                                                                }}
                                                            >
                                                                <span className="material-icons-round" style={{ fontSize: '0.98rem' }}>delete_outline</span>
                                                            </button>
                                                        </>
                                                    )}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>

                            {/* Form Tambah Jenis Jahitan Baru */}
                            <form
                                onSubmit={handleAddGarment}
                                style={{
                                    padding: '1rem',
                                    borderRadius: '12px',
                                    border: '1px solid var(--border-color)',
                                    background: 'var(--bg-primary)',
                                    display: 'flex',
                                    flexDirection: 'column',
                                    gap: '0.85rem',
                                }}
                            >
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontWeight: 700, fontSize: '0.9rem' }}>
                                    <span className="material-icons-round" style={{ fontSize: '1.1rem', color: '#818cf8' }}>add_circle_outline</span>
                                    Tambah Jenis Jahitan Baru
                                </div>

                                <div>
                                    <label style={labelStyle}>Nama Jenis Jahitan *</label>
                                    <input
                                        type="text"
                                        required
                                        placeholder="Contoh: Kemeja PDH, Hoodie, Jaket"
                                        value={newGarmentName}
                                        onChange={(e) => setNewGarmentName(e.target.value)}
                                        style={inputStyle}
                                    />
                                </div>

                                <div>
                                    <label style={labelStyle}>Tarif ROI per Mesin Aktif (Rp/pcs)</label>
                                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(185px, 1fr))', gap: '0.6rem' }}>
                                        {activeMachines.map(m => (
                                            <div key={m.id} style={{ padding: '0.5rem 0.65rem', borderRadius: '8px', background: 'var(--bg-secondary)', border: '1px solid var(--border-color)' }}>
                                                <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                                                    {m.machine_name}
                                                </div>
                                                <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginBottom: '0.3rem' }}>
                                                    Investor: {m.investor_name}
                                                </div>
                                                <input
                                                    type="number"
                                                    min="0"
                                                    placeholder="0"
                                                    value={newGarmentRates[String(m.id)] ?? ''}
                                                    onChange={(e) => setNewGarmentRates(prev => ({ ...prev, [String(m.id)]: e.target.value }))}
                                                    style={{ ...inputStyle, padding: '0.35rem 0.5rem', textAlign: 'right' }}
                                                />
                                            </div>
                                        ))}
                                    </div>
                                    <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '0.35rem' }}>
                                        Isi 0 jika mesin tidak dipakai untuk jenis jahitan ini.
                                    </div>
                                </div>

                                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                                    <button
                                        type="submit"
                                        disabled={saving}
                                        style={{
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: '0.35rem',
                                            padding: '0.52rem 1rem',
                                            borderRadius: '8px',
                                            border: 'none',
                                            background: 'var(--gradient-primary)',
                                            color: '#fff',
                                            fontWeight: 700,
                                            fontSize: '0.84rem',
                                            cursor: 'pointer',
                                        }}
                                    >
                                        <span className="material-icons-round" style={{ fontSize: '1rem' }}>add</span>
                                        {saving ? 'Menyimpan...' : 'Tambah Jenis Jahitan'}
                                    </button>
                                </div>
                            </form>
                        </>
                    )}
                </div>
            </div>
        </div>
    );
}
