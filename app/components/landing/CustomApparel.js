'use client';

import { useState } from 'react';
import styles from '../../landing.module.css';
import { CUSTOM_APPAREL_PRODUCTS, waLink } from './data';

function ApparelCard({ product, onPreview }) {
  const [imgIdx, setImgIdx] = useState(0);
  const total = product.images.length;
  const currentImg = product.images[imgIdx];

  function prev(e) {
    e.stopPropagation();
    setImgIdx((i) => (i - 1 + total) % total);
  }

  function next(e) {
    e.stopPropagation();
    setImgIdx((i) => (i + 1) % total);
  }

  return (
    <div
      style={{
        background: '#ffffff',
        border: '1px solid #e2e8f0',
        borderRadius: '18px',
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
        boxShadow: '0 4px 20px rgba(15, 23, 42, 0.05)',
        transition: 'transform 0.2s ease, box-shadow 0.2s ease',
      }}
    >
      {/* Image Showcase with Mini Slider */}
      <div
        onClick={() => onPreview({ title: product.title, images: product.images, index: imgIdx })}
        style={{
          position: 'relative',
          width: '100%',
          aspectRatio: '4 / 3',
          background: '#f8fafc',
          overflow: 'hidden',
          cursor: 'zoom-in',
        }}
        title="Klik untuk memperbesar foto"
      >
        <img
          src={currentImg}
          alt={`${product.title} - Foto ${imgIdx + 1}`}
          loading="lazy"
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'contain',
            padding: '0.75rem',
            transition: 'opacity 0.2s ease',
          }}
        />

        {/* Top-left badge */}
        <span
          style={{
            position: 'absolute',
            top: '0.85rem',
            left: '0.85rem',
            background: 'rgba(15, 23, 42, 0.82)',
            color: '#ffffff',
            fontSize: '0.72rem',
            fontWeight: 700,
            padding: '0.3rem 0.65rem',
            borderRadius: '999px',
            backdropFilter: 'blur(4px)',
          }}
        >
          {product.badge}
        </span>

        {/* Photo counter badge if multiple */}
        {total > 1 && (
          <span
            style={{
              position: 'absolute',
              top: '0.85rem',
              right: '0.85rem',
              background: 'rgba(255, 255, 255, 0.92)',
              color: '#0f172a',
              fontSize: '0.72rem',
              fontWeight: 700,
              padding: '0.25rem 0.55rem',
              borderRadius: '999px',
              border: '1px solid #e2e8f0',
            }}
          >
            {imgIdx + 1} / {total}
          </span>
        )}

        {/* Prev / Next arrows */}
        {total > 1 && (
          <>
            <button
              type="button"
              onClick={prev}
              aria-label="Foto sebelumnya"
              style={{
                position: 'absolute',
                left: '0.65rem',
                top: '50%',
                transform: 'translateY(-50%)',
                width: '34px',
                height: '34px',
                borderRadius: '50%',
                border: '1px solid #e2e8f0',
                background: 'rgba(255, 255, 255, 0.92)',
                color: '#0f172a',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                boxShadow: '0 2px 8px rgba(0,0,0,0.1)',
              }}
            >
              <span className="material-icons-round" style={{ fontSize: '1.15rem' }}>chevron_left</span>
            </button>
            <button
              type="button"
              onClick={next}
              aria-label="Foto berikutnya"
              style={{
                position: 'absolute',
                right: '0.65rem',
                top: '50%',
                transform: 'translateY(-50%)',
                width: '34px',
                height: '34px',
                borderRadius: '50%',
                border: '1px solid #e2e8f0',
                background: 'rgba(255, 255, 255, 0.92)',
                color: '#0f172a',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                boxShadow: '0 2px 8px rgba(0,0,0,0.1)',
              }}
            >
              <span className="material-icons-round" style={{ fontSize: '1.15rem' }}>chevron_right</span>
            </button>

            {/* Dots */}
            <div
              onClick={(e) => e.stopPropagation()}
              style={{
                position: 'absolute',
                bottom: '0.65rem',
                left: '50%',
                transform: 'translateX(-50%)',
                display: 'flex',
                gap: '0.35rem',
                background: 'rgba(15, 23, 42, 0.55)',
                padding: '0.3rem 0.55rem',
                borderRadius: '999px',
              }}
            >
              {product.images.map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setImgIdx(idx)}
                  aria-label={`Lihat foto ${idx + 1}`}
                  style={{
                    width: idx === imgIdx ? '18px' : '7px',
                    height: '7px',
                    borderRadius: '999px',
                    border: 'none',
                    background: idx === imgIdx ? '#10b981' : 'rgba(255,255,255,0.65)',
                    cursor: 'pointer',
                    padding: 0,
                    transition: 'all 0.2s ease',
                  }}
                />
              ))}
            </div>
          </>
        )}
      </div>

      {/* Content */}
      <div style={{ padding: '1.25rem 1.35rem 1.35rem', display: 'flex', flexDirection: 'column', flex: 1 }}>
        <h3 className={styles.fontOswald} style={{ margin: 0, fontSize: '1.35rem', fontWeight: 700, color: '#0f172a', lineHeight: 1.2 }}>
          {product.title}
        </h3>
        <div style={{ fontSize: '0.82rem', fontWeight: 600, color: '#059669', marginTop: '0.25rem' }}>
          {product.subtitle}
        </div>
        <p style={{ fontSize: '0.9rem', color: '#64748b', lineHeight: 1.6, margin: '0.65rem 0 0.95rem' }}>
          {product.description}
        </p>

        {/* Highlights */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', marginBottom: '1.15rem' }}>
          {product.highlights.map((h) => (
            <span
              key={h}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.25rem',
                fontSize: '0.76rem',
                fontWeight: 600,
                color: '#334155',
                background: 'rgba(16, 185, 129, 0.08)',
                border: '1px solid rgba(16, 185, 129, 0.2)',
                padding: '0.25rem 0.6rem',
                borderRadius: '999px',
              }}
            >
              <span className="material-icons-round" style={{ fontSize: '0.85rem', color: '#059669' }}>check_circle</span>
              {h}
            </span>
          ))}
        </div>

        <a
          href={waLink(product.waMessage)}
          target="_blank"
          rel="noopener noreferrer"
          className={styles.btnPrimary}
          style={{
            marginTop: 'auto',
            width: '100%',
            justifyContent: 'center',
            padding: '0.7rem 1rem',
            fontSize: '0.88rem',
          }}
        >
          <span className="material-icons-round" style={{ fontSize: '1.05rem' }}>chat</span>
          <span>Tanya Harga via WhatsApp</span>
        </a>
      </div>
    </div>
  );
}

