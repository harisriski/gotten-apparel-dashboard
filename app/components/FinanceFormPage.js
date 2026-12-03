'use client';

import { useState, useEffect, useMemo } from 'react';

// ── Kategori HPP Khusus Industri Apparel / Konveksi ──────────────────────────
const HPP_CATEGORIES = [
    { value: 'Kain', label: 'Kain' },
    { value: 'Print', label: 'Print' },
    { value: 'Kaos', label: 'Kaos' },
    { value: 'Sablon', label: 'Sablon' },
    { value: 'Jahit', label: 'Jahit' },
    { value: 'Kain Celana', label: 'Kain Celana' },
    { value: 'Jahit Celana', label: 'Jahit Celana' },
    { value: 'Packing', label: 'Packing' },
    { value: 'Kirim', label: 'Kirim' },
    { value: 'Persediaan', label: 'Persediaan' },
    { value: 'Lain-lain', label: 'Lain-lain' },
];

const INVESTOR_COLORS = ['#3b82f6', '#10b981', '#8b5cf6', '#f59e0b', '#ec4899', '#06b6d4'];

function formatCurrency(num) {
    return 'Rp ' + (num || 0).toLocaleString('id-ID');
}

function parseHppDetails(raw) {
    if (!raw) return null;
    if (typeof raw === 'object') return raw;
    try { return JSON.parse(raw); } catch { return null; }
}

