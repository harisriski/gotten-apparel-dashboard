'use client';

import { useEffect, useRef, useState } from 'react';

export async function downloadExcelFromUrl(url, fallbackFilename) {
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) {
        let msg = 'Gagal mengunduh file Excel.';
        try {
            const errJson = await res.json();
            if (errJson?.error) msg = errJson.error;
        } catch {
            // ignore JSON parse failure
        }
        throw new Error(msg);
    }

    const blob = await res.blob();
    const disposition = res.headers.get('Content-Disposition') || '';
    const match = disposition.match(/filename="?([^"]+)"?/i);
    const filename = match?.[1] || fallbackFilename;

    const blobUrl = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(blobUrl);
}

export async function fetchExportJson(url) {
    const res = await fetch(url, { cache: 'no-store' });
    const data = await res.json();
    if (!res.ok) {
        throw new Error(data?.error || 'Gagal memuat data export.');
    }
    return data;
}

export default function ExportDropdown({
    options = [],
    disabled = false,
    loading = false,
    label = 'Export',
    align = 'right',
}) {
    const [open, setOpen] = useState(false);
    const containerRef = useRef(null);

    useEffect(() => {
        if (!open) return;
        function handleClickOutside(e) {
            if (containerRef.current && !containerRef.current.contains(e.target)) {
                setOpen(false);
            }
        }
        function handleEscape(e) {
            if (e.key === 'Escape') setOpen(false);
        }
        document.addEventListener('mousedown', handleClickOutside);
        document.addEventListener('keydown', handleEscape);
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
            document.removeEventListener('keydown', handleEscape);
        };
    }, [open]);

    const isBlocked = disabled || loading || options.length === 0;

    return (
        <div ref={containerRef} style={{ position: 'relative', display: 'inline-block' }}>
            <button
                type="button"
                disabled={isBlocked}
                onClick={() => setOpen(prev => !prev)}
                className="btn-secondary"
                style={{
                    height: '38px',
                    padding: '0 0.85rem',
                    fontSize: '0.84rem',
                    fontWeight: 600,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.4rem',
                    borderRadius: '8px',
                    border: '1px solid var(--border-color)',
                    background: 'var(--bg-card)',
                    color: 'var(--text-primary)',
                    cursor: isBlocked ? 'not-allowed' : 'pointer',
                    opacity: isBlocked ? 0.65 : 1,
                    whiteSpace: 'nowrap',
                }}
                title="Export laporan (.xlsx / PDF)"
            >
                <span className="material-icons-round" style={{ fontSize: '1.05rem', color: '#10b981' }}>
                    {loading ? 'hourglass_top' : 'download'}
                </span>
                <span>{loading ? 'Menyiapkan...' : label}</span>
                <span className="material-icons-round" style={{ fontSize: '1.05rem', opacity: 0.75 }}>
                    {open ? 'expand_less' : 'expand_more'}
                </span>
            </button>

            {open && !isBlocked && (
                <div
                    style={{
                        position: 'absolute',
                        top: 'calc(100% + 6px)',
                        [align === 'left' ? 'left' : 'right']: 0,
                        minWidth: '280px',
                        background: 'var(--bg-card)',
                        border: '1px solid var(--border-color)',
                        borderRadius: '10px',
                        boxShadow: '0 10px 28px rgba(0, 0, 0, 0.22)',
                        padding: '0.35rem',
                        zIndex: 60,
                    }}
                >
                    {options.map((opt, idx) => (
                        <button
                            key={idx}
                            type="button"
                            onClick={() => {
                                setOpen(false);
                                opt.onClick?.();
                            }}
                            style={{
                                width: '100%',
                                display: 'flex',
                                alignItems: 'flex-start',
                                gap: '0.65rem',
                                padding: '0.6rem 0.7rem',
                                border: 'none',
                                background: 'transparent',
                                borderRadius: '8px',
                                cursor: 'pointer',
                                textAlign: 'left',
                                color: 'var(--text-primary)',
                                transition: 'background 0.15s ease',
                            }}
                            onMouseEnter={e => { e.currentTarget.style.background = 'var(--bg-secondary)'; }}
                            onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; }}
                        >
                            <span
                                className="material-icons-round"
                                style={{
                                    fontSize: '1.2rem',
                                    marginTop: '1px',
                                    color: opt.iconColor || 'var(--accent-primary)',
                                }}
                            >
                                {opt.icon || 'description'}
                            </span>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                                <span style={{ fontSize: '0.84rem', fontWeight: 600 }}>{opt.label}</span>
                                {opt.sublabel && (
                                    <span style={{ fontSize: '0.73rem', color: 'var(--text-secondary)', lineHeight: 1.3 }}>
                                        {opt.sublabel}
                                    </span>
                                )}
                            </div>
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}
