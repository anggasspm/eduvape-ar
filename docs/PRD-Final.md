# PRD Final (Versi Prototipe): Media Edukasi AR Pencegahan Vape (WebAR)

**Judul Penelitian**: Pengaruh Media Edukasi Berbasis Augmented Reality (AR) terhadap Sikap Remaja dalam Pencegahan Penggunaan Rokok Elektrik (Vape)  
**Status Dokumen**: Dimatangkan untuk tahap prototipe & validasi awal  
**Bahasa Konten**: Bahasa Indonesia (sesuai usia remaja)

---

## 1. Latar Belakang & Tujuan

Media ini merupakan **media intervensi edukasi** untuk penelitian skripsi, bukan produk komersial. Prioritas utama adalah kemudahan akses di ponsel responden (Android & iOS tanpa instalasi aplikasi), keterbacaan materi yang faktual, kestabilan selama pengambilan data, serta kemudahan pembaruan konten oleh peneliti tanpa menyentuh kode inti.

### Tujuan Produk
- Menyajikan materi edukasi pencegahan vape secara interaktif berbasis WebAR langsung dari browser ponsel.
- Berjalan lintas platform di **Android (Google Chrome)** dan **iOS (Safari)** melalui tautan HTTPS / kode QR.
- Memisahkan seluruh konten materi ke berkas konfigurasi (`data/materi.json`) agar mudah ditambah atau direvisi.

### Batasan (Non-Goals)
- Bukan aplikasi native Play Store / App Store.
- Bukan simulasi anatomi medis presisi tinggi (model 3D bersifat edukatif-ilustratif).
- Bukan alat diagnosis atau layanan konsultasi medis.

---

## 2. Keputusan Kebutuhan (Hasil Pematangan)

| Aspek | Keputusan Final untuk Prototipe | Alasan |
| --- | --- | --- |
| **Arsitektur Kode** | Pure static HTML + CSS + JavaScript (tanpa build step) | Paling mudah di-host gratis dengan HTTPS (GitHub Pages / Netlify) dan mudah dirawat peneliti |
| **Mesin AR** | MindAR (Image Tracking) + A-Frame | Berjalan di browser Android & iOS, mendukung 1 gambar target untuk banyak materi |
| **Mode Cadangan (F11)** | Disertakan (`viewer.html`) dengan 3D viewer interaktif Three.js | Menjamin responden tetap bisa mempelajari seluruh materi jika kamera/browser bermasalah |
| **Deteksi Browser & Bantuan (F8)** | Deteksi otomatis in-app browser (WhatsApp, Instagram, TikTok, LINE, FB) + halaman `bantuan.html` | Mengurangi kegagalan izin kamera saat link dibuka dari aplikasi chat |
| **Aset 3D & Target AR** | 8 model `.glb` placeholder ringan (< 100 KB/file) + kartu target cetak kontras tinggi (`kartu-target.html`) | Memungkinkan uji coba langsung sejak awal sebelum aset final diganti/disempurnakan |
| **Konten Awal** | 5 materi edukasi bahasa Indonesia merujuk Kemenkes RI, WHO, dan CDC + slot video YouTube di JSON | Siap langsung ditinjau oleh peneliti dan dosen pembimbing |
| **Kuesioner / Kuis (F12–F13)** | Disiapkan sebagai ekstensi opsional di `data/materi.json` (belum diaktifkan di UI inti) | Menjaga fokus intervensi tetap seragam sampai desain pretest-posttest difinalkan |

---

## 3. Cakupan Materi Awal (5 Topik)

1. **Definisi Vape & Kandungannya** — Pengenalan perangkat pod/vape, cairan *e-liquid*, nikotin, aerosol halus, perisa, dan logam berat.
2. **Dampak Vape pada Paru-Paru** — Perbandingan 3D *Paru-Paru Sehat vs Terdampak* (iritasi saluran napas, risiko asma/bronkitis, dan EVALI).
3. **Dampak Vape pada Jantung & Otak Remaja** — Perbandingan 3D *Jantung & Otak Sehat vs Terdampak* (tekanan darah, perkembangan korteks prefrontal, dan ketergantungan nikotin).
4. **Dampak Vape terhadap Kesehatan Reproduksi** — Perbandingan 3D ilustratif ramah remaja *Sehat vs Terdampak* (stres oksidatif, pengaruh nikotin/logam berat pada kesehatan hormon & kesuburan). *(Catatan: wajib ditinjau pembimbing sebelum dipakai ke responden).*
5. **Cara Pencegahan & Strategi Menolak Vape** — Mitos vs fakta, teknik menolak tekanan sebaya, pengelolaan stres positif, dan akses bantuan berhenti merokok/vape.

