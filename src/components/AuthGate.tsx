import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  GraduationCap,
  KeyRound,
  Lock,
  LogOut,
  MailCheck,
  Moon,
  ShieldCheck,
  Sun,
  UserRound,
} from 'lucide-react';
import {
  formatAccountIdentity,
  logOut,
  sendCurrentEmailVerification,
  sendPasswordResetForEmail,
  signInWithUsernamePassword,
} from '../lib/firebase';
import {
  CAMPUS_ASSETS,
  SUPER_ADMIN_EMAIL,
  type StudentRegistration,
  type UserProfile,
} from '../types/campus';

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
  darkMode,
  onToggleTheme,
  onProfileReady,
  onOpenInstall,
}) => {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showReset, setShowReset] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const [heroError, setHeroError] = useState(false);
  const [emblemError, setEmblemError] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoMsg('');

    const cleanId = identifier.trim();
    if (cleanId.length < 3) {
      setError('Masukkan username atau email yang diberikan admin (minimal 3 karakter).');
      return;
    }
    if (password.length < 6) {
      setError('Password minimal 6 karakter.');
      return;
    }

    setLoading(true);
    try {
      await signInWithUsernamePassword(cleanId, password);
      onProfileReady();
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      if (
        code.includes('invalid-credential') ||
        code.includes('wrong-password') ||
        code.includes('user-not-found') ||
        code.includes('invalid-email')
      ) {
        setError('Username atau password salah. Pastikan akun Anda sudah dibuat oleh Super Admin.');
      } else if (code.includes('operation-not-allowed')) {
        setError(
          'Metode login Email/Password belum diaktifkan di Firebase Console. Aktifkan di Authentication → Sign-in method → Email/Password.'
        );
      } else if (code.includes('too-many-requests')) {
        setError('Terlalu banyak percobaan gagal. Tunggu beberapa saat lalu coba lagi.');
      } else if (code.includes('user-disabled')) {
        setError('Akun ini sedang dinonaktifkan oleh Super Admin.');
      } else if (code.includes('network-request-failed')) {
        setError('Koneksi internet terputus. Periksa jaringan Anda lalu coba lagi.');
      } else {
        setError('Gagal masuk. Periksa kembali username dan password Anda.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoMsg('');
    const email = resetEmail.trim().toLowerCase();
    if (!email.includes('@')) {
      setError(
        'Reset mandiri hanya untuk akun email terdaftar (mis. Super Admin). Untuk akun anggota username, minta Super Admin membuat ulang password Anda.'
      );
      return;
    }
    setLoading(true);
    try {
      await sendPasswordResetForEmail(email);
      setInfoMsg(
        `Link atur/reset password sudah dikirim ke ${email}. Periksa kotak masuk atau folder spam Anda.`
      );
      setShowReset(false);
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      if (code.includes('operation-not-allowed')) {
        setError(
          'Aktifkan metode Email/Password terlebih dahulu di Firebase Console (Authentication → Sign-in method).'
        );
      } else {
        setError('Gagal mengirim link reset password. Pastikan alamat email sudah terdaftar.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleResendVerification = async () => {
    setError('');
    setInfoMsg('');
    try {
      await sendCurrentEmailVerification();
      setInfoMsg('Email verifikasi telah dikirim. Setelah klik link di email, muat ulang halaman ini.');
    } catch {
      setError('Gagal mengirim email verifikasi. Coba beberapa saat lagi.');
    }
  };

  // Signed-in edge states (inactive account, unverified Super Admin email, or missing profile)
  if (firebaseUser) {
    const isUnverifiedSuperEmail =
      firebaseUser.email === SUPER_ADMIN_EMAIL && !firebaseUser.emailVerified;

    return (
      <div className="min-h-screen bg-slate-50 dark:bg-[#08101E] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center space-y-4 shadow-sm">
          <div className="w-14 h-14 mx-auto rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 flex items-center justify-center">
            {isUnverifiedSuperEmail ? (
              <MailCheck className="w-7 h-7" />
            ) : (
              <AlertCircle className="w-7 h-7" />
            )}
          </div>

          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            {isUnverifiedSuperEmail
              ? 'Verifikasi Email Super Admin'
              : profile?.status === 'inactive'
                ? 'Akun Sedang Dinonaktifkan'
                : 'Profil Belum Tersedia'}
          </h2>

          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {isUnverifiedSuperEmail ? (
              <>
                Akun <strong>{SUPER_ADMIN_EMAIL}</strong> memerlukan verifikasi email satu kali untuk membuka hak akses penuh Super Admin.
              </>
            ) : profile?.status === 'inactive' ? (
              <>
                Akun <strong>{formatAccountIdentity(firebaseUser.email, profile.username)}</strong> sedang dinonaktifkan. Hubungi Super Admin kampus.
              </>
            ) : (
              <>
                Data profil untuk <strong>{formatAccountIdentity(firebaseUser.email, profile?.username)}</strong> belum dibuat oleh Super Admin. Silakan hubungi admin kampus untuk aktivasi akun.
              </>
            )}
          </p>

          {error && (
            <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
              {error}
            </div>
          )}
          {infoMsg && (
            <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-700 dark:text-emerald-300 flex items-center justify-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{infoMsg}</span>
            </div>
          )}

          <div className="flex flex-col gap-2 pt-2">
            {isUnverifiedSuperEmail && (
              <button
                type="button"
                onClick={() => void handleResendVerification()}
                className="w-full py-2.5 px-4 rounded-lg bg-[#0F2342] hover:bg-[#16315A] text-white text-sm font-semibold"
              >
                Kirim Link Verifikasi Email
              </button>
            )}
            <button
              type="button"
              onClick={onProfileReady}
              className="w-full py-2.5 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Muat Ulang Status Akun
            </button>
            <button
              type="button"
              onClick={() => void logOut()}
              className="inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg text-sm font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
            >
              <LogOut className="w-4 h-4" />
              Keluar
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen grid lg:grid-cols-12 bg-white dark:bg-[#08101E]">
      {/* Left Institutional Visual Hero */}
      <div className="relative hidden lg:flex lg:col-span-6 flex-col justify-between p-12 bg-[#0F2342] text-white overflow-hidden">
        {!heroError ? (
          <img
            src={CAMPUS_ASSETS.heroLogin}
            alt="Kampus STAI Siliwangi Bandung"
            referrerPolicy="no-referrer"
            onError={() => setHeroError(true)}
            className="absolute inset-0 w-full h-full object-cover opacity-30"
          />
        ) : null}
        <div className="absolute inset-0 bg-gradient-to-t from-[#081224] via-[#0F2342]/80 to-[#0F2342]/60" />

        <div className="relative z-10 flex items-center gap-3.5">
          {!emblemError ? (
            <img
              src={CAMPUS_ASSETS.emblem}
              alt="Lambang STAI Siliwangi"
              referrerPolicy="no-referrer"
              onError={() => setEmblemError(true)}
              className="w-12 h-12 rounded-xl object-contain bg-white p-1 border border-white/20"
            />
          ) : (
            <div className="w-12 h-12 rounded-xl bg-white/10 text-[#D4B04C] flex items-center justify-center">
              <GraduationCap className="w-7 h-7" />
            </div>
          )}
          <div>
            <p className="text-base font-bold tracking-tight text-white">STAI SILIWANGI</p>
            <p className="text-xs text-[#D4B04C]">Digital Campus · Bandung</p>
          </div>
        </div>

        <div className="relative z-10 max-w-lg my-auto">
          <p className="text-xs font-semibold text-[#D4B04C] mb-3">
            Sistem Informasi Akademik Terpadu
          </p>
          <h1 className="text-4xl font-bold leading-tight mb-4 [text-wrap:balance]">
            One Campus, One Digital Academic System.
          </h1>
          <p className="text-sm text-slate-200/90 leading-relaxed mb-8">
            Akses terpusat dengan username dan password resmi yang dibuat langsung oleh Super Admin kampus—meliputi jadwal bertanggal, absensi digital, materi, tugas, nilai, uang kas, musik kampus, mini game, hingga informasi resmi STAI Siliwangi Bandung.
          </p>

          <div className="grid grid-cols-3 gap-6 pt-6 border-t border-white/15">
            <div>
              <p className="text-lg font-bold font-mono tabular-nums text-white">4 Peran</p>
              <p className="text-xs text-slate-300 mt-0.5">Hak akses berjenjang</p>
            </div>
            <div>
              <p className="text-lg font-bold font-mono tabular-nums text-white">Resmi</p>
              <p className="text-xs text-slate-300 mt-0.5">Akun dari Super Admin</p>
            </div>
            <div>
              <p className="text-lg font-bold font-mono tabular-nums text-white">100%</p>
              <p className="text-xs text-slate-300 mt-0.5">Audit &amp; keamanan data</p>
            </div>
          </div>
        </div>

        <div className="relative z-10 flex items-center justify-between text-xs text-slate-300">
          <span>© 2027 STAI Siliwangi Bandung</span>
          <span>Akses responsif HP, tablet &amp; desktop</span>
        </div>
      </div>

      {/* Right Username & Password Login Panel */}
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
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0F2342] hover:bg-[#16315A] text-white text-xs font-semibold transition-colors whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5 text-[#D4B04C]" />
                Download Aplikasi
              </button>
            )}
            <button
              type="button"
              onClick={onToggleTheme}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F1A2E] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              aria-label="Ubah mode tampilan"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <div className="max-w-md w-full mx-auto my-8">
          <div className="mb-7">
            <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tracking-tight">
              Masuk ke Portal Kampus
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-2">
              Masukkan <strong>username</strong> dan <strong>password</strong> yang telah dibuat oleh Super Admin kampus.
            </p>
          </div>

          {error && (
            <div className="mb-4 p-3 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {infoMsg && (
            <div className="mb-4 p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900 text-sm text-emerald-700 dark:text-emerald-300 flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{infoMsg}</span>
            </div>
          )}

          {!showReset ? (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label
                  htmlFor="login-identifier"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Username / Email Admin
                </label>
                <div className="relative">
                  <UserRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                  <input
                    id="login-identifier"
                    type="text"
                    required
                    autoComplete="username"
                    value={identifier}
                    onChange={(e) => {
                      setIdentifier(e.target.value);
                      if (error) setError('');
                    }}
                    placeholder="Contoh: ahmad_paib"
                    className="w-full pl-10 pr-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1A2E] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0F2342] dark:focus:ring-[#D4B04C]"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Password
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (error) setError('');
                    }}
                    placeholder="Masukkan password Anda"
                    className="w-full pl-10 pr-11 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1A2E] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0F2342] dark:focus:ring-[#D4B04C]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Sembunyikan password' : 'Lihat password'}
                    className="absolute right-2.5 top-2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 px-4 rounded-lg bg-[#0F2342] hover:bg-[#16315A] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
              >
                <Lock className="w-4 h-4 text-[#D4B04C]" />
                {loading ? 'Memeriksa akun...' : 'Masuk ke Portal'}
              </button>

              <div className="text-right">
                <button
                  type="button"
                  onClick={() => {
                    setShowReset(true);
                    setResetEmail(identifier.includes('@') ? identifier : '');
                    setError('');
                    setInfoMsg('');
                  }}
                  className="text-xs font-medium text-[#0F2342] dark:text-[#D4B04C] hover:underline"
                >
                  Atur / lupa password email Admin?
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleResetPassword} className="space-y-4">
              <div>
                <label
                  htmlFor="reset-email"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Email Terdaftar (Khusus Admin / Email Resmi)
                </label>
                <input
                  id="reset-email"
                  type="email"
                  required
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                  placeholder="Contoh: rifkistaisiliwangi@gmail.com"
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1A2E] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0F2342] dark:focus:ring-[#D4B04C]"
                />
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1.5">
                  Jika Anda menggunakan akun username anggota, hubungi Super Admin untuk bantuan reset password.
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowReset(false);
                    setError('');
                  }}
                  className="flex-1 py-2.5 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  Kembali
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-1 py-2.5 px-4 rounded-lg bg-[#0F2342] hover:bg-[#16315A] text-white text-sm font-semibold disabled:opacity-60"
                >
                  {loading ? 'Mengirim...' : 'Kirim Link'}
                </button>
              </div>
            </form>
          )}

          <div className="mt-6 pt-6 border-t border-slate-200 dark:border-slate-800 space-y-3 text-xs text-slate-600 dark:text-slate-400">
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-[#B8922E] shrink-0 mt-0.5" />
              <p>
                Login hanya melalui <strong>Username &amp; Password</strong> yang dibuat oleh Super Admin. Belum punya akun? Hubungi admin kelas/kampus untuk dibuatkan Nama, NIM, Username, dan Password.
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
        </div>

        <p className="text-xs text-slate-500 dark:text-slate-500 text-center lg:text-left">
          STAI Siliwangi Digital Campus · Bandung
        </p>
      </div>
    </div>
  );
};
