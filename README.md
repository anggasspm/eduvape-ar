# EduVape AR — Media Edukasi WebAR Pencegahan Vape bagi Remaja

Media edukasi WebAR statis (tanpa instalasi aplikasi, tanpa build step) untuk penelitian skripsi:  
**"Pengaruh Media Edukasi Berbasis Augmented Reality (AR) terhadap Sikap Remaja dalam Pencegahan Penggunaan Rokok Elektrik (Vape)"**.

## Fitur Lengkap (F1–F13)
- **WebAR Image Tracking (MindAR + A-Frame)** di [ar.html](ar.html): 1 gambar target menampilkan seluruh materi berurutan (`F1`, `F2`), dilengkapi kontrol skala (`+`/`-`), jeda/putar rotasi, dan kompilasi otomatis `target-ar.png` di browser bila `target.mind` belum tersedia.
- **Navigasi & Persistensi Posisi** (`F3`, `F7`): Tombol *Sebelumnya / Berikutnya*, indikator `01 / 05`, pips navigasi interaktif, serta penyimpanan otomatis posisi materi saat target sempat terlepas dari kamera.
- **Perbandingan Organ 3D Sehat vs Terdampak** (`F5`): Sakelar interaktif model `.glb` pada materi Paru-Paru, Jantung & Otak, serta Kesehatan Reproduksi.
- **Panel Tab Terstruktur** (`F4`, `F6`, `F9`, `F13`): Tab *Ringkasan*, *Cek Pemahaman (Kuis Singkat)* dengan umpan balik faktual, dan *Video & Sumber* (overlay YouTube *tap-to-play* ramah iOS + ringkasan cadangan).
- **Pelacakan Progres Anonim** (`F12`): Mencatat materi yang dibaca, skor kuis, dan durasi sesi secara lokal tanpa mengumpulkan data pribadi, lengkap dengan modal *Ringkasan Sesi Belajar* dan slot tautan kuesioner opsional.
- **Konfigurasi JSON Terpisah** (`F10`): Seluruh 5 materi awal, kuis, video, model 3D, dan referensi dikelola di [data/materi.json](data/materi.json).
- **Mode Cadangan 3D Tanpa Kamera** (`F11`) di [viewer.html](viewer.html): 3D viewer interaktif Three.js dengan kontrol orbit, zoom, rotasi, dan alur materi identik.
- **Diagnostik Browser & Panduan Bantuan** (`F8`) di [bantuan.html](bantuan.html): Deteksi *in-app browser*, status HTTPS & API kamera, serta panduan izin kamera Android Chrome dan iOS Safari.
- **Kartu Target Siap Cetak + Generator QR & Kompilator `.mind`** di [kartu-target.html](kartu-target.html): Menghasilkan QR Code SVG otomatis dari URL penelitian serta tombol 1-klik kompilasi dan unduh `target.mind`.

## Menjalankan Secara Lokal
Jalankan server HTTP lokal di direktori proyek:

```powershell
python -m http.server 8000
```

Lalu buka `http://localhost:8000/` di browser.

## Verifikasi & Regenerasi Aset
```powershell
python scripts/verify_prototype.py
python scripts/generate_assets.py
```

## Dokumentasi
- [PRD Final & Arsitektur](docs/PRD-Final.md)
- [Panduan Operasional Peneliti](docs/PANDUAN-PENELITI.md)
