import Image from 'next/image';
import styles from '../../landing.module.css';
import { waLink } from './data';

export default function Hero() {
  return (
    <section className={styles.heroSection}>
      <div className={styles.heroBg}>
        <Image
          src="/landing/web/hero.webp"
          alt="Jersey Gotten Detail Fabric & Print"
          fill
          priority
          className={styles.heroBgImage}
        />
        <div className={styles.heroOverlay} />
        <div className={styles.heroGridLines} />
      </div>

      <div className={`${styles.container} ${styles.heroContent}`}>
        <div className={styles.heroBadge}>
          <span className={styles.heroBadgeDot} />
          <span>Klaten Custom Jersey & Apparel • Est. 2018</span>
        </div>

        <div className={styles.heroTagline}>
          <span>Record Breaker • History Maker</span>
        </div>

        <h1 className={styles.heroHeadline}>
          Custom Jersey &amp; <br />
          <span className={styles.heroHeadlineGradient}>Konveksi Apparel</span>
        </h1>

        <p className={styles.heroDescription}>
          Spesialis pembuatan <strong>jersey olahraga full printing</strong> sebagai layanan utama — juga melayani pembuatan custom <strong>Kaos, Kemeja PDH/PDL, Hoodie, Baju Olahraga</strong>, hingga seragam tim, sekolah, kampus, &amp; instansi langsung dari workshop Klaten.
        </p>

        <div className={styles.heroCtas}>
          <a
            href={waLink('Halo Gotten Indonesia, saya ingin konsultasi pesanan custom jersey / apparel.')}
            target="_blank"
            rel="noopener noreferrer"
            className={styles.btnPrimary}
          >
            <span className="material-icons-round">chat</span>
            <span>Konsultasi via WhatsApp</span>
          </a>

          <a href="#harga" className={styles.btnSecondary}>
            <span className="material-icons-round">sports_soccer</span>
            <span>Lihat Paket Jersey</span>
          </a>
        </div>
      </div>
    </section>
  );
}
