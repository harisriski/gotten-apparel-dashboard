'use client';

import React, { createContext, useContext, useState, useCallback, useEffect, useRef } from 'react';

const DialogContext = createContext(null);

const VARIANT_STYLES = {
    danger: {
        iconBg: 'rgba(239, 68, 68, 0.14)',
        iconColor: '#ef4444',
        btnBg: '#ef4444',
        btnColor: '#ffffff',
        defaultIcon: 'delete_outline',
    },
    warning: {
        iconBg: 'rgba(245, 158, 11, 0.15)',
        iconColor: '#f59e0b',
        btnBg: '#f59e0b',
        btnColor: '#111827',
        defaultIcon: 'warning_amber',
    },
    success: {
        iconBg: 'rgba(16, 185, 129, 0.14)',
        iconColor: '#10b981',
        btnBg: '#10b981',
        btnColor: '#ffffff',
        defaultIcon: 'restore',
    },
    info: {
        iconBg: 'rgba(59, 130, 246, 0.14)',
        iconColor: '#3b82f6',
        btnBg: '#3b82f6',
        btnColor: '#ffffff',
        defaultIcon: 'info',
    },
};

export function DialogProvider({ children }) {
    const [dialog, setDialog] = useState(null);
    const resolverRef = useRef(null);

    const closeWith = useCallback((result) => {
        const resolve = resolverRef.current;
        resolverRef.current = null;
        setDialog(null);
        if (resolve) resolve(result);
    }, []);

    const confirmDialog = useCallback((options) => {
        return new Promise((resolve) => {
            resolverRef.current = resolve;
            setDialog({
                mode: 'confirm',
                title: options.title || 'Konfirmasi',
                message: options.message || '',
                note: options.note || '',
                variant: options.variant || 'danger',
                icon: options.icon || '',
                confirmText: options.confirmText || 'Ya, Lanjutkan',
                cancelText: options.cancelText || 'Batal',
            });
        });
    }, []);

    const alertDialog = useCallback((options) => {
        const normalized = typeof options === 'string'
            ? { title: 'Perhatian', message: options, variant: 'warning' }
            : options;
        return new Promise((resolve) => {
            resolverRef.current = resolve;
            setDialog({
                mode: 'alert',
                title: normalized.title || 'Perhatian',
                message: normalized.message || '',
                note: normalized.note || '',
                variant: normalized.variant || 'warning',
                icon: normalized.icon || '',
                confirmText: normalized.okText || 'Mengerti',
            });
        });
    }, []);

    useEffect(() => {
        if (!dialog) return;
        function handleKeyDown(e) {
            if (e.key === 'Escape') {
                e.preventDefault();
                closeWith(dialog.mode === 'confirm' ? false : undefined);
            }
        }
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [dialog, closeWith]);

    const styleCfg = dialog ? (VARIANT_STYLES[dialog.variant] || VARIANT_STYLES.danger) : null;

    return (
        <DialogContext.Provider value={{ confirmDialog, alertDialog }}>
            {children}

            {dialog && styleCfg && (
                <div
                    onClick={() => closeWith(dialog.mode === 'confirm' ? false : undefined)}
                    style={{
                        position: 'fixed',
                        inset: 0,
                        background: 'rgba(0, 0, 0, 0.65)',
                        backdropFilter: 'blur(4px)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        zIndex: 2000,
                        padding: '1rem',
                    }}
                >
                    <div
                        onClick={(e) => e.stopPropagation()}
                        style={{
                            background: 'var(--bg-secondary)',
                            border: '1px solid var(--border-hover)',
                            borderRadius: '16px',
                            width: '100%',
                            maxWidth: '430px',
                            boxShadow: 'var(--shadow-lg)',
                            overflow: 'hidden',
                            animation: 'fadeIn 0.15s ease-out',
                        }}
                    >
                        <div style={{ padding: '1.5rem 1.45rem 1.35rem', textAlign: 'center' }}>
                            <div style={{
                                width: '52px',
                                height: '52px',
                                borderRadius: '50%',
                                background: styleCfg.iconBg,
                                color: styleCfg.iconColor,
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                marginBottom: '0.9rem',
                            }}>
                                <span className="material-icons-round" style={{ fontSize: '1.7rem' }}>
                                    {dialog.icon || styleCfg.defaultIcon}
                                </span>
                            </div>

                            <h3 style={{
                                margin: '0 0 0.45rem',
                                fontSize: '1.08rem',
                                fontWeight: 700,
                                color: 'var(--text-primary)',
                            }}>
                                {dialog.title}
                            </h3>

                            <p style={{
                                fontSize: '0.86rem',
                                color: 'var(--text-secondary)',
                                margin: 0,
                                lineHeight: 1.55,
                                whiteSpace: 'pre-line',
                            }}>
                                {dialog.message}
                            </p>

                            {dialog.note && (
                                <div style={{
                                    marginTop: '0.85rem',
                                    padding: '0.6rem 0.85rem',
                                    borderRadius: '8px',
                                    background: 'var(--bg-primary)',
                                    border: '1px solid var(--border-color)',
                                    fontSize: '0.78rem',
                                    color: 'var(--text-secondary)',
                                    lineHeight: 1.45,
                                }}>
                                    {dialog.note}
                                </div>
                            )}

                            <div style={{
                                display: 'flex',
                                justifyContent: 'center',
                                gap: '0.6rem',
                                marginTop: '1.25rem',
                            }}>
                                {dialog.mode === 'confirm' && (
                                    <button
                                        type="button"
                                        onClick={() => closeWith(false)}
                                        style={{
                                            padding: '0.58rem 1.15rem',
                                            borderRadius: '8px',
                                            border: '1px solid var(--border-hover)',
                                            background: 'transparent',
                                            color: 'var(--text-secondary)',
                                            fontWeight: 600,
                                            fontSize: '0.86rem',
                                            cursor: 'pointer',
                                        }}
                                    >
                                        {dialog.cancelText}
                                    </button>
                                )}

                                <button
                                    type="button"
                                    autoFocus
                                    onClick={() => closeWith(dialog.mode === 'confirm' ? true : undefined)}
                                    style={{
                                        padding: '0.58rem 1.25rem',
                                        borderRadius: '8px',
                                        border: 'none',
                                        background: styleCfg.btnBg,
                                        color: styleCfg.btnColor,
                                        fontWeight: 700,
                                        fontSize: '0.86rem',
                                        cursor: 'pointer',
                                        minWidth: '100px',
                                    }}
                                >
                                    {dialog.confirmText}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </DialogContext.Provider>
    );
}

export function useDialog() {
    const ctx = useContext(DialogContext);
    if (!ctx) {
        return {
            confirmDialog: async (opts) => window.confirm(opts.message || opts.title || ''),
            alertDialog: async (opts) => window.alert(typeof opts === 'string' ? opts : opts.message || ''),
        };
    }
    return ctx;
}