export default function CustomApparel() {
  const [lightbox, setLightbox] = useState(null); // { title, images, index }

  return (
    <section
      id="layanan"
      className={styles.section}
      style={{ background: '#ffffff', borderBottom: '1px solid #e2e8f0' }}
    >
      <div className={styles.container}>
        <div className={styles.sectionHeader}>
          <div className={styles.badgeHeader}>
            <span className="material-icons-round" style={{ fontSize: '16px' }}>
              checkroom
            </span>
            <span>Konveksi Custom Lengkap</span>
          </div>
          <h2 className={styles.sectionTitle}>
            Layanan Custom <span>Apparel Lainnya</span>
          </h2>
          <p className={styles.sectionDesc}>
            Selain spesialis <strong>Custom Jersey</strong> sebagai layanan utama, Gotten Indonesia juga melayani produksi berbagai kebutuhan konveksi custom untuk komunitas, sekolah, kampus, dan perusahaan.
          </p>
        </div>

        {/* Banner Pricelist Download Card */}
        <div style={{
          background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)',
          borderRadius: '16px',
          padding: '1.25rem 1.75rem',
          color: '#ffffff',
          marginBottom: '2rem',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '1.25rem',
          border: '1px solid rgba(255, 255, 255, 0.1)',
          boxShadow: '0 10px 25px -5px rgba(15, 23, 42, 0.25)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flex: '1 1 320px' }}>
            <div style={{
              width: '52px',
              height: '52px',
              borderRadius: '12px',
              background: 'linear-gradient(135deg, #ef4444 0%, #b91c1c 100%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              boxShadow: '0 4px 12px rgba(239, 68, 68, 0.35)'
            }}>
              <span className="material-icons-round" style={{ fontSize: '28px', color: '#ffffff' }}>
                picture_as_pdf
              </span>
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.2rem' }}>
                <span style={{
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  background: 'rgba(239, 68, 68, 0.2)',
                  color: '#fca5a5',
                  padding: '0.15rem 0.5rem',
                  borderRadius: '4px',
                  letterSpacing: '0.05em'
                }}>
                  Official Pricelist 2026
                </span>
                <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>PDF</span>
              </div>
              <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800, color: '#ffffff' }}>
                Pricelist Lengkap Gotten Merch &amp; Workwear
              </h3>
              <div style={{ fontSize: '0.82rem', color: '#cbd5e1', marginTop: '0.15rem' }}>
                Kaos Custom, Kemeja PDH/PDL, Hoodie, Polo &amp; Seragam
              </div>
            </div>
          </div>

          <a
            href="/PRICELIST%20GOTTEN%20MERCH%20%26%20WORKWEAR.pdf"
            download="PRICELIST-GOTTEN-MERCH-WORKWEAR-2026.pdf"
            target="_blank"
            rel="noopener noreferrer"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.55rem',
              padding: '0.75rem 1.4rem',
              borderRadius: '10px',
              background: '#ffffff',
              color: '#0f172a',
              fontWeight: 800,
              fontSize: '0.9rem',
              textDecoration: 'none',
              boxShadow: '0 4px 14px rgba(0,0,0,0.2)',
              transition: 'all 0.2s ease',
              flexShrink: 0
            }}
          >
            <span className="material-icons-round" style={{ fontSize: '20px', color: '#ef4444' }}>
              file_download
            </span>
            <span>Download Pricelist (PDF)</span>
          </a>
        </div>

        {/* 4 Photo-backed Product Cards */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
            gap: '1.5rem',
          }}
        >
          {CUSTOM_APPAREL_PRODUCTS.map((product) => (
            <ApparelCard
              key={product.id}
              product={product}
              onPreview={setLightbox}
            />
          ))}
        </div>

        {/* Compact Banner for Other Custom Services */}
        <div
          style={{
            marginTop: '2.25rem',
            padding: '1.5rem 1.75rem',
            borderRadius: '16px',
            background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)',
            color: '#ffffff',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '1.25rem',
            border: '1px solid rgba(255, 255, 255, 0.1)',
            boxShadow: '0 10px 25px -5px rgba(15, 23, 42, 0.2)',
          }}
        >
          <div style={{ maxWidth: '680px' }}>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', color: '#34d399', fontSize: '0.78rem', fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
              <span className="material-icons-round" style={{ fontSize: '1rem' }}>auto_awesome</span>
              Bisa Custom Sesuai Kebutuhan Anda
            </div>
            <h3 className={styles.fontOswald} style={{ margin: '0.35rem 0 0.3rem', fontSize: '1.35rem', fontWeight: 700, color: '#ffffff', lineHeight: 1.2 }}>
              Butuh Baju Olahraga Sekolah, Polo Shirt, Seragam Kerja, atau Jasa Jahit?
            </h3>
            <p style={{ margin: 0, fontSize: '0.9rem', color: '#cbd5e1', lineHeight: 1.55 }}>
              Kami siap produksi seragam olahraga, polo bordir, almamater, hingga jasa jahit makloon (<strong>@jasajahit_klaten</strong>) dengan kualitas rapi dan harga kompetitif langsung dari workshop Klaten.
            </p>
          </div>

          <a
            href={waLink('Halo Gotten Indonesia, saya ingin konsultasi pesanan custom konveksi (baju olahraga / polo / seragam / jasa jahit).')}
            target="_blank"
            rel="noopener noreferrer"
            className={styles.btnPrimary}
            style={{ padding: '0.75rem 1.3rem', fontSize: '0.9rem', whiteSpace: 'nowrap' }}
          >
            <span className="material-icons-round" style={{ fontSize: '1.1rem' }}>chat</span>
            <span>Konsultasi Custom</span>
          </a>
        </div>
      </div>

      {/* Lightbox Zoom Modal */}
      {lightbox && (
        <div
          onClick={() => setLightbox(null)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 1500,
            background: 'rgba(15, 23, 42, 0.88)',
            backdropFilter: 'blur(6px)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1.5rem',
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{ position: 'relative', maxWidth: '860px', width: '100%', textAlign: 'center' }}
          >
            <button
              type="button"
              onClick={() => setLightbox(null)}
              aria-label="Tutup"
              style={{
                position: 'absolute',
                top: '-2.75rem',
                right: 0,
                background: 'rgba(255,255,255,0.15)',
                color: '#fff',
                border: 'none',
                borderRadius: '999px',
                width: '38px',
                height: '38px',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
              }}
            >
              <span className="material-icons-round">close</span>
            </button>

            <img
              src={lightbox.images[lightbox.index]}
              alt={lightbox.title}
              style={{
                maxWidth: '100%',
                maxHeight: '78vh',
                borderRadius: '14px',
                background: '#ffffff',
                objectFit: 'contain',
                boxShadow: '0 20px 50px rgba(0,0,0,0.45)',
              }}
            />

            <div style={{ color: '#f8fafc', marginTop: '0.85rem', fontWeight: 700, fontSize: '0.95rem' }}>
              {lightbox.title} {lightbox.images.length > 1 ? `(${lightbox.index + 1} / ${lightbox.images.length})` : ''}
            </div>

            {lightbox.images.length > 1 && (
              <div style={{ display: 'flex', justifyContent: 'center', gap: '0.75rem', marginTop: '0.75rem' }}>
                <button
                  type="button"
                  onClick={() => setLightbox((lb) => ({ ...lb, index: (lb.index - 1 + lb.images.length) % lb.images.length }))}
                  style={{
                    padding: '0.45rem 1rem',
                    borderRadius: '8px',
                    border: '1px solid rgba(255,255,255,0.25)',
                    background: 'rgba(255,255,255,0.1)',
                    color: '#fff',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  ← Sebelumnya
                </button>
                <button
                  type="button"
                  onClick={() => setLightbox((lb) => ({ ...lb, index: (lb.index + 1) % lb.images.length }))}
                  style={{
                    padding: '0.45rem 1rem',
                    borderRadius: '8px',
                    border: '1px solid rgba(255,255,255,0.25)',
                    background: 'rgba(255,255,255,0.1)',
                    color: '#fff',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  Berikutnya →
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
