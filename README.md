# Gambit

Aplikasi catur dua pemain yang berjalan di browser tanpa dependency eksternal.

## Fitur

- Papan responsif dengan orientasi yang bisa dibalik
- Validasi gerakan legal dan perlindungan raja dari skak
- Skak, skakmat, pat, dan beberapa kondisi seri
- Rok, en passant, dan pilihan promosi bidak
- Riwayat gerakan, undo, dan reset

## Menjalankan

Butuh Node.js 20 atau lebih baru.

```sh
npm start
```

Buka [http://127.0.0.1:4173](http://127.0.0.1:4173). Server hanya mendengarkan pada loopback lokal.

## Verifikasi

```sh
npm test
npm run check
```
