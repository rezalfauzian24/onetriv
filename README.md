# ONE TRIV — Marketplace Open Trip Berbasis Web dengan Integrasi AI Agent

**Tim Pengen Jadi Wapres — Universitas Nusa Putra Sukabumi (Tech League 2026)**
- Rezal Fauzian
- M Arbi Maulana
- Muhamad Andhika

---

## Ringkasan Sistem

**ONE TRIV** adalah aplikasi web *full-stack* berbentuk *marketplace open trip* Indonesia yang menggabungkan perencanaan perjalanan bahasa alami (*Goal-Driven Trip Search*), *Autonomous Tool-Calling Agent* yang membaca kuota/cuaca/biaya nyata dari sistem, *Agent Action Log* transparan, *Approval Gate* satu penawaran, simulasi pembayaran *Midtrans Sandbox*, serta *Dashboard Mitra UMKM* dengan isolasi kepemilikan data.

### Fitur Utama Sesuai Proposal
1. **Goal-Driven Trip Search & Katalog Biasa**: Pencarian open trip memakai bahasa alami Bahasa Indonesia maupun penjelajahan katalog berfilter destinasi & aktivitas.
2. **Autonomous Tool-Calling Agent (Read-Only Authority)**:
   - Terintegrasi dengan SDK resmi `@google/genai` (model `gemini-helium` + Interactions Function Calling) disertai *Deterministic Autonomous Tool-Calling Planner* sehingga langsung dapat diuji tanpa wajib mengisi API key terlebih dahulu.
   - Hanya memiliki **4 fungsi baca** sesuai Gambar 1 & Tabel 2 proposal:
     - `search_trips`
     - `check_availability`
     - `get_weather_forecast` (Open-Meteo API dengan batas jangkauan **≤ 16 hari**)
     - `calculate_price` (kalkulasi biaya eksak oleh fungsi sistem, bukan ditebak model)
   - Bertanya balik apabila data kurang (misalnya jumlah peserta belum disebutkan) dan menawarkan pelonggaran batasan berbasis katalog nyata apabila anggaran/durasi tidak terpenuhi (tidak mengarang paket).
3. **Agent Action Log**: Menampilkan rencana sub-tugas, fungsi yang dipanggil beserta argumen & output basis data, dan status sesi (tanpa menampilkan *chain-of-thought* internal model).
4. **Approval Gate & Midtrans Sandbox**:
   - Token penawaran tunggal (`OFR-...`) dengan tiga tombol keputusan: **Setujui dan Tahan Slot**, **Sesuaikan**, atau **Tolak**.
   - Penahanan slot dilakukan secara atomik di backend selama 15 menit setelah disetujui wisatawan, dilanjutkan simulasi pembayaran **Midtrans Snap Sandbox** (QRIS, BCA VA, Mandiri Bill, GoPay).
5. **Dashboard Mitra UMKM**:
   - Mengelola paket open trip, menambah jadwal, menyesuaikan kuota kursi secara *real-time*, serta mengonfirmasi atau menolak pesanan masuk (dengan pengembalian kuota otomatis dan isolasi data per mitra).

---

## Cara Menjalankan & Akun Demo Juri

```bash
npm install
npm run dev
```

1. **Halaman Selamat Datang (Wisatawan & Mitra)**: `http://localhost:3000`
   - **Akun Demo Wisatawan**: `rezal@nusaputra.ac.id` / `demo123` (atau klik tombol **Demo Wisatawan**)
   - **Akun Demo Mitra (Sudah Disetujui)**: `arbi@bajophinisi.id` / `demo123` (atau klik tombol **Demo Mitra (Disetujui)**)
   - **Akun Demo Mitra (Menunggu Persetujuan)**: `wawe@purbalinggatour.id` / `demo123` (atau klik tombol **Demo Mitra (Menunggu)**)
2. **Halaman Admin Terpisah (Persetujuan Mitra)**: `http://localhost:3000/admin`
   - **Akun Demo Admin**: `admin@onetriv.id` / `admin123` (atau klik tombol **Masuk Akun Demo Admin (Juri)**)
   - Menampilkan daftar pengajuan pendaftaran mitra dengan tombol langsung **Setujui** dan **Tolak**.

- Basis data SQL lokal (`./data/onetriv.sqlite` melalui `node:sqlite`) otomatis dibuat dan diisi (*auto-seed*) dengan data sintetis destinasi Indonesia saat pertama kali dijalankan.
- Skema PostgreSQL / Supabase lengkap sesuai Gambar 1 proposal tersedia pada `supabase/schema.sql`.
- Opsional: tambahkan `GEMINI_API_KEY=...` pada `.env.local` atau masukkan langsung melalui tombol **API Key** di pojok kanan atas aplikasi.
