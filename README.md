# Koperasi Merah Putih — Aplikasi Cek NIK & Penjualan Sembako

Aplikasi web untuk pengecekan NIK KTP, pemantauan kuota pembelian sembako (Beras, Gas LPG, Minyak Goreng, Gula Pasir, dan produk tambahan), pencatatan transaksi kasir, daftar warga, serta fitur **Scan KTP otomatis**.

## Menjalankan di Komputer Lokal (Windows)

Cukup klik 2x file **`mulai-koperasi.bat`** di folder ini. File tersebut akan otomatis:
1. Menyalakan **Server AI OCR Lokal (`RapidOCR`)** di port `8765` (gratis, offline, tanpa batas scan).
2. Menyalakan **Aplikasi Web** di port `5175`.
3. Membuka `http://localhost:5175` di browser.

## Deploy ke GitHub + Vercel / Netlify

1. Upload folder proyek ini ke repository GitHub (`.gitignore` sudah mengecualikan `node_modules` dan `ocr-server/.venv`).
2. Hubungkan repository GitHub ke **Vercel** atau **Netlify** (konfigurasi `vercel.json` dan `netlify.toml` sudah siap pakai):
   - Build command: `npm run build`
   - Output directory: `dist`
3. Setiap koperasi yang membuka link web Anda dapat langsung:
   - Mengatur **Nama Koperasi**, **Wilayah/Alamat** (misal desa masing-masing), **Daftar Produk**, **Harga**, dan **Kuota** di menu **Pengaturan**.
   - Menyimpan data warga & transaksi secara terpisah di browser masing-masing (`localStorage`) + ekspor CSV/JSON.
   - Menggunakan **Scan KTP** via **Mode AI Vision (Gemini API Key gratis masing-masing koperasi)**, atau OCR browser, atau menghubungkan server AI OCR lokal.
