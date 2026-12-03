'use client';

import React, { useState } from 'react';

const INVESTOR_COLORS = ['#3b82f6', '#10b981', '#8b5cf6', '#f59e0b', '#ec4899', '#06b6d4'];

function formatCurrency(num) {
    const n = Number(num) || 0;
    const sign = n < 0 ? '-' : '';
    return `${sign}Rp ${Math.abs(n).toLocaleString('id-ID')}`;
}

function formatDate(dateStr) {
    if (!dateStr) return '-';
    const parts = String(dateStr).split('-');
    if (parts.length !== 3) return dateStr;
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agt', 'Sep', 'Okt', 'Nov', 'Des'];
    const mIdx = parseInt(parts[1], 10) - 1;
    return `${parseInt(parts[2], 10)} ${months[mIdx] || parts[1]} ${parts[0]}`;
}

export default function RoiInvestorCard({ roiSummary, isSuperadmin = false, saving = false, onRequestSettle, onOpenConfig }) {
    const [expandedInvestors, setExpandedInvestors] = useState({});

    const investors = roiSummary?.investors || [];
    const totalPending = Number(roiSummary?.totalPending) || 0;
    const totalPendingCount = Number(roiSummary?.totalPendingCount) || 0;
    const totalSettled = Number(roiSummary?.totalSettled) || 0;

    if (investors.length === 0 && totalPending === 0 && totalSettled === 0) {
        return null;
    }

    return (
        <div style={{
            background: 'var(--bg-card)',
            border: '1px solid rgba(99, 102, 241, 0.3)',
            borderRadius: '14px',
            padding: '1.25rem',
            boxShadow: 'var(--shadow-sm)',
            display: 'flex',
            flexDirection: 'column',
            gap: '1rem',
        }}>
            {/* Header Card */}
            <div style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '0.75rem',
            }}>
                <div>
                    <div style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.45rem',
                        fontSize: '0.88rem',
                        fontWeight: 800,
                        color: '#818cf8',
                        textTransform: 'uppercase',
                        letterSpacing: '0.04em',
                    }}>
                        <span className="material-icons-round" style={{ fontSize: '1.15rem' }}>precision_manufacturing</span>
                        Setoran ROI Investor Mesin
                    </div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
                        Tagihan ROI otomatis dari HPP Jahit Internal (Arus Kas) maupun input manual • Total Sudah Disetor: <strong style={{ color: '#10b981' }}>{formatCurrency(totalSettled)}</strong>
                    </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                    <div style={{
                        padding: '0.42rem 0.8rem',
                        borderRadius: '10px',
                        background: totalPending > 0 ? 'rgba(245, 158, 11, 0.14)' : 'rgba(16, 185, 129, 0.12)',
                        border: totalPending > 0 ? '1px solid rgba(245, 158, 11, 0.35)' : '1px solid rgba(16, 185, 129, 0.3)',
                        fontSize: '0.82rem',
                        fontWeight: 700,
                        color: totalPending > 0 ? '#f59e0b' : '#10b981',
                    }}>
                        {totalPending > 0
                            ? `Belum Setor: ${formatCurrency(totalPending)} (${totalPendingCount} tagihan)`
                            : 'Semua ROI Sudah Disetor'}
                    </div>

                    {isSuperadmin && onOpenConfig && (
                        <button
                            type="button"
                            onClick={onOpenConfig}
                            style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.3rem',
                                padding: '0.42rem 0.75rem',
                                borderRadius: '8px',
                                border: '1px solid rgba(99, 102, 241, 0.4)',
                                background: 'rgba(99, 102, 241, 0.1)',
                                color: '#818cf8',
                                fontSize: '0.78rem',
                                fontWeight: 700,
                                cursor: 'pointer',
                            }}
                        >
                            <span className="material-icons-round" style={{ fontSize: '0.95rem' }}>tune</span>
                            Atur ROI
                        </button>
                    )}
                </div>
            </div>

            {/* Grid per Investor */}
            <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))',
                gap: '0.9rem',
            }}>
                {investors.map((inv, idx) => {
                    const color = INVESTOR_COLORS[idx % INVESTOR_COLORS.length];
                    const items = inv.pendingItems || [];
                    const hasPending = inv.pendingCount > 0 && inv.pendingTotal > 0;
                    const isExpanded = expandedInvestors[inv.investor] !== undefined
                        ? expandedInvestors[inv.investor]
                        : (items.length > 0 && items.length <= 3);

                    return (
                        <div key={inv.investor} style={{
                            background: 'var(--bg-secondary)',
                            border: hasPending ? `1px solid ${color}55` : '1px solid var(--border-color)',
                            borderRadius: '12px',
                            padding: '1rem',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '0.75rem',
                        }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem' }}>
                                <div>
                                    <span style={{
                                        display: 'inline-block',
                                        padding: '0.16rem 0.6rem',
                                        borderRadius: '999px',
                                        fontSize: '0.74rem',
                                        fontWeight: 800,
                                        background: `${color}22`,
                                        color,
                                        marginBottom: '0.35rem',
                                    }}>
                                        Investor: {inv.investor}
                                    </span>
                                    <div style={{
                                        fontSize: '1.35rem',
                                        fontWeight: 800,
                                        color: hasPending ? '#f59e0b' : '#10b981',
                                        lineHeight: 1.2,
                                    }}>
                                        {formatCurrency(inv.pendingTotal)}
                                    </div>
                                    <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
                                        {hasPending
                                            ? `${inv.pendingCount} tagihan menunggu setor`
                                            : 'Tidak ada tagihan belum setor'}
                                        {inv.settledTotal > 0 ? ` • Sudah disetor: ${formatCurrency(inv.settledTotal)}` : ''}
                                    </div>
                                </div>

                                {isSuperadmin && hasPending && (
                                    <button
                                        type="button"
                                        disabled={saving}
                                        onClick={() => onRequestSettle({
                                            mode: 'batch',
                                            investor: inv.investor,
                                            ids: items.map(it => it.id),
                                            total: inv.pendingTotal,
                                            count: inv.pendingCount,
                                        })}
                                        style={{
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: '0.3rem',
                                            padding: '0.45rem 0.78rem',
                                            borderRadius: '8px',
                                            border: 'none',
                                            background: '#10b981',
                                            color: '#fff',
                                            fontSize: '0.76rem',
                                            fontWeight: 700,
                                            cursor: saving ? 'not-allowed' : 'pointer',
                                            whiteSpace: 'nowrap',
                                        }}
                                        title={`Setor seluruh tagihan milik ${inv.investor} sekaligus`}
                                    >
                                        <span className="material-icons-round" style={{ fontSize: '0.95rem' }}>done_all</span>
                                        Setor Semua
                                    </button>
                                )}
                            </div>

                            {items.length > 0 && (
                                <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: '0.6rem' }}>
                                    <button
                                        type="button"
                                        onClick={() => setExpandedInvestors(prev => ({ ...prev, [inv.investor]: !isExpanded }))}
                                        style={{
                                            width: '100%',
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'space-between',
                                            background: 'transparent',
                                            border: 'none',
                                            padding: 0,
                                            color: 'var(--text-secondary)',
                                            fontSize: '0.76rem',
                                            fontWeight: 700,
                                            cursor: 'pointer',
                                        }}
                                    >
                                        <span>Rincian Pesanan / Tagihan ({items.length})</span>
                                        <span className="material-icons-round" style={{ fontSize: '1.05rem' }}>
                                            {isExpanded ? 'expand_less' : 'expand_more'}
                                        </span>
                                    </button>

                                    {isExpanded && (
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', marginTop: '0.55rem', maxHeight: '220px', overflowY: 'auto' }}>
                                            {items.map(it => (
                                                <div key={it.id} style={{
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    justifyContent: 'space-between',
                                                    gap: '0.5rem',
                                                    padding: '0.48rem 0.65rem',
                                                    borderRadius: '8px',
                                                    background: 'var(--bg-primary)',
                                                    border: '1px solid var(--border-color)',
                                                    fontSize: '0.76rem',
                                                }}>
                                                    <div style={{ minWidth: 0, flex: 1 }}>
                                                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
                                                            <span style={{
                                                                padding: '0.08rem 0.4rem',
                                                                borderRadius: '5px',
                                                                fontSize: '0.68rem',
                                                                fontWeight: 700,
                                                                background: it.source_order_id ? 'rgba(99, 102, 241, 0.16)' : 'rgba(148, 163, 184, 0.18)',
                                                                color: it.source_order_id ? '#818cf8' : 'var(--text-secondary)',
                                                            }}>
                                                                {it.source_order_id ? `#${it.source_order_id}` : 'Manual'}
                                                            </span>
                                                            <span style={{ color: 'var(--text-muted)', fontSize: '0.7rem' }}>
                                                                {formatDate(it.date)}
                                                            </span>
                                                        </div>
                                                        <div style={{
                                                            marginTop: '0.18rem',
                                                            color: 'var(--text-primary)',
                                                            fontWeight: 600,
                                                            whiteSpace: 'nowrap',
                                                            overflow: 'hidden',
                                                            textOverflow: 'ellipsis',
                                                        }} title={it.description}>
                                                            {it.description}
                                                        </div>
                                                    </div>

                                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexShrink: 0 }}>
                                                        <strong style={{ color: '#f59e0b', fontSize: '0.78rem' }}>
                                                            {formatCurrency(it.amount)}
                                                        </strong>
                                                        {isSuperadmin && (
                                                            <button
                                                                type="button"
                                                                disabled={saving}
                                                                onClick={() => onRequestSettle({ mode: 'single', item: it })}
                                                                style={{
                                                                    padding: '0.24rem 0.55rem',
                                                                    borderRadius: '6px',
                                                                    border: '1px solid rgba(16, 185, 129, 0.45)',
                                                                    background: 'rgba(16, 185, 129, 0.14)',
                                                                    color: '#10b981',
                                                                    fontSize: '0.7rem',
                                                                    fontWeight: 700,
                                                                    cursor: saving ? 'not-allowed' : 'pointer',
                                                                }}
                                                            >
                                                                Setor
                                                            </button>
                                                        )}
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
