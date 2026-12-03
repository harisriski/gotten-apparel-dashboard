'use client';

import React from 'react';

export const PAGE_SIZE_OPTIONS = [
    { value: '25', label: '25' },
    { value: '50', label: '50' },
    { value: '100', label: '100' },
    { value: 'all', label: 'Semua' },
];

export function paginateList(items = [], currentPage = 1, pageSize = '25') {
    const safeList = Array.isArray(items) ? items : [];
    const totalItems = safeList.length;

    if (pageSize === 'all') {
        return {
            totalItems,
            perPage: Math.max(1, totalItems),
            totalPages: 1,
            safePage: 1,
            startIdx: totalItems > 0 ? 1 : 0,
            endIdx: totalItems,
            pagedItems: safeList,
        };
    }

    const perPage = parseInt(pageSize, 10) || 25;
    const totalPages = Math.max(1, Math.ceil(totalItems / perPage));
    const safePage = Math.min(Math.max(1, Number(currentPage) || 1), totalPages);
    const start = (safePage - 1) * perPage;
    const pagedItems = safeList.slice(start, start + perPage);

    return {
        totalItems,
        perPage,
        totalPages,
        safePage,
        startIdx: totalItems > 0 ? start + 1 : 0,
        endIdx: Math.min(totalItems, start + perPage),
        pagedItems,
    };
}

function buildPageNumbers(safePage, totalPages) {
    if (totalPages <= 5) {
        return Array.from({ length: totalPages }, (_, i) => i + 1);
    }
    const pages = [1];
    if (safePage > 3) pages.push('...');
    for (let i = Math.max(2, safePage - 1); i <= Math.min(totalPages - 1, safePage + 1); i++) {
        pages.push(i);
    }
    if (safePage < totalPages - 2) pages.push('...');
    pages.push(totalPages);
    return pages;
}