export default function FinanceFormPage({ editTx, onSave, onCancel }) {
    const isEdit = !!editTx;
    const isDpEdit = isEdit && editTx.type === 'dp';
    const isOrderTx = isEdit && (editTx.type === 'dp' || editTx.type === 'pelunasan');
    const parsedEditHpp = useMemo(() => parseHppDetails(editTx?.hpp_details), [editTx?.hpp_details]);
    const editSewingMode = isEdit ? (parsedEditHpp?.mode || null) : null;

    const [data, setData] = useState(() => {
        if (isEdit) {
            return {
                ...editTx,
                txType: editTx.tx_type || (editTx.amount_in > 0 ? 'debit' : 'kredit'),
                customer: editTx.customer || '',
                category_group: editTx.category_group || 'HPP',
                category: editTx.category || '',
                category_sub: editTx.category_sub || '',
                linked_order: editTx.order_id || '',
                description: parsedEditHpp?.note !== undefined ? parsedEditHpp.note : (editTx.description || ''),
            };
        }
        return {
            date: new Date().toISOString().split('T')[0],
            description: '',
            customer: '',
            category_group: 'HPP',
            category: '',
            category_sub: '',
            amount_in: '',
            amount_out: '',
            txType: 'kredit',
            linked_order: '',
        };
    });

    // ROI Config & Sewing HPP (Eksternal & Internal) states
    const [roiConfig, setRoiConfig] = useState(null);
    const [useExternal, setUseExternal] = useState(() => editSewingMode === 'eksternal');
    const [useInternal, setUseInternal] = useState(() => editSewingMode === 'internal');
    const [externalRows, setExternalRows] = useState(() => {
        if (editSewingMode === 'eksternal') {
            return [{
                key: 'ext-1',
                tailor_name: parsedEditHpp?.tailor_name || '',
                qty: parsedEditHpp?.qty !== undefined ? String(parsedEditHpp.qty) : '',
                amount: editTx?.amount_out !== undefined ? String(editTx.amount_out) : '',
            }];
        }
        return [{ key: 'ext-1', tailor_name: '', qty: '', amount: '' }];
    });
    const [internalGarmentId, setInternalGarmentId] = useState(() => (
        parsedEditHpp?.mode === 'internal' && parsedEditHpp?.garmentTypeId
            ? String(parsedEditHpp.garmentTypeId)
            : ''
    ));
    const [internalQty, setInternalQty] = useState(() => (
        parsedEditHpp?.mode === 'internal' && parsedEditHpp?.qty !== undefined
            ? String(parsedEditHpp.qty)
            : ''
    ));
    const [internalMachineQtys, setInternalMachineQtys] = useState(() => {
        if (parsedEditHpp?.mode === 'internal' && Array.isArray(parsedEditHpp.machines)) {
            const map = {};
            for (const m of parsedEditHpp.machines) {
                map[String(m.machine_id)] = m.qty !== undefined ? String(m.qty) : '0';
            }
            return map;
        }
        return {};
    });
    const [internalAmount, setInternalAmount] = useState(() => (
        parsedEditHpp?.mode === 'internal'
            ? String(editTx?.amount_out ?? 0)
            : ''
    ));
    const [submitError, setSubmitError] = useState('');

    // For DP edits: load existing payments from the order
    const [newPayment, setNewPayment] = useState('');
    const [orderInfo, setOrderInfo] = useState(null);

    // Active orders for dropdown (status: baru & proses)
    const [activeOrders, setActiveOrders] = useState([]);
    const [loadingOrders, setLoadingOrders] = useState(false);
    const [selectedOrderInfo, setSelectedOrderInfo] = useState(null);

    useEffect(() => {
        if (isOrderTx) return;
        fetch('/api/expenses/roi-config')
            .then(r => r.json())
            .then(cfg => {
                if (cfg && Array.isArray(cfg.garmentTypes)) {
                    setRoiConfig(cfg);
                    if (!internalGarmentId) {
                        const active = cfg.garmentTypes.filter(g => g.is_active === 1);
                        if (active.length > 0) {
                            const isCelanaCat = data.category === 'Jahit Celana';
                            const preferred = isCelanaCat
                                ? (active.find(g => g.name.toLowerCase().includes('celana')) || active[0])
                                : active[0];
                            setInternalGarmentId(String(preferred.id));
                        }
                    }
                }
            })
            .catch(err => console.error('Failed to fetch roi-config:', err));
    }, [isOrderTx]);

    useEffect(() => {
        if (isDpEdit && editTx.order_id) {
            fetch(`/api/orders/${editTx.order_id}`)
                .then(r => r.json())
                .then(order => {
                    setOrderInfo(order);
                    setData(prev => ({ ...prev, amount_in: order.dp || editTx.amount_in }));
                })
                .catch(err => console.error(err));
        }
    }, [isDpEdit, editTx?.order_id, editTx?.amount_in]);

    // Fetch active orders for dropdown
    useEffect(() => {
        if (isOrderTx) return;
        setLoadingOrders(true);
        fetch('/api/orders')
            .then(r => r.json())
            .then(orders => {
                const filtered = orders.filter(o =>
                    o.status === 'baru' || o.status === 'proses' || (isEdit && o.id === editTx?.order_id)
                );
                setActiveOrders(filtered);
                setLoadingOrders(false);
            })
            .catch(err => {
                console.error(err);
                setLoadingOrders(false);
            });
    }, [isOrderTx]);

    // When linked_order changes, compute HPP ceiling and project financials
    useEffect(() => {
        if (!data.linked_order) {
            setSelectedOrderInfo(null);
            return;
        }
        const order = activeOrders.find(o => o.id === data.linked_order);
        if (order) {
            fetch(`/api/finance`)
                .then(r => r.json())
                .then(finData => {
                    const txs = finData.transactions || [];
                    // HPP yang sudah pernah tercatat untuk order ini, exclude transaksi yang sedang diedit jika mode edit
                    const existingHpp = txs
                        .filter(t => t.order_id === order.id && t.category_group === 'HPP' && (!isEdit || t.id !== editTx?.id))
                        .reduce((sum, t) => sum + (t.amount_out || 0), 0);

                    const orderPrice = Number(order.price) || 0;
                    const sisaPlafon = Math.max(0, orderPrice - existingHpp);
                    const estimasiLaba = orderPrice - existingHpp;

                    setSelectedOrderInfo({
                        ...order,
                        orderPrice,
                        existingHpp,
                        sisaPlafon,
                        estimasiLaba,
                    });
                    setData(prev => ({ ...prev, customer: order.customer || '' }));
                })
                .catch(() => {
                    const orderPrice = Number(order.price) || 0;
                    setSelectedOrderInfo({
                        ...order,
                        orderPrice,
                        existingHpp: 0,
                        sisaPlafon: orderPrice,
                        estimasiLaba: orderPrice,
                    });
                    setData(prev => ({ ...prev, customer: order.customer || '' }));
                });
        }
    }, [data.linked_order, activeOrders, isEdit, editTx?.id]);

    const [saving, setSaving] = useState(false);
    const [errors, setErrors] = useState({});

    const isSewingCategory = !isOrderTx && (data.category === 'Jahit' || data.category === 'Jahit Celana');
    const useSewingUi = isSewingCategory && (!isEdit || editSewingMode !== null);

    // Active garments & machines for Internal ROI preview
    const activeGarments = useMemo(() => (
        (roiConfig?.garmentTypes || []).filter(g => g.is_active === 1)
    ), [roiConfig]);

    const effectiveGarmentId = useMemo(() => {
        if (internalGarmentId && (roiConfig?.garmentTypes || []).some(g => String(g.id) === String(internalGarmentId))) {
            return String(internalGarmentId);
        }
        return activeGarments[0] ? String(activeGarments[0].id) : '';
    }, [internalGarmentId, roiConfig, activeGarments]);

    const selectedGarmentObj = useMemo(() => (
        (roiConfig?.garmentTypes || []).find(g => String(g.id) === String(effectiveGarmentId)) || null
    ), [roiConfig, effectiveGarmentId]);

    // Helper: fill all active machines (>0 rate) with a uniform qty
    function applyUniformInternalQty(qtyStr, garmentId) {
        const gId = garmentId || effectiveGarmentId;
        const machines = roiConfig?.machines || [];
        const rates = roiConfig?.rates || {};
        const nextMap = {};
        for (const m of machines) {
            if (m.is_active !== 1) continue;
            const rate = Number(rates[String(m.id)]?.[String(gId)] ?? 0);
            if (rate > 0) {
                nextMap[String(m.id)] = qtyStr;
            }
        }
        setInternalMachineQtys(nextMap);
    }

    // Live ROI breakdown for Internal Sewing
    const internalRoiCalc = useMemo(() => {
        if (!useSewingUi || !useInternal || !roiConfig || !effectiveGarmentId) {
            return { groups: [], grandTotal: 0, flatMachines: [], totalMachineQty: 0 };
        }
        const rates = roiConfig.rates || {};
        const groupMap = new Map();
        const groups = [];
        const flatMachines = [];

        for (const m of roiConfig.machines || []) {
            if (m.is_active !== 1) continue;
            const rate = Math.max(0, Number(rates[String(m.id)]?.[String(effectiveGarmentId)] ?? 0));
            if (rate <= 0) continue; // Sembunyikan mesin dengan tarif 0 untuk jenis jahitan terpilih

            const mKey = String(m.id);
            const rawQ = internalMachineQtys[mKey];
            const qty = rawQ !== undefined ? Math.max(0, parseInt(rawQ, 10) || 0) : Math.max(0, parseInt(internalQty, 10) || 0);
            const subtotal = qty * rate;

            const item = {
                machine_id: m.id,
                machine_name: m.machine_name,
                investor_name: m.investor_name,
                rate,
                qty,
                subtotal,
            };
            flatMachines.push(item);

            if (!groupMap.has(m.investor_name)) {
                const grp = {
                    investor: m.investor_name,
                    color: INVESTOR_COLORS[groups.length % INVESTOR_COLORS.length],
                    items: [],
                    total: 0,
                };
                groupMap.set(m.investor_name, grp);
                groups.push(grp);
            }
            const grp = groupMap.get(m.investor_name);
            grp.items.push(item);
            grp.total += subtotal;
        }

        const grandTotal = groups.reduce((s, g) => s + g.total, 0);
        const masterQ = Math.max(0, parseInt(internalQty, 10) || 0);
        const maxMachineQ = flatMachines.reduce((mx, it) => Math.max(mx, it.qty), 0);
        return { groups, grandTotal, flatMachines, totalMachineQty: masterQ || maxMachineQ };
    }, [useSewingUi, useInternal, roiConfig, effectiveGarmentId, internalMachineQtys, internalQty]);

    const externalTotalAmount = useMemo(() => (
        useExternal
            ? externalRows.reduce((s, r) => s + (parseInt(r.amount, 10) || 0), 0)
            : 0
    ), [useExternal, externalRows]);

    const externalTotalQty = useMemo(() => (
        useExternal
            ? externalRows.reduce((s, r) => s + (parseInt(r.qty, 10) || 0), 0)
            : 0
    ), [useExternal, externalRows]);

    const internalAmountNum = useInternal ? (parseInt(internalAmount || '0', 10) || 0) : 0;
    const internalQtyNum = useInternal ? (parseInt(internalQty, 10) || internalRoiCalc.totalMachineQty || 0) : 0;
    const totalSewingQty = externalTotalQty + internalQtyNum;

    // Validasi plafon HPP
    const amountOutNum = useSewingUi
        ? (externalTotalAmount + internalAmountNum)
        : (Number(data.amount_out) || 0);
    const isExceedingPlafon = Boolean(selectedOrderInfo && amountOutNum > selectedOrderInfo.sisaPlafon);

    const blockNegativeAndExponent = (e) => {
        if (['-', '+', 'e', 'E'].includes(e.key)) {
            e.preventDefault();
        }
    };

    function validate() {
        const errs = {};
        if (!data.date) errs.date = 'Tanggal wajib diisi';

        if (!isOrderTx) {
            if (!data.linked_order) {
                errs.linked_order = 'Pilih pesanan / project (wajib untuk mencatat HPP)';
            }
            if (!data.category) {
                errs.category = 'Kategori HPP wajib dipilih';
            }
        }

        if (useSewingUi) {
            if (!useExternal && !useInternal) {
                errs.sewing = 'Centang minimal satu jenis jahit: Jahit Eksternal atau Jahit Internal.';
            }
            if (useExternal) {
                if (externalRows.length === 0) {
                    errs.external = 'Tambahkan minimal 1 penjahit eksternal.';
                } else {
                    for (const row of externalRows) {
                        if (!row.tailor_name?.trim()) {
                            errs.external = 'Nama penjahit eksternal wajib diisi pada semua baris.';
                            break;
                        }
                        if ((parseInt(row.qty, 10) || 0) <= 0) {
                            errs.external = `Qty jahit untuk "${row.tailor_name.trim()}" harus lebih dari 0.`;
                            break;
                        }
                        if ((parseInt(row.amount, 10) || 0) <= 0) {
                            errs.external = `Nominal pengeluaran untuk "${row.tailor_name.trim()}" harus lebih dari 0.`;
                            break;
                        }
                    }
                }
            }
            if (useInternal) {
                if (!effectiveGarmentId) {
                    errs.internal = 'Pilih jenis jahitan untuk Jahit Internal.';
                } else if (!internalRoiCalc.flatMachines.some(m => m.qty > 0)) {
                    errs.internal = 'Isi Qty jahit internal minimal pada 1 mesin (> 0).';
                } else if (internalAmount !== '' && (parseInt(internalAmount, 10) < 0 || Number.isNaN(parseInt(internalAmount, 10)))) {
                    errs.internal = 'Nominal pengeluaran internal tidak boleh negatif.';
                }
            }
            if (!isDpEdit && isExceedingPlafon) {
                errs.amount = `Total nominal melebihi sisa plafon anggaran proyek (Maksimal ${formatCurrency(selectedOrderInfo.sisaPlafon)}).`;
            }
            return errs;
        }

        if (!data.description?.trim()) errs.description = 'Keterangan pengeluaran wajib diisi';

        const amount = data.txType === 'debit'
            ? parseInt(data.amount_in, 10) || 0
            : parseInt(data.amount_out, 10) || 0;
        if (!isDpEdit && amount <= 0) errs.amount = 'Jumlah harus lebih dari 0 (tidak boleh minus atau 0)';

        if (!isDpEdit && isExceedingPlafon) {
            errs.amount = `Nominal melebihi sisa plafon anggaran proyek (Maksimal ${formatCurrency(selectedOrderInfo.sisaPlafon)}).`;
        }

        return errs;
    }

    async function handleSubmit(e) {
        e.preventDefault();
        setSubmitError('');
        const errs = validate();
        setErrors(errs);
        if (Object.keys(errs).length > 0) return;

        setSaving(true);
        try {
            let res;
            if (useSewingUi) {
                const extraNote = (data.description || '').trim();
                const catLabel = data.category || 'Jahit';

                const buildExternalItem = (row) => {
                    const q = parseInt(row.qty, 10) || 0;
                    const amt = parseInt(row.amount, 10) || 0;
                    const tailor = row.tailor_name.trim();
                    const baseDesc = `${catLabel} Eksternal — ${tailor} (${q} pcs)`;
                    return {
                        date: data.date,
                        description: extraNote ? `${baseDesc} • ${extraNote}` : baseDesc,
                        customer: data.customer,
                        category_group: 'HPP',
                        category: catLabel,
                        category_sub: 'Eksternal',
                        tx_type: 'kredit',
                        amount_in: 0,
                        amount_out: amt,
                        linked_order: data.linked_order || '',
                        hpp_details: {
                            mode: 'eksternal',
                            tailor_name: tailor,
                            qty: q,
                            note: extraNote,
                        },
                    };
                };

                const buildInternalItem = () => {
                    const garmentName = selectedGarmentObj?.name || 'Jersey';
                    const qMaster = parseInt(internalQty, 10) || internalRoiCalc.totalMachineQty || 0;
                    const baseDesc = `${catLabel} Internal — ${garmentName} (${qMaster} pcs)`;
                    return {
                        date: data.date,
                        description: extraNote ? `${baseDesc} • ${extraNote}` : baseDesc,
                        customer: data.customer,
                        category_group: 'HPP',
                        category: catLabel,
                        category_sub: 'Internal',
                        tx_type: 'kredit',
                        amount_in: 0,
                        amount_out: internalAmountNum,
                        linked_order: data.linked_order || '',
                        hpp_details: {
                            mode: 'internal',
                            garmentTypeId: parseInt(effectiveGarmentId, 10) || null,
                            garmentType: garmentName,
                            qty: qMaster,
                            machines: internalRoiCalc.flatMachines.map(m => ({
                                machine_id: m.machine_id,
                                machine_name: m.machine_name,
                                investor_name: m.investor_name,
                                rate: m.rate,
                                qty: m.qty,
                                subtotal: m.subtotal,
                            })),
                            roi_total: internalRoiCalc.grandTotal,
                            note: extraNote,
                        },
                    };
                };

                if (isEdit) {
                    const payload = editSewingMode === 'eksternal'
                        ? buildExternalItem(externalRows[0])
                        : buildInternalItem();
                    payload.id = data.id;
                    res = await fetch('/api/finance', {
                        method: 'PUT',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify(payload),
                    });
                } else {
                    const items = [];
                    if (useExternal) {
                        for (const row of externalRows) {
                            items.push(buildExternalItem(row));
                        }
                    }
                    if (useInternal) {
                        items.push(buildInternalItem());
                    }
                    res = await fetch('/api/finance', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ items }),
                    });
                }
            } else {
                const payload = {
                    date: data.date,
                    description: data.description,
                    customer: data.customer,
                    category_group: 'HPP',
                    category: data.category,
                    category_sub: '',
                    tx_type: 'kredit',
                    amount_in: 0,
                    amount_out: parseInt(data.amount_out, 10) || 0,
                    linked_order: data.linked_order || '',
                    hpp_details: null,
                };

                // For DP edit: include additional payment
                if (isDpEdit) {
                    payload.amount_in = parseInt(data.amount_in, 10) || 0;
                    payload.amount_out = 0;
                    payload.tx_type = 'debit';
                    payload.category_group = data.category_group || 'Pendapatan';
                    payload.category = data.category || 'Penjualan';
                    payload.additional_payment = parseInt(newPayment, 10) || 0;
                }

                if (isEdit) {
                    payload.id = data.id;
                    res = await fetch('/api/finance', {
                        method: 'PUT',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify(payload),
                    });
                } else {
                    res = await fetch('/api/finance', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify(payload),
                    });
                }
            }

            if (res.ok) {
                onSave();
            } else {
                const errJson = await res.json().catch(() => ({}));
                setSubmitError(errJson.error || 'Gagal menyimpan transaksi HPP.');
            }
        } catch (err) {
            console.error('Submit transaction error:', err);
            setSubmitError('Terjadi kesalahan jaringan saat menyimpan transaksi.');
        }
        setSaving(false);
    }

    // ── PERHITUNGAN LIVE UNTUK KOLOM KANAN ──
    const orderPrice = selectedOrderInfo?.orderPrice || 0;
    const existingHpp = selectedOrderInfo?.existingHpp || 0;
    const sisaPlafon = selectedOrderInfo?.sisaPlafon || 0;
    const inputAmount = amountOutNum;

    const usedPctBefore = orderPrice > 0 ? Math.min(100, Math.round((existingHpp / orderPrice) * 100)) : 0;
    const newTotalHpp = existingHpp + inputAmount;
    const newUsedPct = orderPrice > 0 ? Math.min(100, Math.round((newTotalHpp / orderPrice) * 100)) : 0;
    const newSisaPlafon = orderPrice - newTotalHpp;
    const newNetProfit = orderPrice - newTotalHpp;
    const newMargin = orderPrice > 0 ? ((newNetProfit / orderPrice) * 100) : 0;

    // ── DP EDIT VIEW (Pertahankan fungsionalitas cicilan/pelunasan DP) ──
    if (isDpEdit) {
        const totalOrder = orderInfo?.price || 0;
        const dpAmount = parseInt(orderInfo?.dp ?? data.amount_in, 10) || 0;
        const previousPelunasan = parseInt(orderInfo?.pelunasan, 10) || 0;
        const totalPaidBeforeNow = dpAmount + previousPelunasan;
        const currentSisa = Math.max(0, totalOrder - totalPaidBeforeNow);
        const inputPayment = parseInt(newPayment, 10) || 0;
        const remainingAfterThis = Math.max(0, currentSisa - inputPayment);

        return (
            <div className="page-content" style={{ paddingBottom: '3rem' }}>
                <div className="form-page-header">
                    <button className="btn-back" onClick={onCancel}>
                        <span className="material-icons-round">arrow_back</span>
                        Kembali
                    </button>
                    <h2 className="form-page-title">Edit Transaksi DP &amp; Pelunasan</h2>
                </div>

                <div className="form-page-card" style={{ maxWidth: '640px' }}>
                    <form onSubmit={handleSubmit}>
                        {orderInfo && (
                            <div style={{
                                background: 'rgba(167, 139, 250, 0.08)',
                                border: '1px solid rgba(167, 139, 250, 0.2)',
                                borderRadius: '10px',
                                padding: '1rem',
                                marginBottom: '1.25rem',
                                fontSize: '0.85rem'
                            }}>
                                <div style={{ fontWeight: 700, color: 'var(--accent-purple)', marginBottom: '0.35rem' }}>
                                    🔗 Terkait Pesanan: #{editTx.order_id}
                                </div>
                                <div style={{ color: 'var(--text-secondary)' }}>
                                    Pelanggan: <strong>{orderInfo.customer}</strong> • Total Tagihan: <strong>{formatCurrency(totalOrder)}</strong>
                                </div>
                            </div>
                        )}

                        <div className="form-group">
                            <label className="form-label">Tanggal Transaksi</label>
                            <input className="form-input" type="date" required value={data.date} onChange={e => setData({ ...data, date: e.target.value })} style={{ height: '38px' }} />
                        </div>

                        <div className="form-group">
                            <label className="form-label">Nominal DP Awal (Rp)</label>
                            <input className="form-input" type="number" readOnly value={data.amount_in} style={{ height: '38px', background: 'rgba(148, 163, 184, 0.1)', cursor: 'not-allowed', fontWeight: 700 }} />
                            <span className="form-hint" style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                                🔒 Nominal DP awal terkunci sesuai invoice awal.
                            </span>
                        </div>

                        <div style={{ borderTop: '2px dashed var(--border-color)', margin: '1.5rem 0', paddingTop: '1.25rem' }}>
                            <h4 style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--accent-green)', margin: '0 0 0.5rem 0' }}>
                                Input Pembayaran Lanjutan (Cicilan / Pelunasan)
                            </h4>
                            <div className="form-group">
                                <label className="form-label">Nominal yang Dibayarkan Hari Ini (Rp)</label>
                                <input
                                    className="form-input"
                                    type="number"
                                    min="0"
                                    max={currentSisa}
                                    placeholder="0"
                                    value={newPayment}
                                    onKeyDown={blockNegativeAndExponent}
                                    onChange={e => setNewPayment(e.target.value.replace(/[^0-9]/g, ''))}
                                    style={{ height: '42px', fontSize: '1.05rem', fontWeight: 700 }}
                                />
                            </div>

                            <div style={{ background: 'var(--bg-secondary)', padding: '0.85rem 1rem', borderRadius: '8px', fontSize: '0.82rem', display: 'flex', flexDirection: 'column', gap: '0.4rem', marginTop: '0.75rem' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                    <span>Sisa Tagihan Saat Ini:</span>
                                    <strong style={{ color: '#f59e0b' }}>{formatCurrency(currentSisa)}</strong>
                                </div>
                                <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid var(--border-color)', paddingTop: '0.4rem' }}>
                                    <span>Sisa Tagihan Setelah Ini:</span>
                                    <strong style={{ color: remainingAfterThis === 0 ? '#10b981' : '#f59e0b', fontSize: '0.95rem' }}>
                                        {remainingAfterThis === 0 ? '✅ LUNAS' : formatCurrency(remainingAfterThis)}
                                    </strong>
                                </div>
                            </div>
                        </div>

                        <div className="form-page-actions" style={{ marginTop: '1.25rem' }}>
                            <button type="button" className="btn-secondary" onClick={onCancel}>Batal</button>
                            <button type="submit" className="btn-primary" disabled={saving}>
                                {saving ? 'Menyimpan...' : 'Simpan Transaksi'}
                            </button>
                        </div>
                    </form>
                </div>
            </div>
        );
    }

    // ── LAYOUT 2-KOLOM MODERN UNTUK HPP PROJECT ──
    return (
        <div className="page-content" style={{ paddingBottom: '4rem' }}>
            {/* Header Form */}
            <div className="form-page-header" style={{ marginBottom: '1.5rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    <button className="btn-back" onClick={onCancel} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                        <span className="material-icons-round">arrow_back</span>
                        Kembali ke Arus Kas
                    </button>
                    <h2 className="form-page-title" style={{ margin: 0, fontSize: '1.35rem', fontWeight: 800 }}>
                        {isEdit ? '✏️ Edit Pengeluaran HPP Project' : 'Catat HPP Project Baru'}
                    </h2>
                </div>
            </div>

            {/* Kontainer 2-Kolom */}
            <form onSubmit={handleSubmit}>
                <div style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '1.5rem',
                    flexWrap: 'wrap'
                }}>

                    {/* ══════════════════════════════════════════════════════
                        👈 KOLOM KIRI: FORM INPUT HPP (FLEX 1)
                        ══════════════════════════════════════════════════════ */}
                    <div style={{
                        flex: '1 1 480px',
                        minWidth: '320px',
                        background: 'var(--bg-card)',
                        borderRadius: '14px',
                        border: '1px solid var(--border-color)',
                        padding: '1.5rem',
                        boxShadow: '0 2px 8px rgba(0,0,0,0.04)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '1.5rem'
                    }}>

                        {/* SECTION 1: PROYEK PESANAN */}
                        <div>
                            <div style={{
                                fontSize: '0.95rem',
                                fontWeight: 700,
                                color: 'var(--text-primary)',
                                marginBottom: '0.75rem',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '0.45rem',
                                borderBottom: '1px solid var(--border-color)',
                                paddingBottom: '0.5rem'
                            }}>
                                <span className="material-icons-round" style={{ fontSize: '1.15rem', color: 'var(--accent-primary)' }}>receipt_long</span>
                                1. Pilih Proyek Pesanan Terkait <span style={{ color: '#ef4444' }}>*</span>
                            </div>

                            <div className="form-group" style={{ margin: 0 }}>
                                <label className="form-label" style={{ fontWeight: 600, fontSize: '0.85rem' }}>
                                    Nomor Pesanan / SPK &amp; Pelanggan
                                </label>
                                <select
                                    className={`form-select ${errors.linked_order ? 'form-select-error' : ''}`}
                                    value={data.linked_order}
                                    onChange={e => {
                                        setData({ ...data, linked_order: e.target.value });
                                        setErrors(prev => ({ ...prev, linked_order: '' }));
                                    }}
                                    disabled={loadingOrders}
                                    style={{
                                        height: '40px',
                                        fontSize: '0.875rem',
                                        fontWeight: 600,
                                        borderColor: errors.linked_order ? '#ef4444' : undefined,
                                        width: '100%',
                                        boxSizing: 'border-box'
                                    }}
                                >
                                    <option value="">— Pilih Project Pesanan (Baru / Diproses) —</option>
                                    {activeOrders.map(o => (
                                        <option key={o.id} value={o.id}>
                                            {o.id} — {o.customer} ({o.company || 'Umum'}) • {o.product || 'Jersey'} — Rp {Number(o.price || 0).toLocaleString('id-ID')}
                                        </option>
                                    ))}
                                </select>
                                {errors.linked_order && (
                                    <span className="form-error" style={{ color: '#ef4444', fontSize: '0.78rem', marginTop: '0.35rem', display: 'block' }}>
                                        {errors.linked_order}
                                    </span>
                                )}
                                {!data.linked_order && (
                                    <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.35rem', display: 'block' }}>
                                        💡 Hanya menampilkan pesanan berstatus aktif (Baru &amp; Diproses).
                                    </span>
                                )}
                            </div>
                        </div>

                        {/* SECTION 2: KATEGORI & KETERANGAN PENGELUARAN */}
                        <div>
                            <div style={{
                                fontSize: '0.95rem',
                                fontWeight: 700,
                                color: 'var(--text-primary)',
                                marginBottom: '0.75rem',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '0.45rem',
                                borderBottom: '1px solid var(--border-color)',
                                paddingBottom: '0.5rem'
                            }}>
                                <span className="material-icons-round" style={{ fontSize: '1.15rem', color: 'var(--accent-purple)' }}>category</span>
                                2. Kategori &amp; Rincian HPP
                            </div>

                            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                                {/* Dropdown Kategori HPP Langsung Bersih */}
                                <div className="form-group" style={{ margin: 0 }}>
                                    <label className="form-label" style={{ fontWeight: 600, fontSize: '0.85rem' }}>
                                        Kategori Biaya HPP <span style={{ color: '#ef4444' }}>*</span>
                                    </label>
                                    <select
                                        className={`form-select ${errors.category ? 'form-select-error' : ''}`}
                                        value={data.category}
                                        disabled={isEdit && editSewingMode !== null}
                                        onChange={e => {
                                            const nextCat = e.target.value;
                                            setData({ ...data, category: nextCat });
                                            setErrors(prev => ({ ...prev, category: '', sewing: '', external: '', internal: '' }));
                                            if (nextCat === 'Jahit Celana' && activeGarments.length > 0) {
                                                const celanaGt = activeGarments.find(g => g.name.toLowerCase().includes('celana'));
                                                if (celanaGt) {
                                                    setInternalGarmentId(String(celanaGt.id));
                                                    if (internalQty !== '') {
                                                        applyUniformInternalQty(internalQty, String(celanaGt.id));
                                                    }
                                                }
                                            }
                                        }}
                                        style={{
                                            height: '40px',
                                            fontSize: '0.875rem',
                                            fontWeight: 600,
                                            borderColor: errors.category ? '#ef4444' : undefined,
                                            width: '100%',
                                            boxSizing: 'border-box'
                                        }}
                                    >
                                        <option value="">— Pilih Jenis Pengeluaran HPP —</option>
                                        {HPP_CATEGORIES.map(cat => (
                                            <option key={cat.value} value={cat.value}>
                                                {cat.label}
                                            </option>
                                        ))}
                                        {data.category && !HPP_CATEGORIES.some(cat => cat.value === data.category) && (
                                            <option value={data.category}>{data.category} (Kategori Lama)</option>
                                        )}
                                    </select>
                                    {errors.category && (
                                        <span className="form-error" style={{ color: '#ef4444', fontSize: '0.78rem', marginTop: '0.35rem', display: 'block' }}>
                                            {errors.category}
                                        </span>
                                    )}
                                </div>

                                {/* KHUSUS JAHIT / JAHIT CELANA: PILIHAN EKSTERNAL & INTERNAL */}
                                {useSewingUi && (
                                    <div style={{
                                        padding: '1rem',
                                        borderRadius: '12px',
                                        background: 'rgba(99, 102, 241, 0.06)',
                                        border: '1px solid rgba(99, 102, 241, 0.25)',
                                        display: 'flex',
                                        flexDirection: 'column',
                                        gap: '0.9rem',
                                    }}>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                                            <span style={{ fontSize: '0.85rem', fontWeight: 700, color: '#818cf8', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                                                <span className="material-icons-round" style={{ fontSize: '1.05rem' }}>content_cut</span>
                                                Pembagian Pengerjaan {data.category}
                                            </span>
                                            {selectedOrderInfo && (
                                                <span style={{
                                                    fontSize: '0.76rem',
                                                    fontWeight: 700,
                                                    padding: '0.2rem 0.55rem',
                                                    borderRadius: '6px',
                                                    background: totalSewingQty > (Number(selectedOrderInfo.qty) || 0)
                                                        ? 'rgba(245, 158, 11, 0.16)'
                                                        : 'rgba(16, 185, 129, 0.14)',
                                                    color: totalSewingQty > (Number(selectedOrderInfo.qty) || 0) ? '#f59e0b' : '#10b981',
                                                }}>
                                                    Qty Pesanan: {Number(selectedOrderInfo.qty || 0).toLocaleString('id-ID')} pcs • Diinput: {totalSewingQty.toLocaleString('id-ID')} pcs
                                                </span>
                                            )}
                                        </div>

                                        {/* Non-blocking warning if totalSewingQty > order.qty */}
                                        {selectedOrderInfo && totalSewingQty > (Number(selectedOrderInfo.qty) || 0) && (
                                            <div style={{
                                                fontSize: '0.76rem',
                                                color: '#f59e0b',
                                                background: 'rgba(245, 158, 11, 0.12)',
                                                border: '1px solid rgba(245, 158, 11, 0.35)',
                                                borderRadius: '8px',
                                                padding: '0.45rem 0.7rem',
                                                display: 'flex',
                                                alignItems: 'center',
                                                gap: '0.4rem',
                                            }}>
                                                <span className="material-icons-round" style={{ fontSize: '1rem' }}>warning_amber</span>
                                                <span>
                                                    Total Qty jahit ({totalSewingQty} pcs) melebihi Qty pesanan ({selectedOrderInfo.qty} pcs). Tetap bisa disimpan jika ada jahit tambahan/ulang.
                                                </span>
                                            </div>
                                        )}

                                        {/* Checkboxes Eksternal & Internal */}
                                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '0.6rem' }}>
                                            <label style={{
                                                display: 'flex',
                                                alignItems: 'center',
                                                gap: '0.5rem',
                                                padding: '0.6rem 0.85rem',
                                                borderRadius: '9px',
                                                border: useExternal ? '2px solid #3b82f6' : '1px solid var(--border-color)',
                                                background: useExternal ? 'rgba(59, 130, 246, 0.12)' : 'var(--bg-secondary)',
                                                color: useExternal ? '#3b82f6' : 'var(--text-secondary)',
                                                fontWeight: 700,
                                                fontSize: '0.84rem',
                                                cursor: isEdit ? 'not-allowed' : 'pointer',
                                                opacity: (isEdit && editSewingMode !== 'eksternal') ? 0.5 : 1,
                                            }}>
                                                <input
                                                    type="checkbox"
                                                    checked={useExternal}
                                                    disabled={isEdit}
                                                    onChange={(e) => {
                                                        setUseExternal(e.target.checked);
                                                        setErrors(prev => ({ ...prev, sewing: '', external: '' }));
                                                    }}
                                                />
                                                <span>Jahit Eksternal</span>
                                                <span style={{ fontSize: '0.7rem', fontWeight: 500, marginLeft: 'auto', opacity: 0.8 }}>Non-ROI</span>
                                            </label>

                                            <label style={{
                                                display: 'flex',
                                                alignItems: 'center',
                                                gap: '0.5rem',
                                                padding: '0.6rem 0.85rem',
                                                borderRadius: '9px',
                                                border: useInternal ? '2px solid #10b981' : '1px solid var(--border-color)',
                                                background: useInternal ? 'rgba(16, 185, 129, 0.12)' : 'var(--bg-secondary)',
                                                color: useInternal ? '#10b981' : 'var(--text-secondary)',
                                                fontWeight: 700,
                                                fontSize: '0.84rem',
                                                cursor: isEdit ? 'not-allowed' : 'pointer',
                                                opacity: (isEdit && editSewingMode !== 'internal') ? 0.5 : 1,
                                            }}>
                                                <input
                                                    type="checkbox"
                                                    checked={useInternal}
                                                    disabled={isEdit}
                                                    onChange={(e) => {
                                                        setUseInternal(e.target.checked);
                                                        setErrors(prev => ({ ...prev, sewing: '', internal: '' }));
                                                    }}
                                                />
                                                <span>Jahit Internal</span>
                                                <span style={{ fontSize: '0.7rem', fontWeight: 700, marginLeft: 'auto' }}>+ ROI Mesin</span>
                                            </label>
                                        </div>

                                        {errors.sewing && (
                                            <span style={{ color: '#ef4444', fontSize: '0.78rem', fontWeight: 600 }}>
                                                {errors.sewing}
                                            </span>
                                        )}

                                        {/* BLOK JAHIT EKSTERNAL */}
                                        {useExternal && (
                                            <div style={{
                                                padding: '0.85rem',
                                                borderRadius: '10px',
                                                background: 'var(--bg-secondary)',
                                                border: '1px solid rgba(59, 130, 246, 0.35)',
                                                display: 'flex',
                                                flexDirection: 'column',
                                                gap: '0.65rem',
                                            }}>
                                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                                                    <span style={{ fontSize: '0.82rem', fontWeight: 700, color: '#3b82f6' }}>
                                                        Rincian Penjahit Eksternal ({externalRows.length} penjahit • {externalTotalQty} pcs)
                                                    </span>
                                                    {!isEdit && (
                                                        <button
                                                            type="button"
                                                            onClick={() => setExternalRows(rows => [
                                                                ...rows,
                                                                { key: `ext-${Date.now()}-${rows.length}`, tailor_name: '', qty: '', amount: '' }
                                                            ])}
                                                            style={{
                                                                display: 'inline-flex',
                                                                alignItems: 'center',
                                                                gap: '0.25rem',
                                                                padding: '0.28rem 0.6rem',
                                                                borderRadius: '7px',
                                                                border: '1px solid rgba(59, 130, 246, 0.45)',
                                                                background: 'rgba(59, 130, 246, 0.12)',
                                                                color: '#3b82f6',
                                                                fontSize: '0.74rem',
                                                                fontWeight: 700,
                                                                cursor: 'pointer',
                                                            }}
                                                        >
                                                            <span className="material-icons-round" style={{ fontSize: '0.95rem' }}>add</span>
                                                            Tambah Penjahit
                                                        </button>
                                                    )}
                                                </div>

                                                {externalRows.map((row, idx) => (
                                                    <div key={row.key} style={{
                                                        display: 'grid',
                                                        gridTemplateColumns: '1fr 90px 140px auto',
                                                        gap: '0.5rem',
                                                        alignItems: 'end',
                                                    }}>
                                                        <div>
                                                            <label style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.2rem' }}>
                                                                Nama Penjahit #{idx + 1} *
                                                            </label>
                                                            <input
                                                                type="text"
                                                                className="form-input"
                                                                placeholder="Misal: Bu Siti / Konveksi Mitra"
                                                                value={row.tailor_name}
                                                                onChange={(e) => {
                                                                    const val = e.target.value;
                                                                    setExternalRows(prev => prev.map((r, i) => i === idx ? { ...r, tailor_name: val } : r));
                                                                    setErrors(prev => ({ ...prev, external: '' }));
                                                                }}
                                                                style={{ height: '36px', padding: '0.35rem 0.6rem', fontSize: '0.84rem' }}
                                                            />
                                                        </div>
                                                        <div>
                                                            <label style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.2rem' }}>
                                                                Qty (pcs) *
                                                            </label>
                                                            <input
                                                                type="number"
                                                                min="1"
                                                                className="form-input"
                                                                placeholder="0"
                                                                value={row.qty}
                                                                onKeyDown={blockNegativeAndExponent}
                                                                onChange={(e) => {
                                                                    const val = e.target.value.replace(/[^0-9]/g, '');
                                                                    setExternalRows(prev => prev.map((r, i) => i === idx ? { ...r, qty: val } : r));
                                                                    setErrors(prev => ({ ...prev, external: '' }));
                                                                }}
                                                                style={{ height: '36px', padding: '0.35rem 0.5rem', fontSize: '0.84rem', textAlign: 'right' }}
                                                            />
                                                        </div>
                                                        <div>
                                                            <label style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.2rem' }}>
                                                                Nominal HPP (Rp) *
                                                            </label>
                                                            <input
                                                                type="number"
                                                                min="1"
                                                                className="form-input"
                                                                placeholder="0"
                                                                value={row.amount}
                                                                onKeyDown={blockNegativeAndExponent}
                                                                onChange={(e) => {
                                                                    const val = e.target.value.replace(/[^0-9]/g, '');
                                                                    setExternalRows(prev => prev.map((r, i) => i === idx ? { ...r, amount: val } : r));
                                                                    setErrors(prev => ({ ...prev, external: '', amount: '' }));
                                                                }}
                                                                style={{ height: '36px', padding: '0.35rem 0.5rem', fontSize: '0.84rem', textAlign: 'right', fontWeight: 700 }}
                                                            />
                                                        </div>
                                                        {!isEdit && externalRows.length > 1 ? (
                                                            <button
                                                                type="button"
                                                                onClick={() => setExternalRows(prev => prev.filter((_, i) => i !== idx))}
                                                                title="Hapus baris penjahit"
                                                                style={{
                                                                    height: '36px',
                                                                    width: '36px',
                                                                    borderRadius: '8px',
                                                                    border: '1px solid rgba(239, 68, 68, 0.35)',
                                                                    background: 'rgba(239, 68, 68, 0.1)',
                                                                    color: '#ef4444',
                                                                    cursor: 'pointer',
                                                                    display: 'inline-flex',
                                                                    alignItems: 'center',
                                                                    justifyContent: 'center',
                                                                }}
                                                            >
                                                                <span className="material-icons-round" style={{ fontSize: '1rem' }}>delete_outline</span>
                                                            </button>
                                                        ) : (
                                                            <div style={{ width: '0px' }} />
                                                        )}
                                                    </div>
                                                ))}

                                                {errors.external && (
                                                    <span style={{ color: '#ef4444', fontSize: '0.76rem', fontWeight: 600 }}>
                                                        {errors.external}
                                                    </span>
                                                )}
                                            </div>
                                        )}

                                        {/* BLOK JAHIT INTERNAL (+ LIVE ROI PREVIEW) */}
                                        {useInternal && (
                                            <div style={{
                                                padding: '0.85rem',
                                                borderRadius: '10px',
                                                background: 'var(--bg-secondary)',
                                                border: '1px solid rgba(16, 185, 129, 0.35)',
                                                display: 'flex',
                                                flexDirection: 'column',
                                                gap: '0.75rem',
                                            }}>
                                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                                                    <span style={{ fontSize: '0.82rem', fontWeight: 700, color: '#10b981' }}>
                                                        Jahit Internal (Otomatis Menghasilkan Tagihan ROI Mesin)
                                                    </span>
                                                    <span style={{
                                                        padding: '0.15rem 0.55rem',
                                                        borderRadius: '999px',
                                                        fontSize: '0.7rem',
                                                        fontWeight: 700,
                                                        background: 'rgba(16, 185, 129, 0.16)',
                                                        color: '#10b981',
                                                    }}>
                                                        Penjahit: Internal
                                                    </span>
                                                </div>

                                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '0.65rem' }}>
                                                    <div>
                                                        <label style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.2rem' }}>
                                                            Jenis Jahitan (ROI) *
                                                        </label>
                                                        <select
                                                            className="form-select"
                                                            value={effectiveGarmentId}
                                                            onChange={(e) => {
                                                                const gId = e.target.value;
                                                                setInternalGarmentId(gId);
                                                                if (internalQty !== '') {
                                                                    applyUniformInternalQty(internalQty, gId);
                                                                }
                                                                setErrors(prev => ({ ...prev, internal: '' }));
                                                            }}
                                                            style={{ height: '36px', padding: '0.3rem 0.55rem', fontSize: '0.84rem', fontWeight: 600 }}
                                                        >
                                                            {activeGarments.map(g => (
                                                                <option key={g.id} value={String(g.id)}>{g.name}</option>
                                                            ))}
                                                        </select>
                                                    </div>

                                                    <div>
                                                        <label style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.2rem' }}>
                                                            Qty Jahit Internal (pcs) *
                                                        </label>
                                                        <input
                                                            type="number"
                                                            min="0"
                                                            className="form-input"
                                                            placeholder="Contoh: 50"
                                                            value={internalQty}
                                                            onKeyDown={blockNegativeAndExponent}
                                                            onChange={(e) => {
                                                                const val = e.target.value.replace(/[^0-9]/g, '');
                                                                setInternalQty(val);
                                                                applyUniformInternalQty(val, effectiveGarmentId);
                                                                setErrors(prev => ({ ...prev, internal: '' }));
                                                            }}
                                                            style={{ height: '36px', padding: '0.35rem 0.55rem', fontSize: '0.84rem', textAlign: 'right', fontWeight: 700 }}
                                                        />
                                                    </div>

                                                    <div>
                                                        <label style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.2rem' }}>
                                                            Nominal HPP Internal (Rp)
                                                        </label>
                                                        <input
                                                            type="number"
                                                            min="0"
                                                            className="form-input"
                                                            placeholder="0 (boleh Rp 0)"
                                                            value={internalAmount}
                                                            onKeyDown={blockNegativeAndExponent}
                                                            onChange={(e) => {
                                                                const val = e.target.value.replace(/[^0-9]/g, '');
                                                                setInternalAmount(val);
                                                                setErrors(prev => ({ ...prev, internal: '', amount: '' }));
                                                            }}
                                                            style={{ height: '36px', padding: '0.35rem 0.55rem', fontSize: '0.84rem', textAlign: 'right', fontWeight: 700 }}
                                                        />
                                                    </div>
                                                </div>

                                                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                                                    Nominal HPP Internal boleh diisi <strong>0</strong> jika upah penjahit internal dibayar gaji bulanan (ROI tetap tercatat ke menu Biaya).
                                                </div>

                                                {/* Preview Rincian Mesin & Pembagian ROI per Investor */}
                                                <div style={{
                                                    padding: '0.75rem',
                                                    borderRadius: '9px',
                                                    background: 'var(--bg-primary)',
                                                    border: '1px solid var(--border-color)',
                                                    display: 'flex',
                                                    flexDirection: 'column',
                                                    gap: '0.55rem',
                                                }}>
                                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.4rem' }}>
                                                        <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#818cf8' }}>
                                                            Simulasi ROI Mesin → Menu Biaya (Status: Belum Setor)
                                                        </span>
                                                        <strong style={{ fontSize: '0.86rem', color: '#818cf8' }}>
                                                            Total ROI: {formatCurrency(internalRoiCalc.grandTotal)}
                                                        </strong>
                                                    </div>

                                                    {internalRoiCalc.groups.length === 0 ? (
                                                        <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                                                            Belum ada mesin dengan tarif ROI &gt; Rp 0 untuk jenis jahitan ini.
                                                        </div>
                                                    ) : internalRoiCalc.groups.map(grp => (
                                                        <div key={grp.investor} style={{
                                                            padding: '0.55rem 0.7rem',
                                                            borderRadius: '8px',
                                                            background: 'var(--bg-secondary)',
                                                            border: '1px solid var(--border-color)',
                                                            display: 'flex',
                                                            flexDirection: 'column',
                                                            gap: '0.4rem',
                                                        }}>
                                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                                                <span style={{ fontSize: '0.76rem', fontWeight: 700, color: grp.color }}>
                                                                    Investor: {grp.investor}
                                                                </span>
                                                                <strong style={{ fontSize: '0.8rem', color: 'var(--text-primary)' }}>
                                                                    {formatCurrency(grp.total)}
                                                                </strong>
                                                            </div>
                                                            {grp.items.map(mc => {
                                                                const mKey = String(mc.machine_id);
                                                                const valStr = internalMachineQtys[mKey] !== undefined ? internalMachineQtys[mKey] : (internalQty || '');
                                                                return (
                                                                    <div key={mKey} style={{ display: 'grid', gridTemplateColumns: '1fr 80px 1fr', gap: '0.45rem', alignItems: 'center' }}>
                                                                        <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                                                                            {mc.machine_name} ({formatCurrency(mc.rate)}/pcs)
                                                                        </span>
                                                                        <input
                                                                            type="number"
                                                                            min="0"
                                                                            className="form-input"
                                                                            value={valStr}
                                                                            onKeyDown={blockNegativeAndExponent}
                                                                            onChange={(e) => {
                                                                                const v = e.target.value.replace(/[^0-9]/g, '');
                                                                                setInternalMachineQtys(prev => ({ ...prev, [mKey]: v }));
                                                                            }}
                                                                            style={{ height: '28px', padding: '0.15rem 0.45rem', fontSize: '0.78rem', textAlign: 'right' }}
                                                                        />
                                                                        <span style={{ fontSize: '0.76rem', fontWeight: 700, textAlign: 'right', color: mc.subtotal > 0 ? '#10b981' : 'var(--text-muted)' }}>
                                                                            = {formatCurrency(mc.subtotal)}
                                                                        </span>
                                                                    </div>
                                                                );
                                                            })}
                                                        </div>
                                                    ))}
                                                </div>

                                                {errors.internal && (
                                                    <span style={{ color: '#ef4444', fontSize: '0.76rem', fontWeight: 600 }}>
                                                        {errors.internal}
                                                    </span>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                )}

                                {/* Tanggal Transaksi & Nama Pelanggan Auto-filled */}
                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem' }}>
                                    <div className="form-group" style={{ margin: 0 }}>
                                        <label className="form-label" style={{ fontWeight: 600, fontSize: '0.85rem' }}>
                                            Tanggal Pengeluaran <span style={{ color: '#ef4444' }}>*</span>
                                        </label>
                                        <input
                                            className="form-input"
                                            type="date"
                                            required
                                            value={data.date}
                                            onChange={e => setData({ ...data, date: e.target.value })}
                                            style={{ height: '38px', width: '100%', boxSizing: 'border-box' }}
                                        />
                                        {errors.date && <span className="form-error" style={{ color: '#ef4444', fontSize: '0.75rem' }}>{errors.date}</span>}
                                    </div>

                                    <div className="form-group" style={{ margin: 0 }}>
                                        <label className="form-label" style={{ fontWeight: 600, fontSize: '0.85rem' }}>
                                            Customer / Rekanan Terkait
                                        </label>
                                        <input
                                            className="form-input"
                                            type="text"
                                            value={data.customer || (selectedOrderInfo?.customer ? `${selectedOrderInfo.customer} (${selectedOrderInfo.company || 'Umum'})` : '')}
                                            readOnly
                                            placeholder="Otomatis dari pesanan terpilih"
                                            style={{ height: '38px', background: 'var(--bg-secondary)', cursor: 'default', width: '100%', boxSizing: 'border-box' }}
                                        />
                                    </div>
                                </div>

                                {/* Keterangan / Deskripsi Pengeluaran */}
                                <div className="form-group" style={{ margin: 0 }}>
                                    <label className="form-label" style={{ fontWeight: 600, fontSize: '0.85rem' }}>
                                        {useSewingUi ? 'Catatan Tambahan Jahit (Opsional)' : (
                                            <>Keterangan Pengeluaran / Nama Toko / Vendor <span style={{ color: '#ef4444' }}>*</span></>
                                        )}
                                    </label>
                                    <input
                                        className="form-input"
                                        required={!useSewingUi}
                                        value={data.description}
                                        onChange={e => {
                                            setData({ ...data, description: e.target.value });
                                            setErrors(prev => ({ ...prev, description: '' }));
                                        }}
                                        placeholder={useSewingUi ? 'Misal: Batch 1 atasan jersey' : 'Contoh: Beli bahan kain dryfit milano 2 roll di Toko Jaya Textile'}
                                        style={{ height: '38px', width: '100%', boxSizing: 'border-box' }}
                                    />
                                    {errors.description && (
                                        <span className="form-error" style={{ color: '#ef4444', fontSize: '0.75rem', marginTop: '0.35rem', display: 'block' }}>
                                            {errors.description}
                                        </span>
                                    )}
                                </div>
                            </div>
                        </div>

                        {/* SECTION 3: NOMINAL PENGELUARAN (KREDIT RP) */}
                        <div>
                            <div style={{
                                fontSize: '0.95rem',
                                fontWeight: 700,
                                color: 'var(--text-primary)',
                                marginBottom: '0.75rem',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '0.45rem',
                                borderBottom: '1px solid var(--border-color)',
                                paddingBottom: '0.5rem'
                            }}>
                                <span className="material-icons-round" style={{ fontSize: '1.15rem', color: '#059669' }}>payments</span>
                                3. {useSewingUi ? 'Ringkasan Total HPP Jahit' : <>Nominal Pengeluaran (Kredit) <span style={{ color: '#ef4444' }}>*</span></>}
                            </div>

                            {useSewingUi ? (
                                <div style={{
                                    padding: '0.85rem 1rem',
                                    borderRadius: '10px',
                                    background: 'var(--bg-secondary)',
                                    border: `1px solid ${isExceedingPlafon ? 'rgba(239, 68, 68, 0.45)' : 'var(--border-color)'}`,
                                    display: 'flex',
                                    flexDirection: 'column',
                                    gap: '0.45rem',
                                }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                        <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                                            Total HPP Masuk Arus Kas:
                                        </span>
                                        <strong style={{ fontSize: '1.15rem', fontWeight: 800, color: isExceedingPlafon ? '#ef4444' : '#059669' }}>
                                            {formatCurrency(amountOutNum)}
                                        </strong>
                                    </div>
                                    <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', display: 'flex', flexWrap: 'wrap', gap: '0.6rem' }}>
                                        {useExternal && <span>Eksternal: <strong>{formatCurrency(externalTotalAmount)}</strong> ({externalRows.length} baris)</span>}
                                        {useInternal && <span>Internal HPP: <strong>{formatCurrency(internalAmountNum)}</strong></span>}
                                        {useInternal && internalRoiCalc.grandTotal > 0 && (
                                            <span style={{ color: '#818cf8' }}>
                                                • ROI Investor ke menu Biaya: <strong>{formatCurrency(internalRoiCalc.grandTotal)}</strong>
                                            </span>
                                        )}
                                    </div>
                                </div>
                            ) : (
                                <div className="form-group" style={{ margin: 0 }}>
                                    <label className="form-label" style={{ fontWeight: 600, fontSize: '0.85rem' }}>
                                        Jumlah Biaya HPP (Rp)
                                    </label>
                                    <div style={{ position: 'relative' }}>
                                        <input
                                            className="form-input"
                                            type="number"
                                            min="1"
                                            max={selectedOrderInfo ? selectedOrderInfo.sisaPlafon : undefined}
                                            required
                                            placeholder="0"
                                            value={data.amount_out}
                                            onKeyDown={blockNegativeAndExponent}
                                            onChange={e => {
                                                const cleaned = e.target.value.replace(/[^0-9]/g, '');
                                                setData({ ...data, amount_out: cleaned });
                                                setErrors(prev => ({ ...prev, amount: '' }));
                                            }}
                                            style={{
                                                height: '44px',
                                                fontSize: '1.15rem',
                                                fontWeight: 800,
                                                width: '100%',
                                                boxSizing: 'border-box',
                                                borderColor: isExceedingPlafon ? '#ef4444' : (amountOutNum > 0 ? '#059669' : undefined),
                                                background: isExceedingPlafon ? 'rgba(239, 68, 68, 0.05)' : undefined
                                            }}
                                        />
                                    </div>
                                </div>
                            )}

                            {/* Alert Peringatan Melebihi Plafon */}
                            {isExceedingPlafon && (
                                <div style={{
                                    color: '#ef4444',
                                    fontSize: '0.8rem',
                                    marginTop: '0.5rem',
                                    fontWeight: 600,
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '0.4rem',
                                    background: 'rgba(239, 68, 68, 0.1)',
                                    border: '1px solid rgba(239, 68, 68, 0.25)',
                                    borderRadius: '6px',
                                    padding: '0.45rem 0.75rem'
                                }}>
                                    <span className="material-icons-round" style={{ fontSize: '1.05rem' }}>error_outline</span>
                                    Nominal melebihi sisa plafon anggaran proyek (Maksimal: {formatCurrency(selectedOrderInfo.sisaPlafon)}).
                                </div>
                            )}
                            {errors.amount && !isExceedingPlafon && (
                                <span className="form-error" style={{ color: '#ef4444', fontSize: '0.75rem', marginTop: '0.35rem', display: 'block' }}>
                                    {errors.amount}
                                </span>
                            )}
                            {submitError && (
                                <div style={{
                                    color: '#ef4444',
                                    fontSize: '0.8rem',
                                    marginTop: '0.6rem',
                                    fontWeight: 600,
                                    background: 'rgba(239, 68, 68, 0.1)',
                                    border: '1px solid rgba(239, 68, 68, 0.3)',
                                    borderRadius: '8px',
                                    padding: '0.5rem 0.75rem',
                                }}>
                                    {submitError}
                                </div>
                            )}
                        </div>

                        {/* TOMBOL AKSI */}
                        <div style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'flex-end',
                            gap: '0.75rem',
                            paddingTop: '1rem',
                            borderTop: '1px solid var(--border-color)'
                        }}>
                            <button
                                type="button"
                                className="btn-secondary"
                                onClick={onCancel}
                                style={{ padding: '0.55rem 1.25rem', fontSize: '0.875rem' }}
                            >
                                Batal
                            </button>
                            <button
                                type="submit"
                                className="btn-primary"
                                disabled={saving || isExceedingPlafon || !data.linked_order}
                                title={isExceedingPlafon ? 'Perbaiki nominal yang melebihi plafon sebelum menyimpan' : undefined}
                                style={{
                                    padding: '0.55rem 1.5rem',
                                    fontSize: '0.875rem',
                                    fontWeight: 700,
                                    opacity: (saving || isExceedingPlafon || !data.linked_order) ? 0.6 : 1,
                                    cursor: (saving || isExceedingPlafon || !data.linked_order) ? 'not-allowed' : 'pointer'
                                }}
                            >
                                {saving ? 'Menyimpan...' : (isEdit ? 'Update Transaksi HPP' : 'Simpan Transaksi HPP')}
                            </button>
                        </div>
                    </div>

                    {/* ══════════════════════════════════════════════════════
                        👉 KOLOM KANAN: KARTU LIVE STATUS FINANSIAL & SIMULASI
                        ══════════════════════════════════════════════════════ */}
                    <div style={{
                        width: '380px',
                        flexShrink: 0,
                        position: 'sticky',
                        top: '90px'
                    }}>
                        {!selectedOrderInfo ? (
                            /* State Kosong / Belum Memilih Pesanan */
                            <div style={{
                                background: 'var(--bg-card)',
                                border: '1px dashed var(--border-color)',
                                borderRadius: '14px',
                                padding: '2.5rem 1.5rem',
                                textAlign: 'center',
                                color: 'var(--text-muted)'
                            }}>
                                <span className="material-icons-round" style={{ fontSize: '3rem', color: 'var(--text-muted)', marginBottom: '0.75rem', display: 'block' }}>
                                    account_balance_wallet
                                </span>
                                <h4 style={{ margin: '0 0 0.4rem 0', color: 'var(--text-primary)', fontSize: '1rem', fontWeight: 700 }}>
                                    Status Finansial Proyek
                                </h4>
                                <p style={{ fontSize: '0.82rem', margin: 0, lineHeight: 1.5 }}>
                                    Pilih proyek pesanan di sebelah kiri untuk melihat ringkasan nilai kontrak, HPP terpakai, dan sisa plafon laba proyek secara live.
                                </p>
                            </div>
                        ) : (
                            /* Card Live Finansial Proyek */
                            <div style={{
                                background: 'var(--bg-card)',
                                borderRadius: '14px',
                                border: '1px solid var(--border-color)',
                                padding: '1.25rem',
                                boxShadow: '0 4px 14px rgba(0,0,0,0.06)',
                                display: 'flex',
                                flexDirection: 'column',
                                gap: '1rem'
                            }}>
                                {/* Header Ringkasan Proyek */}
                                <div style={{ borderBottom: '1px solid var(--border-color)', paddingBottom: '0.75rem' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.25rem' }}>
                                        <span style={{
                                            fontSize: '0.75rem',
                                            fontWeight: 800,
                                            background: 'rgba(99, 102, 241, 0.12)',
                                            color: 'var(--accent-primary)',
                                            padding: '0.2rem 0.5rem',
                                            borderRadius: '6px'
                                        }}>
                                            #{selectedOrderInfo.id}
                                        </span>
                                        <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', textTransform: 'capitalize' }}>
                                            Status: <strong>{selectedOrderInfo.status}</strong>
                                        </span>
                                    </div>
                                    <h4 style={{ margin: '0.25rem 0 0 0', fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                                        {selectedOrderInfo.customer}
                                    </h4>
                                    <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                                        🏢 {selectedOrderInfo.company || 'Pelanggan Umum'} • {selectedOrderInfo.product || 'Jersey Custom'}
                                    </div>
                                </div>

                                {/* Metrik Utama Anggaran */}
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', fontSize: '0.85rem' }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                        <span style={{ color: 'var(--text-secondary)' }}>Total Nilai Pesanan:</span>
                                        <strong style={{ fontSize: '0.95rem', color: 'var(--text-primary)' }}>
                                            {formatCurrency(orderPrice)}
                                        </strong>
                                    </div>

                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                        <span style={{ color: 'var(--text-secondary)' }}>HPP Terpakai Sebelumnya:</span>
                                        <strong style={{ color: '#f59e0b' }}>
                                            {formatCurrency(existingHpp)} ({usedPctBefore}%)
                                        </strong>
                                    </div>

                                    <div style={{
                                        display: 'flex',
                                        justifyContent: 'space-between',
                                        alignItems: 'center',
                                        borderTop: '1px dashed var(--border-color)',
                                        paddingTop: '0.5rem'
                                    }}>
                                        <span style={{ color: '#059669', fontWeight: 700 }}>Sisa Plafon Anggaran:</span>
                                        <strong style={{ fontSize: '1.05rem', color: sisaPlafon > 0 ? '#059669' : '#ef4444' }}>
                                            {formatCurrency(sisaPlafon)}
                                        </strong>
                                    </div>
                                </div>

                                {/* Progress Bar HPP Terpakai */}
                                <div>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', marginBottom: '0.35rem', color: 'var(--text-muted)' }}>
                                        <span>Persentase HPP Terpakai</span>
                                        <strong>{inputAmount > 0 ? `${newUsedPct}%` : `${usedPctBefore}%`}</strong>
                                    </div>
                                    <div style={{
                                        width: '100%',
                                        height: '8px',
                                        background: 'var(--bg-secondary)',
                                        borderRadius: '4px',
                                        overflow: 'hidden'
                                    }}>
                                        <div style={{
                                            width: `${Math.min(100, inputAmount > 0 ? newUsedPct : usedPctBefore)}%`,
                                            height: '100%',
                                            background: (inputAmount > 0 ? newUsedPct : usedPctBefore) > 80 ? '#ef4444' : ((inputAmount > 0 ? newUsedPct : usedPctBefore) > 60 ? '#f59e0b' : '#10b981'),
                                            borderRadius: '4px',
                                            transition: 'width 0.3s ease'
                                        }} />
                                    </div>
                                </div>

                                {/* ⚡ Simulasi Real-Time Setelah Transaksi Ini */}
                                <div style={{
                                    background: 'var(--bg-secondary)',
                                    border: `1px solid ${isExceedingPlafon ? 'rgba(239, 68, 68, 0.3)' : 'var(--border-color)'}`,
                                    borderRadius: '10px',
                                    padding: '0.85rem 1rem',
                                    display: 'flex',
                                    flexDirection: 'column',
                                    gap: '0.5rem',
                                    fontSize: '0.82rem'
                                }}>
                                    <div style={{
                                        fontWeight: 800,
                                        fontSize: '0.82rem',
                                        color: isExceedingPlafon ? '#ef4444' : 'var(--accent-primary)',
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '0.35rem',
                                        borderBottom: '1px dashed var(--border-color)',
                                        paddingBottom: '0.4rem'
                                    }}>
                                        <span className="material-icons-round" style={{ fontSize: '1rem' }}>analytics</span>
                                        Simulasi Finansial Proyek
                                    </div>

                                    {inputAmount > 0 ? (
                                        <>
                                            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                                <span>+ Biaya Transaksi Ini:</span>
                                                <strong style={{ color: '#ef4444' }}>+{formatCurrency(inputAmount)}</strong>
                                            </div>
                                            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                                <span>Total HPP Menjadi:</span>
                                                <strong style={{ color: 'var(--text-primary)' }}>{formatCurrency(newTotalHpp)}</strong>
                                            </div>
                                            <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px dashed var(--border-color)', paddingTop: '0.4rem' }}>
                                                <span>Sisa Plafon Anggaran:</span>
                                                <strong style={{ color: newSisaPlafon >= 0 ? '#059669' : '#ef4444' }}>
                                                    {newSisaPlafon >= 0 ? formatCurrency(newSisaPlafon) : `Defisit ${formatCurrency(Math.abs(newSisaPlafon))}`}
                                                </strong>
                                            </div>
                                            <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid var(--border-color)', paddingTop: '0.4rem' }}>
                                                <span style={{ fontWeight: 700 }}>Estimasi Laba Bersih Proyek:</span>
                                                <strong style={{ color: newNetProfit >= 0 ? '#059669' : '#ef4444', fontSize: '0.95rem' }}>
                                                    {formatCurrency(newNetProfit)} ({newMargin.toFixed(1)}%)
                                                </strong>
                                            </div>
                                            <div style={{
                                                marginTop: '0.2rem',
                                                padding: '0.35rem 0.6rem',
                                                borderRadius: '6px',
                                                fontSize: '0.75rem',
                                                fontWeight: 700,
                                                textAlign: 'center',
                                                background: newNetProfit >= 0 ? 'rgba(16, 185, 129, 0.12)' : 'rgba(239, 68, 68, 0.12)',
                                                color: newNetProfit >= 0 ? '#059669' : '#ef4444'
                                            }}>
                                                {isExceedingPlafon ? '⚠️ Plafon Anggaran Jebol!' : (newMargin >= 40 ? '🌟 Margin Proyek Sangat Sehat' : '✅ Proyek Masih Profit')}
                                            </div>
                                        </>
                                    ) : (
                                        <div style={{ color: 'var(--text-muted)', textAlign: 'center', padding: '0.5rem 0', fontSize: '0.78rem' }}>
                                            Ketik nominal pengeluaran di sebelah kiri untuk melihat simulasi sisa laba bersih proyek.
                                        </div>
                                    )}
                                </div>
                            </div>
                        )}
                    </div>

                </div>
            </form>
        </div>
    );
}
