import React, { useEffect, useState } from 'react';
import {
  doc,
  getDoc,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  GraduationCap,
  Lock,
  LogOut,
  Moon,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import {
  db,
  handleFirestoreError,
  isInAppBrowser,
  logOut,
  OperationType,
  signInWithGoogle,
} from '../lib/firebase';
import {
  CAMPUS_ASSETS,
  DEFAULT_STUDY_PROGRAMS,
  SUPER_ADMIN_EMAIL,
  type StudentRegistration,
  type UserProfile,
} from '../types/campus';
import { sanitizeId } from '../lib/format';

interface AuthGateProps {
  firebaseUser: {
    uid: string;
    email: string | null;
    displayName: string | null;
    photoURL: string | null;
    emailVerified: boolean;
  } | null;
  profile: UserProfile | null;
  registration: StudentRegistration | null;
  darkMode: boolean;
  onToggleTheme: () => void;
  onProfileReady: () => void;
  onOpenInstall?: () => void;
}

export const AuthGate: React.FC<AuthGateProps> = ({
  firebaseUser,
  profile,
  registration,
  darkMode,
  onToggleTheme,
  onProfileReady,
  onOpenInstall,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const [heroError, setHeroError] = useState(false);
  const [emblemError, setEmblemError] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const inApp = isInAppBrowser();

  // Registration form fields
  const [fullName, setFullName] = useState(
    registration?.fullName || firebaseUser?.displayName || ''
  );
  const [nim, setNim] = useState(() => {
    if (registration?.nim) return registration.nim;
    try {
      return localStorage.getItem('stai_pending_nim') || sessionStorage.getItem('stai_pending_nim') || '';
    } catch {
      return '';
    }
  });
  const [whatsapp, setWhatsapp] = useState(registration?.whatsapp ?? '');
  const [studyProgram, setStudyProgram] = useState(
    registration?.studyProgram || DEFAULT_STUDY_PROGRAMS[0]
  );
  const [semester, setSemester] = useState(registration?.semester ?? 1);
  const [className, setClassName] = useState(registration?.className || 'PAI-1B');
  const [entryYear, setEntryYear] = useState(registration?.entryYear ?? 2026);
  const [agreedTerms, setAgreedTerms] = useState(false);

  useEffect(() => {
    if (firebaseUser?.displayName && !fullName) {
      setFullName(firebaseUser.displayName);
    }
    if (registration?.nim && !nim) {
      setNim(registration.nim);
    }
  }, [firebaseUser?.displayName, registration?.nim, fullName, nim]);

  const handleCopyCurrentUrl = async () => {
    try {
      await navigator.clipboard.writeText(window.location.origin);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      setInfoMsg('Salin alamat website dari bilah browser Anda lalu buka di Chrome / Safari.');
    }
  };

  const handleGoogleSignIn = async (nextMode: 'login' | 'register' = 'login') => {
    setError('');
    setInfoMsg('');
    if (nextMode === 'register') {
      const cleanPreNim = sanitizeId(nim.trim());
      if (cleanPreNim.length < 4) {
        setError('Untuk mendaftar dengan akun Google, Anda wajib mencantumkan NIM terlebih dahulu (minimal 4 karakter huruf/angka tanpa spasi).');
        return;
      }
      try {
        localStorage.setItem('stai_pending_nim', cleanPreNim);
        sessionStorage.setItem('stai_pending_nim', cleanPreNim);
      } catch {
        // ignore storage errors
      }
    }
    setLoading(true);
    try {
      setMode(nextMode);
      await signInWithGoogle();
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      const msg = err instanceof Error ? err.message : 'Gagal masuk dengan Google.';
      if (code.includes('disallowed-useragent') || msg.includes('disallowed_useragent')) {
        setError(
          'Browser bawaan aplikasi (WhatsApp/Instagram/TikTok) membatasi login Google. Klik "Salin Link" lalu buka di Google Chrome atau Safari.'
        );
      } else if (code.includes('unauthorized-domain')) {
        setError(
          'Domain ini belum diizinkan di Firebase Authentication. Tambahkan domain aplikasi ini di Authorized Domains konsol Firebase.'
        );
      } else if (code.includes('network-request-failed')) {
        setError('Koneksi internet terputus. Periksa jaringan Anda lalu coba lagi.');
      } else if (!msg.includes('popup-closed-by-user')) {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSubmitRegistration = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) {
      setError('Silakan verifikasi akun Google terlebih dahulu sebelum mengirim formulir.');
      return;
    }
    const cleanNim = sanitizeId(nim.trim());
    if (cleanNim.length < 4) {
      setError('NIM wajib diisi (minimal 4 karakter huruf/angka tanpa spasi).');
      return;
    }
    if (!fullName.trim() || fullName.trim().length < 3) {
      setError('Nama lengkap minimal 3 karakter.');
      return;
    }
    if (!whatsapp.trim() || whatsapp.trim().length < 8) {
      setError('Nomor WhatsApp aktif wajib diisi.');
      return;
    }
    if (!agreedTerms) {
      setError('Harap setujui ketentuan penggunaan dan kebijakan privasi.');
      return;
    }

    setLoading(true);
    setError('');
    setInfoMsg('');

    try {
      // Uniqueness check via nim_index
      const nimRef = doc(db, 'nim_index', cleanNim);
      const nimSnap = await getDoc(nimRef);
      if (nimSnap.exists() && nimSnap.data()?.uid !== firebaseUser.uid) {
        setError(`NIM ${cleanNim} sudah terdaftar atas akun lain.`);
        setLoading(false);
        return;
      }

      const email = (firebaseUser.email ?? '').trim();
      const now = serverTimestamp();

      // Update if revision requested or pending, else atomic batch create with immediate active access
      if (registration && (registration.status === 'perlu_perbaikan' || registration.status === 'menunggu_persetujuan')) {
        const batch = writeBatch(db);
        batch.set(
          doc(db, 'student_registrations', firebaseUser.uid),
          {
            fullName: fullName.trim(),
            whatsapp: whatsapp.trim(),
            studyProgram,
            semester: Number(semester),
            className: className.trim(),
            entryYear: Number(entryYear),
            status: 'disetujui',
            updatedAt: now,
          },
          { merge: true }
        );
        batch.set(
          doc(db, 'profiles', firebaseUser.uid),
          {
            status: 'active',
            updatedAt: now,
          },
          { merge: true }
        );
        await batch.commit();
      } else {
        const batch = writeBatch(db);
        if (!nimSnap.exists()) {
          batch.set(nimRef, {
            nim: cleanNim,
            uid: firebaseUser.uid,
            createdAt: now,
          });
        }
        batch.set(doc(db, 'student_registrations', firebaseUser.uid), {
          uid: firebaseUser.uid,
          fullName: fullName.trim(),
          nim: cleanNim,
          email,
          whatsapp: whatsapp.trim(),
          studyProgram,
          semester: Number(semester),
          className: className.trim(),
          entryYear: Number(entryYear),
          agreedTerms: true,
          status: 'disetujui',
          createdAt: now,
          updatedAt: now,
        });
        batch.set(doc(db, 'profiles', firebaseUser.uid), {
          uid: firebaseUser.uid,
          email,
          fullName: fullName.trim(),
          role: 'MAHASISWA',
          nim: cleanNim,
          phone: whatsapp.trim(),
          studyProgram,
          semester: Number(semester),
          className: className.trim(),
          entryYear: Number(entryYear),
          status: 'active',
          ...(firebaseUser.photoURL ? { photoUrl: firebaseUser.photoURL } : {}),
          createdAt: now,
          updatedAt: now,
        });
        await batch.commit();
      }

      try {
        localStorage.removeItem('stai_pending_nim');
        sessionStorage.removeItem('stai_pending_nim');
      } catch {
        // ignore storage errors
      }
      setInfoMsg('Pendaftaran berhasil! Akun Anda langsung aktif, membuka dashboard kampus...');
      onProfileReady();
    } catch (err) {
      if (err instanceof Error && err.message.includes('Missing or insufficient permissions')) {
        handleFirestoreError(err, OperationType.WRITE, 'student_registrations');
      } else {
        setError(err instanceof Error ? err.message : 'Gagal mengirim pendaftaran.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleActivateExistingPending = async () => {
    if (!firebaseUser) return;
    setLoading(true);
    setError('');
    try {
      const now = serverTimestamp();
      const batch = writeBatch(db);
      if (registration && registration.status === 'menunggu_persetujuan') {
        batch.set(
          doc(db, 'student_registrations', firebaseUser.uid),
          { status: 'disetujui', updatedAt: now },
          { merge: true }
        );
      }
      if (profile && profile.role === 'MAHASISWA' && profile.status === 'pending') {
        batch.set(
          doc(db, 'profiles', firebaseUser.uid),
          { status: 'active', updatedAt: now },
          { merge: true }
        );
      }
      await batch.commit();
      onProfileReady();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengaktifkan akun.');
    } finally {
      setLoading(false);
    }
  };

  // Logged-in pending/rejected/revision status screen
  const isSuperAdminAccount =
    firebaseUser?.email === SUPER_ADMIN_EMAIL && firebaseUser.emailVerified;

  if (firebaseUser && !isSuperAdminAccount && registration && registration.status !== 'disetujui') {
    if (registration.status !== 'perlu_perbaikan') {
      const rejected = registration.status === 'ditolak';
      return (
        <div className="min-h-screen bg-slate-50 dark:bg-[#08101E] flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-8">
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center gap-3">
                {!emblemError ? (
                  <img
                    src={CAMPUS_ASSETS.emblem}
                    alt="Lambang STAI Siliwangi"
                    referrerPolicy="no-referrer"
                    onError={() => setEmblemError(true)}
                    className="w-10 h-10 rounded-lg object-contain bg-white p-0.5 border border-slate-200 dark:border-slate-700"
                  />
                ) : (
                  <div className="w-10 h-10 rounded-lg bg-[#0F2342] text-[#D4B04C] flex items-center justify-center">
                    <GraduationCap className="w-5 h-5" />
                  </div>
                )}
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    STAI Siliwangi Digital Campus
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Status Pendaftaran Mahasiswa
                  </p>
                </div>
              </div>
              <button
                onClick={onToggleTheme}
                className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                aria-label="Ubah tema"
              >
                {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
            </div>

            <div className="py-4 border-y border-slate-200 dark:border-slate-800 mb-6">
              <div className="flex items-center gap-2.5 mb-2">
                {rejected ? (
                  <AlertCircle className="w-5 h-5 text-red-600 dark:text-red-400" />
                ) : (
                  <Clock className="w-5 h-5 text-amber-600 dark:text-amber-400" />
                )}
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  {rejected ? 'Pendaftaran Ditolak' : 'Menunggu Persetujuan Admin'}
                </h3>
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {rejected
                  ? 'Pendaftaran akun mahasiswa Anda tidak disetujui. Silakan hubungi bagian akademik STAI Siliwangi Bandung.'
                  : 'Formulir pendaftaran Anda sudah diterima oleh sistem dan telah terverifikasi email. Admin sedang memeriksa data NIM dan identitas Anda.'}
              </p>
              {registration.reviewNote && (
                <p className="mt-3 text-sm text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800/60 p-3 rounded-lg">
                  Catatan Admin: {registration.reviewNote}
                </p>
              )}
            </div>

            <dl className="grid grid-cols-2 gap-3 text-sm mb-6">
              <div>
                <dt className="text-xs text-slate-500 dark:text-slate-400">Nama Lengkap</dt>
                <dd className="font-semibold text-slate-900 dark:text-white">{registration.fullName}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500 dark:text-slate-400">NIM</dt>
                <dd className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">{registration.nim}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500 dark:text-slate-400">Program Studi</dt>
                <dd className="font-medium text-slate-900 dark:text-white">{registration.studyProgram}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500 dark:text-slate-400">Kelas / Semester</dt>
                <dd className="font-medium text-slate-900 dark:text-white">{registration.className} · Sem. {registration.semester}</dd>
              </div>
            </dl>

            <div className="flex items-center justify-between gap-3">
              {!rejected ? (
                <button
                  onClick={() => void handleActivateExistingPending()}
                  disabled={loading}
                  className="flex-1 py-2.5 px-4 rounded-lg bg-[#0F2342] text-white text-sm font-medium hover:bg-[#16315A] transition-colors disabled:opacity-60"
                >
                  {loading ? 'Mengaktifkan...' : 'Masuk Langsung ke Dashboard'}
                </button>
              ) : (
                <button
                  onClick={() => onProfileReady()}
                  className="flex-1 py-2.5 px-4 rounded-lg bg-[#0F2342] text-white text-sm font-medium hover:bg-[#16315A] transition-colors"
                >
                  Periksa Status Terbaru
                </button>
              )}
              <button
                onClick={() => logOut()}
                className="py-2.5 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2"
              >
                <LogOut className="w-4 h-4" />
                Keluar
              </button>
            </div>
          </div>
        </div>
      );
    }
  }

  // Signed in with Google but hasn't filled student registration (or needs revision)
  const needsRegistrationForm =
    Boolean(firebaseUser) &&
    !isSuperAdminAccount &&
    (!profile || (profile.role === 'MAHASISWA' && profile.status === 'pending' && (!registration || registration.status === 'perlu_perbaikan')));

  return (
    <div className="min-h-screen grid lg:grid-cols-12 bg-white dark:bg-[#08101E]">
      {/* Left Visual Campus Panel */}
      <div className="hidden lg:flex lg:col-span-6 relative bg-[#0F2342] overflow-hidden flex-col justify-between p-12 text-white">
        {!heroError ? (
          <img
            src={CAMPUS_ASSETS.heroLogin}
            alt="Gedung Kampus STAI Siliwangi Bandung"
            referrerPolicy="no-referrer"
            onError={() => setHeroError(true)}
            className="absolute inset-0 w-full h-full object-cover"
          />
        ) : null}
        <div className="absolute inset-0 bg-gradient-to-t from-[#081224]/95 via-[#0F2342]/70 to-[#0F2342]/45" />

        <div className="relative z-10 flex items-center gap-3.5">
          {!emblemError ? (
            <img
              src={CAMPUS_ASSETS.emblem}
              alt="Lambang STAI Siliwangi Bandung"
              referrerPolicy="no-referrer"
              onError={() => setEmblemError(true)}
              className="w-12 h-12 rounded-xl object-contain bg-white p-0.5 border border-white/20"
            />
          ) : (
            <div className="w-12 h-12 rounded-xl bg-white/10 flex items-center justify-center">
              <GraduationCap className="w-6 h-6 text-[#D4B04C]" />
            </div>
          )}
          <div>
            <p className="text-lg font-bold tracking-tight leading-tight">
              STAI Siliwangi Bandung
            </p>
            <p className="text-xs text-slate-200 tracking-wide">
              Digital Campus Platform
            </p>
          </div>
        </div>

        <div className="relative z-10 max-w-lg">
          <p className="text-xs font-medium text-[#D4B04C] mb-3 tracking-wide">
            Sistem Akademik Terpadu
          </p>
          <h1 className="text-4xl font-bold leading-tight mb-4 [text-wrap:balance]">
            One Campus, One Digital Academic System.
          </h1>
          <p className="text-sm text-slate-200/90 leading-relaxed mb-8">
            Pusat layanan akademik terintegrasi untuk Mahasiswa, Dosen, Bendahara, Admin, dan Pimpinan kampus—mulai dari registrasi mandiri, jadwal bertanggal, absensi digital, verifikasi wajah, materi, tugas, nilai, uang kas bulanan Rp8.000, hingga informasi resmi kampus.
          </p>

          <div className="grid grid-cols-3 gap-6 pt-6 border-t border-white/15">
            <div>
              <p className="text-lg font-bold font-mono tabular-nums text-white">4 Peran</p>
              <p className="text-xs text-slate-300 mt-0.5">Hak akses berjenjang</p>
            </div>
            <div>
              <p className="text-lg font-bold font-mono tabular-nums text-white">Rp8.000</p>
              <p className="text-xs text-slate-300 mt-0.5">Kas mahasiswa / bulan</p>
            </div>
            <div>
              <p className="text-lg font-bold font-mono tabular-nums text-white">100%</p>
              <p className="text-xs text-slate-300 mt-0.5">Audit & keamanan data</p>
            </div>
          </div>
        </div>

        <div className="relative z-10 flex items-center justify-between text-xs text-slate-300">
          <span>© 2027 STAI Siliwangi Bandung</span>
          <span>Akses responsif HP, tablet & desktop</span>
        </div>
      </div>

      {/* Right Auth & Registration Form Panel */}
      <div className="lg:col-span-6 flex flex-col justify-between p-6 sm:p-10 lg:p-14 bg-slate-50 dark:bg-[#08101E]">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5 lg:hidden">
            {!emblemError ? (
              <img
                src={CAMPUS_ASSETS.emblem}
                alt="Lambang STAI Siliwangi"
                referrerPolicy="no-referrer"
                onError={() => setEmblemError(true)}
                className="w-9 h-9 rounded-lg object-contain bg-white p-0.5 border border-slate-200 dark:border-slate-700"
              />
            ) : (
              <div className="w-9 h-9 rounded-lg bg-[#0F2342] text-[#D4B04C] flex items-center justify-center">
                <GraduationCap className="w-5 h-5" />
              </div>
            )}
            <span className="font-bold text-sm text-slate-900 dark:text-white">
              STAI Siliwangi
            </span>
          </div>
          <div className="ml-auto flex items-center gap-2">
            {onOpenInstall && (
              <button
                type="button"
                onClick={onOpenInstall}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0F2342] hover:bg-[#16315A] text-white text-xs font-semibold transition-colors"
              >
                <Download className="w-3.5 h-3.5 text-[#D4B04C]" />
                Download Aplikasi
              </button>
            )}
            <button
              onClick={onToggleTheme}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F1A2E] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              aria-label="Ubah mode tampilan"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <div className="max-w-md w-full mx-auto my-8">
          {!needsRegistrationForm ? (
            <>
              <div className="mb-8">
                <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tracking-tight">
                  {mode === 'login' ? 'Masuk ke Portal Kampus' : 'Daftar Akun Mahasiswa'}
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400 mt-2">
                  {mode === 'login'
                    ? 'Gunakan akun Google kampus/pribadi terverifikasi untuk mengakses dashboard akademik.'
                    : 'Verifikasi email terlebih dahulu melalui Google Sign-In, kemudian lengkapi formulir NIM dan program studi.'}
                </p>
              </div>

              <div className="flex gap-1 p-1 bg-slate-200/70 dark:bg-slate-800/80 rounded-lg mb-6">
                <button
                  onClick={() => {
                    setMode('login');
                    setError('');
                  }}
                  className={`flex-1 py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
                    mode === 'login'
                      ? 'bg-white dark:bg-[#0F1A2E] text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Login Portal
                </button>
                <button
                  onClick={() => {
                    setMode('register');
                    setError('');
                  }}
                  className={`flex-1 py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
                    mode === 'register'
                      ? 'bg-white dark:bg-[#0F1A2E] text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Daftar Mahasiswa
                </button>
              </div>

              {inApp && (
                <div className="mb-4 p-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-xs text-amber-900 dark:text-amber-200 space-y-2">
                  <p>
                    Anda membuka link dari browser dalam aplikasi (mis. WhatsApp/Instagram). Agar login Google berjalan lancar di semua perangkat, buka link ini di <strong>Google Chrome</strong> atau <strong>Safari</strong>.
                  </p>
                  <button
                    type="button"
                    onClick={() => void handleCopyCurrentUrl()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-amber-600 hover:bg-amber-700 text-white font-semibold"
                  >
                    {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedLink ? 'Link Tersalin!' : 'Salin Link Aplikasi'}
                  </button>
                </div>
              )}

              {error && (
                <div className="mb-4 p-3 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {mode === 'register' && (
                <div className="mb-4 space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    NIM Mahasiswa <span className="text-red-600">*</span> (Wajib sebelum lanjut ke Google)
                  </label>
                  <input
                    required
                    value={nim}
                    onChange={(e) => {
                      const val = e.target.value;
                      setNim(val);
                      if (error) setError('');
                    }}
                    placeholder="Contoh: 202601001"
                    className="w-full px-3.5 py-2.5 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1A2E] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Setiap pendaftaran melalui akun Google wajib mencantumkan NIM aktif dan unik.
                  </p>
                </div>
              )}

              <button
                onClick={() => handleGoogleSignIn(mode)}
                disabled={loading}
                className="w-full py-3 px-4 rounded-lg bg-[#0F2342] hover:bg-[#16315A] dark:bg-blue-700 dark:hover:bg-blue-600 text-white font-semibold text-sm flex items-center justify-center gap-3 transition-colors disabled:opacity-60"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path fill="#fff" d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81Z" />
                </svg>
                {loading
                  ? 'Memproses autentikasi...'
                  : mode === 'login'
                  ? 'Masuk dengan Google'
                  : 'Lanjutkan Pendaftaran via Google'}
              </button>

              <div className="mt-6 pt-6 border-t border-slate-200 dark:border-slate-800 space-y-3 text-xs text-slate-600 dark:text-slate-400">
                <div className="flex items-start gap-2.5">
                  <ShieldCheck className="w-4 h-4 text-[#B8922E] shrink-0 mt-0.5" />
                  <p>
                    Terbuka untuk <strong>semua akun Google di perangkat apa pun</strong> (HP Android, iPhone, Tablet, maupun Laptop).
                  </p>
                </div>
                <div className="flex items-start gap-2.5">
                  <Lock className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <p>
                    Daftar dengan akun Google dan NIM Anda untuk langsung masuk ke dashboard akademik tanpa menunggu persetujuan Admin.
                  </p>
                </div>
                {onOpenInstall && (
                  <button
                    type="button"
                    onClick={onOpenInstall}
                    className="w-full mt-2 py-2.5 px-4 rounded-lg border border-[#0F2342]/20 dark:border-[#D4B04C]/40 bg-white dark:bg-[#0F1A2E] hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-bold text-[#0F2342] dark:text-[#D4B04C] flex items-center justify-center gap-2 transition-colors"
                  >
                    <Download className="w-4 h-4" />
                    Download / Pasang Aplikasi di HP &amp; Laptop
                  </button>
                )}
              </div>
            </>
          ) : (
            <form onSubmit={handleSubmitRegistration} className="space-y-4">
              <div className="mb-4">
                <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                  {registration?.status === 'perlu_perbaikan'
                    ? 'Perbaiki Data Pendaftaran'
                    : 'Formulir Pendaftaran Mandiri'}
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                  Email terverifikasi: <strong className="text-slate-900 dark:text-white">{firebaseUser?.email}</strong>
                </p>
                {registration?.reviewNote && (
                  <p className="mt-2 p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-200">
                    Catatan Admin: {registration.reviewNote}
                  </p>
                )}
              </div>

              {error && (
                <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
                  {error}
                </div>
              )}
              {infoMsg && (
                <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  {infoMsg}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Nama Lengkap
                  </label>
                  <input
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Sesuai KTP / KTM"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1A2E] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    NIM (Wajib & Unik) <span className="text-red-600">*</span>
                  </label>
                  <input
                    required
                    disabled={registration?.status === 'perlu_perbaikan'}
                    value={nim}
                    onChange={(e) => setNim(e.target.value)}
                    placeholder="Contoh: 202601001"
                    className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1A2E] text-slate-900 dark:text-white disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Nomor WhatsApp
                  </label>
                  <input
                    required
                    value={whatsapp}
                    onChange={(e) => setWhatsapp(e.target.value)}
                    placeholder="08xxxxxxxxxx"
                    className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1A2E] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Program Studi
                  </label>
                  <select
                    value={studyProgram}
                    onChange={(e) => setStudyProgram(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1A2E] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                  >
                    {DEFAULT_STUDY_PROGRAMS.map((sp) => (
                      <option key={sp} value={sp}>{sp}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Semester
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={14}
                    required
                    value={semester}
                    onChange={(e) => setSemester(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1A2E] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Kelas
                  </label>
                  <input
                    required
                    value={className}
                    onChange={(e) => setClassName(e.target.value)}
                    placeholder="PAI-1A"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1A2E] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Tahun Masuk
                  </label>
                  <input
                    type="number"
                    min={2010}
                    max={2035}
                    required
                    value={entryYear}
                    onChange={(e) => setEntryYear(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1A2E] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>

              <label className="flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-400 pt-1">
                <input
                  type="checkbox"
                  checked={agreedTerms}
                  onChange={(e) => setAgreedTerms(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300"
                />
                <span>
                  Saya menyatakan data yang diisi benar dan menyetujui ketentuan penggunaan serta kebijakan perlindungan data pribadi STAI Siliwangi Bandung.
                </span>
              </label>

              <div className="flex gap-2.5 pt-2">
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-1 py-2.5 px-4 rounded-lg bg-[#0F2342] hover:bg-[#16315A] text-white text-sm font-semibold transition-colors disabled:opacity-60"
                >
                  {loading ? 'Mengirim...' : 'Kirim Pendaftaran'}
                </button>
                <button
                  type="button"
                  onClick={() => logOut()}
                  className="py-2.5 px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-sm hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Keluar
                </button>
              </div>
            </form>
          )}
        </div>

        <p className="text-xs text-slate-500 dark:text-slate-500 text-center lg:text-left">
          STAI Siliwangi Digital Campus · Bandung
        </p>
      </div>
    </div>
  );
};
