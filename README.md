# CineCode Studio — Google AI Studio Motion Graphic Generator

**CineCode Studio** adalah aplikasi web studio untuk menghasilkan konten video motion graphic berbasis kode — **Short (9:16, > 1 menit)** dan **Long (16:9, 3–5 menit)** — cukup dengan memasukkan **Gemini API Key dari Google AI Studio** (tanpa perlu setup Google OAuth).

## Cara Menjalankan

### Opsi 1 — Langsung Buka di Browser / Live Server
1. Ekstrak folder `cinecode-studio`.
2. Buka `index.html` langsung di browser (atau jalankan lewat VS Code Live Server / hosting statis).
3. Ambil API Key gratis di **[Google AI Studio](https://aistudio.google.com/app/apikey)**, masukkan ke kolom **Gemini API Key**, lalu klik **Verifikasi API Key & Masuk Studio**.

### Opsi 2 — Jalankan Local Server (`npm start`)
```bash
cd cinecode-studio
npm start
```
Lalu buka **`http://localhost:3000`** di browser.

## Fitur Utama

- **Verifikasi Langsung Google AI Studio**: API Key diverifikasi langsung ke `generativelanguage.googleapis.com` sebelum studio terbuka dan hanya disimpan secara lokal di browser (`localStorage`).
- **Short (9:16, >1 menit) & Long (16:9, 3–5 menit)** dengan renderer **Nano Banana 3** (**Gaya Roblox**, **Kartun Flat**, **Wayang Kulit**, **Art Cut Paper**, dan gaya kustom).
- **Preview 60 FPS**, **Revisi & Riwayat Versi**, serta **Download Video nyata (`.webm`/`.mp4`)**, **Kode Animasi (`.js`)**, dan **Storyboard (`.json`)**.
