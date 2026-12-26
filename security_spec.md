# Security Specification — STAI Siliwangi Digital Campus

## 1. Data Invariants
1. Hanya `rifkistaisiliwangi@gmail.com` dengan `email_verified == true` yang diizinkan menjadi Super Admin / Owner utama dan tidak dapat dicabut oleh admin biasa.
2. Pengguna baru yang mendaftar mandiri selalu memperoleh peran `MAHASISWA` dengan status `pending` (tidak dapat memilih `ADMIN`, `DOSEN`, atau `SUPER_ADMIN`).
3. Mahasiswa tidak dapat mengubah nilai (`grades`), absensi yang telah dikunci (`attendance.isLocked == true`), atau menyetujui pembayaran uang kas sendiri (`cash_payments.status == 'lunas'`).
4. Nominal tagihan kas awal adalah `Rp8.000` per bulan; hanya Admin Keuangan / Super Admin yang dapat mengubah `settings/cash_config`.
5. Data biometrik wajah (`face_enrollments`) tidak pernah menyimpan foto wajah secara publik; hanya menyimpan status persetujuan dan hash deskriptor lokal.
6. Semua log audit (`admin_activity_logs`, `payment_audit_logs`) bersifat append-only dan tidak dapat dihapus atau dimodifikasi dari klien.
7. Seluruh kueri daftar (`allow list`) pada koleksi PII mengevaluasi `resource.data` terhadap `request.auth.uid` atau pemeriksaan peran terpercaya.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Self-Role Escalation**: Mahasiswa mengirim `role: "SUPER_ADMIN"` saat membuat `profiles/{uid}` -> DENIED.
2. **Email Spoofing**: Akun dengan email `rifkistaisiliwangi@gmail.com` namun `email_verified: false` mencoba menulis ke `admins/{uid}` -> DENIED.
3. **Self-Approve Payment**: Mahasiswa mengirim `status: "lunas"` saat membuat `cash_payments/{id}` -> DENIED.
4. **Modify Own Grade**: Mahasiswa memperbarui `grades/{id}.finalScore = 100` -> DENIED.
5. **Unlock Locked Attendance**: Mahasiswa mengubah `attendance/{id}.status = "HADIR"` saat `isLocked == true` -> DENIED.
6. **Shadow Field Injection**: Payload menyertakan field tak terdaftar `isVerified: true` pada `student_registrations/{uid}` -> DENIED.
7. **ID Poisoning**: Path ID sepanjang 200 karakter berisi karakter ilegal pada `courses/{courseId}` -> DENIED.
8. **Cross-User PII Read**: Mahasiswa A membaca `profiles/{mahasiswaB}` atau `cash_payments` milik Mahasiswa B -> DENIED.
9. **Delete Audit Log**: Admin biasa mencoba menghapus `admin_activity_logs/{id}` -> DENIED.
10. **Demote Super Admin**: Admin biasa mencoba mengubah `admins/{superAdminUid}` -> DENIED.
11. **Oversized String DoS**: Payload mengirim `body` sepanjang 20.000 karakter pada `announcements` -> DENIED.
12. **Client Timestamp Forgery**: Payload mengirim `createdAt` statis bukan `request.time` -> DENIED.