export function ListPaginationTop({
    totalItems = 0,
    pageSize = '25',
    onPageSizeChange,
    currentPage = 1,
    onPageChange,
    itemLabel = 'data',
    extraLeft = null,
    rounded = false,
    style = {},
}) {
    const { perPage, totalPages, safePage, startIdx, endIdx } = paginateList(
        Array.from({ length: totalItems }),
        currentPage,
        pageSize
    );

    const rangeText = totalItems === 0
        ? `0 ${itemLabel}`
        : `Menampilkan ${pageSize === 'all' ? `1–${totalItems}` : `${startIdx}–${endIdx}`} dari ${totalItems} ${itemLabel}`;

    return (
        <div style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            padding: '0.65rem 1.15rem',
            background: 'var(--bg-secondary)',
            flexWrap: 'wrap',
            gap: '0.5rem',
            fontSize: '0.8rem',
            color: 'var(--text-secondary)',
            ...(rounded
                ? {
                    border: '1px solid var(--border-color)',
                    borderRadius: '10px',
                    marginBottom: '0.85rem',
                }
                : {
                    borderBottom: '1px solid var(--border-color)',
                }),
            ...style,
        }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                <span>Tampilkan:</span>
                <select
                    value={pageSize}
                    onChange={(e) => onPageSizeChange?.(e.target.value)}
                    style={{
                        width: 'auto',
                        height: '30px',
                        padding: '0.15rem 0.5rem',
                        borderRadius: '6px',
                        border: '1px solid var(--border-hover)',
                        background: 'var(--bg-primary)',
                        color: 'var(--text-primary)',
                        fontSize: '0.8rem',
                        fontWeight: 600,
                        cursor: 'pointer',
                    }}
                >
                    {PAGE_SIZE_OPTIONS.map(opt => (
                        <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                </select>
                <span>{rangeText}</span>
                {extraLeft}
            </div>

            {pageSize !== 'all' && totalPages > 1 && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                    <button
                        type="button"
                        disabled={safePage <= 1}
                        onClick={() => onPageChange?.(Math.max(1, safePage - 1))}
                        title="Halaman Sebelumnya"
                        style={{
                            width: '28px',
                            height: '28px',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            borderRadius: '6px',
                            border: '1px solid var(--border-color)',
                            background: 'var(--bg-primary)',
                            color: safePage <= 1 ? 'var(--text-muted)' : 'var(--text-primary)',
                            cursor: safePage <= 1 ? 'not-allowed' : 'pointer',
                            fontWeight: 700,
                        }}
                    >
                        ‹
                    </button>
                    <span style={{ padding: '0 0.35rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                        Hal {safePage} / {totalPages}
                    </span>
                    <button
                        type="button"
                        disabled={safePage >= totalPages}
                        onClick={() => onPageChange?.(Math.min(totalPages, safePage + 1))}
                        title="Halaman Berikutnya"
                        style={{
                            width: '28px',
                            height: '28px',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            borderRadius: '6px',
                            border: '1px solid var(--border-color)',
                            background: 'var(--bg-primary)',
                            color: safePage >= totalPages ? 'var(--text-muted)' : 'var(--text-primary)',
                            cursor: safePage >= totalPages ? 'not-allowed' : 'pointer',
                            fontWeight: 700,
                        }}
                    >
                        ›
                    </button>
                </div>
            )}
        </div>
    );
}

export function ListPaginationBottom({
    totalItems = 0,
    pageSize = '25',
    currentPage = 1,
    onPageChange,
    itemLabel = 'data',
    rounded = false,
    style = {},
}) {
    const perPage = pageSize === 'all' ? Math.max(1, totalItems) : (parseInt(pageSize, 10) || 25);
    const totalPages = pageSize === 'all' ? 1 : Math.max(1, Math.ceil(totalItems / perPage));
    const safePage = Math.min(Math.max(1, Number(currentPage) || 1), totalPages);

    if (pageSize === 'all' || totalPages <= 1) return null;

    const pages = buildPageNumbers(safePage, totalPages);

    return (
        <div style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            padding: '0.85rem 1.15rem',
            fontSize: '0.82rem',
            color: 'var(--text-secondary)',
            flexWrap: 'wrap',
            gap: '0.6rem',
            ...(rounded
                ? {
                    border: '1px solid var(--border-color)',
                    borderRadius: '10px',
                    background: 'var(--bg-card)',
                    marginTop: '0.85rem',
                }
                : {
                    borderTop: '1px solid var(--border-color)',
                }),
            ...style,
        }}>
            <span>
                Halaman <strong>{safePage}</strong> dari <strong>{totalPages}</strong> ({totalItems} {itemLabel})
            </span>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
                <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => onPageChange?.(Math.max(1, safePage - 1))}
                    style={{
                        padding: '0.35rem 0.75rem',
                        borderRadius: '7px',
                        border: '1px solid var(--border-color)',
                        background: 'var(--bg-secondary)',
                        color: safePage <= 1 ? 'var(--text-muted)' : 'var(--text-primary)',
                        cursor: safePage <= 1 ? 'not-allowed' : 'pointer',
                        fontWeight: 600,
                    }}
                >
                    Sebelumnya
                </button>

                {pages.map((p, idx) => (
                    p === '...' ? (
                        <span key={`ell-${idx}`} style={{ padding: '0 0.25rem', color: 'var(--text-muted)' }}>…</span>
                    ) : (
                        <button
                            type="button"
                            key={p}
                            onClick={() => onPageChange?.(p)}
                            style={{
                                minWidth: '30px',
                                height: '30px',
                                padding: '0 0.45rem',
                                borderRadius: '7px',
                                border: safePage === p ? '1px solid #6366f1' : '1px solid var(--border-color)',
                                background: safePage === p ? '#6366f1' : 'var(--bg-secondary)',
                                color: safePage === p ? '#ffffff' : 'var(--text-primary)',
                                cursor: 'pointer',
                                fontWeight: safePage === p ? 700 : 500,
                            }}
                        >
                            {p}
                        </button>
                    )
                ))}

                <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => onPageChange?.(Math.min(totalPages, safePage + 1))}
                    style={{
                        padding: '0.35rem 0.75rem',
                        borderRadius: '7px',
                        border: '1px solid var(--border-color)',
                        background: 'var(--bg-secondary)',
                        color: safePage >= totalPages ? 'var(--text-muted)' : 'var(--text-primary)',
                        cursor: safePage >= totalPages ? 'not-allowed' : 'pointer',
                        fontWeight: 600,
                    }}
                >
                    Berikutnya
                </button>
            </div>
        </div>
    );
}
