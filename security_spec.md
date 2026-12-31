# Security Specification — SapaCSO CRM Konsultasi Satuan Kerja

## 1. Data Invariants
1. **Isolasi Workspace & PII**: Setiap dokumen (`officers`, `satker`, `tickets`, `templates`, `workspace_meta`, `users`) hanya dapat dibaca atau dimodifikasi oleh pemilik (`ownerId == request.auth.uid`) atau Administrator terverifikasi (`deekee.ms@gmail.com` dengan `email_verified == true` atau tercatat di `/admins/{uid}`). Tidak ada `allow list: if isSignedIn();`.
2. **Integritas Relasional (Master Gate)**: Tiket konsultasi wajib merujuk `satkerId` dan `csoId` yang valid dan dimiliki workspace yang sama (`existsAfter` + `getAfter`). Pesan di `/tickets/{ticketId}/messages/{messageId}` wajib memiliki tiket induk yang valid milik pengguna yang sama.
3. **Integritas Identitas & Peran**: `ownerId` tidak dapat dipalsukan saat `create` dan bersifat *immutable* saat `update`. Pengguna tidak dapat menaikkan `roleLabel` sendiri menjadi `admin` pada `/users/{userId}` kecuali memang verified admin.
4. **Integritas Temporal**: `createdAt` wajib sama dengan `request.time` saat `create` dan bersifat *immutable*. `updatedAt` wajib sama dengan `request.time` saat `update`.
5. **Terminal State Locking**: Setelah status tiket mencapai `'selesai'`, tiket terkunci untuk operator biasa dan hanya dapat dibuka kembali atau dikoreksi oleh Admin.
6. **Batas Ukuran & Anti Shadow Field**: Semua string dibatasi panjang maksimum sesuai `firebase-blueprint.json`, ID wajib cocok `^[a-zA-Z0-9_\-]+$` (<=128 karakter), dan semua `create` wajib lolos `hasAll` + `hasOnly` sementara semua `update` wajib lolos `isValid[Entity](incoming())` + `affectedKeys().hasOnly(...)`.

## 2. Dirty Dozen Attack Payloads (Wajib `PERMISSION_DENIED`)
1. **Identity Spoofing**: Membuat `/satker/{id}` dengan `ownerId` milik pengguna lain.
2. **Privilege Escalation**: Membuat/mengubah `/users/{uid}` dengan `roleLabel: "admin"` oleh pengguna non-admin.
3. **Shadow Field Injection (Create)**: Menambahkan field liar `isVerified: true` pada payload `create` `/tickets/{id}`.
4. **Shadow Field Injection (Update)**: Menambahkan field liar `internalBypass: true` saat `update` status tiket.
5. **Email Spoofing**: Mengakses resource admin dengan `token.email == "deekee.ms@gmail.com"` tetapi `email_verified == false`.
6. **Cross-Tenant List Scraping**: Menjalankan query `list` pada `/tickets` tanpa filter `where('ownerId', '==', uid)` oleh operator non-admin.
7. **Orphaned Ticket**: Membuat tiket dengan `satkerId: "tidak-ada"` yang tidak ada di `/satker`.
8. **Orphaned Message**: Membuat pesan di `/tickets/tiket-asing/messages/m1` milik pengguna lain.
9. **Resource Poisoning (ID)**: Menggunakan path ID `/{docId}` berisi 200+ karakter atau spasi/simbol ilegal.
10. **Value Poisoning (WhatsApp)**: Memasukkan `picWhatsapp: "bukan-nomor-dan-sangat-panjang-1234567890"` yang gagal regex `^[0-9]{9,15}$`.
11. **Timestamp Forgery**: Memasukkan `createdAt` buatan klien (bukan `serverTimestamp()`) saat membuat tiket.
12. **Terminal State Bypass**: Mengubah status tiket yang sudah `'selesai'` kembali menjadi `'diproses'` oleh non-admin.