---

## 4. Matriks Kebutuhan Fungsional & Implementasi

| ID | Kebutuhan | Status Prototipe | Implementasi |
| --- | --- | --- | --- |
| **F1** | Deteksi gambar target & tampilan AR | Terimplementasi | `ar.html` + `js/ar-app.js` (MindAR + A-Frame) |
| **F2** | Satu target untuk seluruh materi berurutan | Terimplementasi | Single `targetIndex: 0` dengan pergantian model dinamis |
| **F3** | Navigasi Next/Back + indikator posisi | Terimplementasi | Kontrol bawah tetap + indikator `X dari Y` & progress bar |
| **F4** | Teks penjelasan, poin penting, dan label | Terimplementasi | Panel edukasi geser/expandable ramah layar ponsel |
| **F5** | Model 3D organ kondisi sehat vs terdampak | Terimplementasi | Tombol toggle `Sehat` / `Terdampak` pada materi perbandingan |
| **F6** | Video edukasi embed YouTube | Terimplementasi | Overlay HTML modal di luar scene AR, tap-to-play (ramah iOS) + ringkasan cadangan |
| **F7** | Posisi materi tersimpan saat target hilang | Terimplementasi | State aktif di memori & `sessionStorage`, banner panduan arahkan kamera kembali |
| **F8** | Halaman bantuan & deteksi in-app browser | Terimplementasi | `bantuan.html` + banner otomatis di `index.html` & `ar.html` |
| **F9** | Daftar sumber referensi & kredit aset | Terimplementasi | Modal/panel referensi per materi bersumber dari JSON |
| **F10** | Materi dikelola di berkas JSON terpisah | Terimplementasi | `data/materi.json` |
| **F11** | Mode cadangan tanpa kamera | Terimplementasi | `viewer.html` + `js/viewer-app.js` (3D interaktif + alur materi identik) |

---

## 5. Arsitektur Berkas

```text
Skripsi/
├── index.html               # Beranda, deteksi in-app browser, pintu masuk AR & Mode 3D
├── ar.html                  # Pengalaman WebAR (MindAR + A-Frame)
├── viewer.html              # Mode cadangan 3D interaktif tanpa kamera (Three.js)
├── bantuan.html             # Panduan penggunaan, izin kamera Android/iOS, FAQ
├── kartu-target.html        # Halaman siap cetak untuk kartu/poster target AR + area QR
├── data/materi.json         # Konfigurasi aplikasi dan seluruh isi materi
├── css/style.css            # Gaya responsif mobile-first
├── js/
│   ├── config-loader.js     # Loader JSON, persistensi posisi materi, deteksi browser
│   ├── ui-components.js     # UI bersama: navigasi, panel materi, modal YouTube & referensi
│   ├── ar-app.js            # Kontroler scene MindAR + A-Frame
│   └── viewer-app.js        # Kontroler 3D viewer cadangan
├── assets/
│   ├── models/*.glb         # Model 3D ringan (< 100 KB) format glTF binary
│   └── targets/             # Gambar target AR (.svg, .png) & hasil kompilasi (target.mind)
├── scripts/
│   └── generate_assets.py   # Generator aset 3D placeholder & gambar target kontras tinggi
└── docs/
    ├── PRD-Final.md         # Dokumen ini
    └── PANDUAN-PENELITI.md  # Panduan operasional peneliti (edit konten, compile AR, deploy)
```

---

## 6. Checklist Validasi Sebelum Pengambilan Data

1. **Peninjauan Materi**: Validasi bahasa & akurasi medis (khususnya materi kesehatan reproduksi) oleh dosen pembimbing / ahli kesehatan.
2. **Pengisian Video YouTube**: Isi `youtubeId` terverifikasi di `data/materi.json` dan pastikan video tidak dibatasi embed.
3. **Kompilasi Target AR**: Unggah `assets/targets/target-ar.png` ke MindAR Compiler dan simpan hasilnya sebagai `assets/targets/target.mind`.
4. **Cetak & Uji Kartu Target**: Cetak `kartu-target.html` (disarankan kertas matte / tidak mengkilap ukuran A5 atau A6) lalu uji deteksi di pencahayaan ruang kelas.
5. **Uji Lintas Perangkat**: Uji di minimal 1 perangkat Android (Chrome) dan 1 iPhone (Safari) lewat URL HTTPS final.
