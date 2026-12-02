'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import styles from '../../landing.module.css';
import { NAV_LINKS, waLink } from './data';
import OrderTrackerModal from './OrderTrackerModal';

export default function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [showTracker, setShowTracker] = useState(false);
  const [catalogOpen, setCatalogOpen] = useState(false);
  const catalogRef = useRef(null);

  useEffect(() => {
    function handleScroll() {
      setScrolled(window.scrollY > 30);
    }
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    if (!catalogOpen) return;
    function handleClickOutside(e) {
      if (catalogRef.current && !catalogRef.current.contains(e.target)) {
        setCatalogOpen(false);
      }
    }
    function handleEscape(e) {
      if (e.key === 'Escape') setCatalogOpen(false);
    }
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleEscape);
    };
  }, [catalogOpen]);

  return (
    <>
      <header className={`${styles.navbar} ${scrolled ? styles.navbarScrolled : ''}`}>
        <div className={`${styles.container} ${styles.navContainer}`}>
          <Link href="/" className={styles.navLogo}>
            <Image
              src="/landing/web/logo-full-white.png"
              alt="Gotten Indonesia Logo"
              width={160}
              height={36}
              priority
              className={styles.navLogoImg}
            />
          </Link>

          <nav>
            <ul className={styles.navMenu}>
              {NAV_LINKS.map((link) => (
                <li key={link.href}>
                  <a href={link.href} className={styles.navLink}>
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <div className={styles.navActions}>
            <div ref={catalogRef} style={{ position: 'relative' }}>
              <button
                type="button"
                onClick={() => setCatalogOpen((v) => !v)}
                className={styles.btnNavStaff}
                aria-expanded={catalogOpen}
                aria-haspopup="menu"
                style={{
                  borderColor: 'rgba(239, 68, 68, 0.4)',
                  color: '#dc2626',
                  background: 'rgba(239, 68, 68, 0.06)',
                  cursor: 'pointer',
                  fontWeight: 700,
                }}
                title="Unduh E-Katalog & Pricelist Gotten Indonesia (PDF)"
              >
                <span className="material-icons-round" style={{ fontSize: '18px', color: '#dc2626' }}>
                  picture_as_pdf
                </span>
                <span>E-Katalog</span>
                <span
                  className="material-icons-round"
                  style={{
                    fontSize: '18px',
                    transition: 'transform 0.2s ease',
                    transform: catalogOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                  }}
                >
                  expand_more
                </span>
              </button>

              {catalogOpen && (
                <div
                  role="menu"
                  style={{
                    position: 'absolute',
                    top: 'calc(100% + 8px)',
                    right: 0,
                    minWidth: '270px',
                    background: '#ffffff',
                    border: '1px solid #e2e8f0',
                    borderRadius: '14px',
                    boxShadow: '0 14px 36px rgba(15, 23, 42, 0.14)',
                    padding: '0.45rem',
                    zIndex: 1100,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.25rem',
                  }}
                >
                  <a
                    role="menuitem"
                    href="/E-KATALOG%20JERSEY%20GOTTEN-1.pdf"
                    download="E-KATALOG-JERSEY-GOTTEN-2026.pdf"
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setCatalogOpen(false)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.75rem',
                      padding: '0.65rem 0.75rem',
                      borderRadius: '10px',
                      textDecoration: 'none',
                      color: '#0f172a',
                      transition: 'background 0.15s ease',
                    }}
                  >
                    <div style={{
                      width: '36px',
                      height: '36px',
                      borderRadius: '9px',
                      background: 'rgba(239, 68, 68, 0.1)',
                      color: '#dc2626',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}>
                      <span className="material-icons-round" style={{ fontSize: '20px' }}>picture_as_pdf</span>
                    </div>
                    <div>
                      <div style={{ fontSize: '0.86rem', fontWeight: 700, color: '#0f172a', lineHeight: 1.2 }}>
                        E-Katalog Jersey
                      </div>
                      <div style={{ fontSize: '0.74rem', color: '#64748b', marginTop: '0.15rem' }}>
                        Daftar paket &amp; desain jersey (PDF)
                      </div>
                    </div>
                  </a>

                  <a
                    role="menuitem"
                    href="/PRICELIST%20GOTTEN%20MERCH%20%26%20WORKWEAR.pdf"
                    download="PRICELIST-GOTTEN-MERCH-WORKWEAR-2026.pdf"
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setCatalogOpen(false)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.75rem',
                      padding: '0.65rem 0.75rem',
                      borderRadius: '10px',
                      textDecoration: 'none',
                      color: '#0f172a',
                      transition: 'background 0.15s ease',
                    }}
                  >
                    <div style={{
                      width: '36px',
                      height: '36px',
                      borderRadius: '9px',
                      background: 'rgba(5, 150, 105, 0.1)',
                      color: '#059669',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}>
                      <span className="material-icons-round" style={{ fontSize: '20px' }}>picture_as_pdf</span>
                    </div>
                    <div>
                      <div style={{ fontSize: '0.86rem', fontWeight: 700, color: '#0f172a', lineHeight: 1.2 }}>
                        Pricelist Merch &amp; Workwear
                      </div>
                      <div style={{ fontSize: '0.74rem', color: '#64748b', marginTop: '0.15rem' }}>
                        Daftar harga kaos, PDH, hoodie, dll (PDF)
                      </div>
                    </div>
                  </a>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowTracker(true)}
              className={styles.btnNavStaff}
              style={{
                borderColor: 'rgba(5, 150, 105, 0.4)',
                color: '#059669',
                background: 'rgba(5, 150, 105, 0.05)',
                cursor: 'pointer',
                fontWeight: 700
              }}
              title="Lacak progres pesanan jersey Anda"
            >
              <span className="material-icons-round" style={{ fontSize: '18px', color: '#059669' }}>
                local_shipping
              </span>
              <span>Lacak Pesanan</span>
            </button>

            <Link href="/login" className={styles.btnNavStaff}>
              <span className="material-icons-round" style={{ fontSize: '18px' }}>
                lock
              </span>
              <span>Login Staff</span>
            </Link>

            <a
              href={waLink('Halo Gotten Indonesia, saya ingin konsultasi order custom jersey / apparel.')}
              target="_blank"
              rel="noopener noreferrer"
              className={styles.btnPrimary}
              style={{ padding: '0.55rem 1.15rem', fontSize: '0.88rem' }}
            >
              <span>Konsultasi Order</span>
            </a>
          </div>
        </div>
      </header>

      {/* Modal Lacak Pesanan */}
      <OrderTrackerModal
        isOpen={showTracker}
        onClose={() => setShowTracker(false)}
      />
    </>
  );
}
