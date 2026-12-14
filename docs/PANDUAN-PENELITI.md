# Panduan Operasional Peneliti — EduVape AR

Panduan ini ditujukan bagi peneliti (mahasiswa skripsi) untuk mengelola konten, mengaktifkan target AR, mencetak kartu responden, dan mempublikasikan WebAR secara gratis dengan HTTPS — **tanpa perlu mengubah kode HTML/JavaScript**.

---

## 1. Mengubah atau Menambah Materi (`data/materi.json`)

Seluruh teks, poin edukasi, model 3D, video YouTube, dan daftar sumber disimpan di satu berkas: `data/materi.json`.

### Mengisi Video YouTube Edukasi
1. Buka video YouTube yang sudah disetujui pembimbing, lihat alamat URL-nya.  
   Contoh: `https://www.youtube.com/watch?v=dQw4w9WgXcQ` → ID videonya adalah **`dQw4w9WgXcQ`**.
2. Buka `data/materi.json`, cari materi yang dituju, lalu isi bagian `"youtubeId"`:
   ```json
   "video": {
     "youtubeId": "dQw4w9WgXcQ",
     "judul": "Mengenal Bahaya Kandungan Vape bagi Remaja",
     "durasi": "±3 menit",
     "ringkasanCadangan": "...",
     "tautanCadangan": "https://ayosehat.kemkes.go.id/"
   }
   ```
3. Pastikan video YouTube tersebut mengizinkan *embedding* (tidak dimatikan oleh pemilik kanal).

### Menambah Materi Baru (Misalnya Materi ke-6)
Cukup salin salah satu blok objek `{ ... }` di dalam array `"materi": [ ... ]` pada `data/materi.json`, tambahkan tanda koma `,` setelah materi sebelumnya, lalu ubah `id`, `judul`, `ringkasan`, `poinPenting`, `model`, `video`, dan `sumber`. Navigasi **Next/Back** dan indikator (`1 dari 6`) akan menyesuaikan otomatis.

---

## 2. Mengganti Model 3D (`.glb`)

Prototipe ini sudah dilengkapi 8 model `.glb` ilustratif ringan di folder `assets/models/`. Jika nanti ingin mengganti dengan model 3D anatomi yang lebih detail (misalnya dari Sketchfab berlisensi CC-BY atau buatan Blender):

1. Pastikan format file adalah **`.glb`** (glTF 2.0 binary) dengan ukuran **di bawah 2–3 MB** agar cepat dimuat di jaringan seluler responden.
2. Simpan file `.glb` baru ke folder `assets/models/`.
3. Perbarui path file di `data/materi.json`, lalu cantumkan kredit pencipta model di kolom `"kreditAset"`.
4. Bila ukuran model di AR terlalu besar atau kecil, sesuaikan nilai `"skalaAR"` (misal `"0.3 0.3 0.3"` atau `"0.8 0.8 0.8"`).

---

## 3. Mengaktifkan Deteksi Kamera AR (`target.mind`)

MindAR membutuhkan berkas indeks fitur `.mind` yang dikompilasi dari gambar target `assets/targets/target-ar.png`:

1. Buka alat kompilator resmi MindAR di browser desktop:  
   `https://hiukim.github.io/mind-ar-js-doc/tools/compile`
2. Unggah berkas `assets/targets/target-ar.png` (desain sudah dibuat berdetail tinggi agar skor deteksi optimal).
3. Klik **Start** → tunggu ±10–30 detik → klik **Download compiled** untuk mengunduh berkas `targets.mind`.
4. Ubah nama berkas hasil unduhan menjadi **`target.mind`** dan letakkan di:  
   `assets/targets/target.mind`
5. Selesai! Halaman `ar.html` akan otomatis mendeteksi `assets/targets/target.mind` dan langsung mengaktifkan pelacakan kartu cetak Anda.

---

## 4. Mencetak Kartu Target & QR Code Responden

1. Setelah website di-deploy (langkah 5), buat QR Code dari URL HTTPS website (misalnya `https://nama-anda.github.io/eduvape-ar/`).
2. Buka halaman `kartu-target.html` di browser, tempelkan QR Code Anda (atau edit elemen `#qrSlot` di `kartu-target.html` untuk menyisipkan gambar QR).
3. Klik **Cetak / Simpan PDF** dan cetak di kertas **HVS tebal / matte / art carton doff** ukuran A5 atau A6.
4. **Hindari laminasi glossy (mengkilap)** karena pantulan lampu kelas dapat mengganggu pengenalan target oleh kamera.

---

## 5. Publikasi Gratis dengan HTTPS (GitHub Pages atau Netlify)

Kamera WebAR di ponsel **wajib menggunakan HTTPS**. Dua cara paling mudah dan gratis:

### Opsi A: Netlify Drop (Tercepat, ±1 Menit)
1. Buka `https://app.netlify.com/drop` dan masuk akun gratis.
2. Tarik (drag & drop) seluruh folder proyek `Skripsi` ke halaman Netlify Drop.
3. Netlify otomatis memberikan link **HTTPS** yang langsung bisa dibuka dari Android Chrome dan iOS Safari.

### Opsi B: GitHub Pages (Stabil & Mudah Revisi)
1. Unggah seluruh isi folder proyek ini ke repositori GitHub (misal `eduvape-ar`).
2. Masuk ke **Settings → Pages → Source: Deploy from a branch (`main` / root)**.
3. Tunggu ±1 menit hingga link HTTPS aktif di `https://<username>.github.io/eduvape-ar/`.

---

## 6. Checklist Uji Lapangan Sebelum Pengambilan Data

- [ ] Semua 5 materi (khususnya **Kesehatan Reproduksi**) sudah ditinjau & disetujui pembimbing.
- [ ] Video YouTube sudah diisi dan dites putar di **Android (Chrome)** dan **iPhone (Safari)**.
- [ ] Berkas `assets/targets/target.mind` sudah terpasang dan diuji pada **kartu hasil cetak** (bukan hanya di layar laptop) dalam cahaya ruang kelas.
- [ ] Uji skenario kamera terlepas dari kartu: pastikan posisi materi tetap tersimpan.
- [ ] Uji skenario membuka link dari WhatsApp: pastikan peringatan *"Buka di Chrome/Safari"* muncul dengan jelas.
