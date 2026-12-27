import React, { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowRight,
  Calendar,
  CalendarDays,
  CircleDashed,
  FileCheck2,
  Megaphone,
  MessageSquare,
  Music2,
  Users,
  Wallet,
} from 'lucide-react';
import {
  type ActivityLogItem,
  type AnnouncementItem,
  type AssignmentItem,
  type AttendanceRecord,
  type CashInvoice,
  type CashPayment,
  type Course,
  type NavTab,
  type ScheduleItem,
  type StudentRegistration,
  type SubmissionItem,
  type UserProfile,
  type UserRole,
} from '../../types/campus';
import { formatDateId, formatRupiah, formatTimestampId, statusLabelId } from '../../lib/format';

interface DashboardViewProps {
  profile: UserProfile;
  effectiveRole: UserRole;
  profiles: UserProfile[];
  courses: Course[];
  schedules: ScheduleItem[];
  attendance: AttendanceRecord[];
  assignments: AssignmentItem[];
  submissions: SubmissionItem[];
  invoices: CashInvoice[];
  payments: CashPayment[];
  registrations: StudentRegistration[];
  announcements: AnnouncementItem[];
  activityLogs: ActivityLogItem[];
  monthlyFee: number;
  onNavigate: (tab: NavTab) => void;
  onOpenAttendanceRecap?: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  profile,
  effectiveRole,
  profiles,
  courses,
  schedules,
  attendance,
  assignments,
  submissions,
  invoices,
  payments,
  registrations,
  announcements,
  activityLogs,
  monthlyFee,
  onNavigate,
  onOpenAttendanceRecap,
}) => {
  const isAdminView = effectiveRole === 'SUPER_ADMIN' || effectiveRole === 'ADMIN';
  const isDosenView = effectiveRole === 'DOSEN';

  const stats = useMemo(() => {
    const totalMahasiswa = profiles.filter((p) => p.role === 'MAHASISWA').length;
    const totalDosen = profiles.filter((p) => p.role === 'DOSEN').length;
    const totalAdmin = profiles.filter((p) => p.role === 'ADMIN' || p.role === 'SUPER_ADMIN').length;
    const pendingRegs = registrations.filter((r) => r.status === 'menunggu_persetujuan').length;
    const classesSet = new Set(courses.map((c) => c.className).filter(Boolean));
    const totalCashPaid = payments
      .filter((p) => p.status === 'lunas')
      .reduce((acc, p) => acc + p.totalAmount, 0);
    const totalArrears = invoices
      .filter((i) => i.status === 'belum_bayar' || i.status === 'terlambat' || i.status === 'ditolak')
      .reduce((acc, i) => acc + i.amount, 0);
    const pendingPayments = payments.filter((p) => p.status === 'menunggu_verifikasi').length;

    const myAttendance = attendance.filter((a) => a.studentUid === profile.uid);
    const myPresent = myAttendance.filter((a) => a.status === 'HADIR').length;
    const myAttendancePct = myAttendance.length
      ? Math.round((myPresent / myAttendance.length) * 100)
      : 0;

    const mySubmittedIds = new Set(
      submissions.filter((s) => s.studentUid === profile.uid).map((s) => s.assignmentId)
    );
    const myUnsubmittedCount = assignments.filter((a) => !mySubmittedIds.has(a.id)).length;
    const myGradedCount = submissions.filter(
      (s) => s.studentUid === profile.uid && s.status === 'sudah_dinilai'
    ).length;

    return {
      totalMahasiswa,
      totalDosen,
      totalAdmin,
      pendingRegs,
      totalClasses: classesSet.size,
      totalCashPaid,
      totalArrears,
      pendingPayments,
      myAttendancePct,
      myUnsubmittedCount,
      myGradedCount,
    };
  }, [profiles, courses, registrations, payments, invoices, attendance, assignments, submissions, profile.uid]);

  const cashChartData = useMemo(() => {
    const map = new Map<string, { bulan: string; Lunas: number; Tunggakan: number }>();
    for (const inv of invoices) {
      const curr = map.get(inv.periodKey) ?? {
        bulan: inv.periodLabel.split(' ')[0].slice(0, 3),
        Lunas: 0,
        Tunggakan: 0,
      };
      if (inv.status === 'lunas') {
        curr.Lunas += inv.amount;
      } else if (inv.status === 'belum_bayar' || inv.status === 'terlambat' || inv.status === 'ditolak') {
        curr.Tunggakan += inv.amount;
      }
      map.set(inv.periodKey, curr);
    }
    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(0, 6)
      .map(([, val]) => val);
  }, [invoices]);

  const attendanceChartData = useMemo(() => {
    const counts = { HADIR: 0, IZIN: 0, SAKIT: 0, ALPA: 0 };
    for (const r of attendance) {
      counts[r.status] = (counts[r.status] ?? 0) + 1;
    }
    return [
      { status: 'Hadir', Jumlah: counts.HADIR },
      { status: 'Izin', Jumlah: counts.IZIN },
      { status: 'Sakit', Jumlah: counts.SAKIT },
      { status: 'Alpa', Jumlah: counts.ALPA },
    ];
  }, [attendance]);

  const activeAnnouncements = announcements.filter((a) => a.status === 'aktif').slice(0, 4);
  const upcomingSchedules = schedules.filter((s) => s.kind === 'kuliah').slice(0, 4);

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div>
          <p className="text-xs font-medium text-[#9F7C1F] dark:text-[#D4B04C] mb-1">
            STAI Siliwangi Bandung · Tahun Akademik 2026/2027
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tracking-tight">
            Selamat Datang, {profile.fullName}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            {isAdminView
              ? 'Ringkasan operasional akademik, pendaftaran mahasiswa, kehadiran, dan uang kas kampus.'
              : isDosenView
              ? 'Kelola jadwal mengajar, absensi checklist, materi kuliah, tugas, dan penilaian mahasiswa.'
              : `${profile.nim ? `NIM ${profile.nim} · ` : ''}${profile.studyProgram ?? 'Program Studi'} · ${profile.className ?? 'Kelas'} · Semester ${profile.semester ?? 1}`}
          </p>
        </div>
      </div>

      {/* KPI Row */}
      {isAdminView ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <p className="text-xs text-slate-500 dark:text-slate-400">Pengguna Terdaftar</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1.5">
              {stats.totalMahasiswa + stats.totalDosen + stats.totalAdmin}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {stats.totalMahasiswa} Mhs · {stats.totalDosen} Dosen · {stats.totalAdmin} Admin
            </p>
          </div>
          <div className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <p className="text-xs text-slate-500 dark:text-slate-400">Pendaftar Baru</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1.5">
              {stats.pendingRegs}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Menunggu persetujuan admin
            </p>
          </div>
          <div className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <p className="text-xs text-slate-500 dark:text-slate-400">Kas Terverifikasi Lunas</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-1.5">
              {formatRupiah(stats.totalCashPaid)}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {stats.pendingPayments} transaksi menunggu cek
            </p>
          </div>
          <div className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <p className="text-xs text-slate-500 dark:text-slate-400">Total Tunggakan Kas</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-amber-700 dark:text-amber-400 mt-1.5">
              {formatRupiah(stats.totalArrears)}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Tarif aktif {formatRupiah(monthlyFee)} / bulan
            </p>
          </div>
        </div>
      ) : isDosenView ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <p className="text-xs text-slate-500 dark:text-slate-400">Mata Kuliah</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1.5">
              {courses.length}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{stats.totalClasses} kelas aktif</p>
          </div>
          <div className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <p className="text-xs text-slate-500 dark:text-slate-400">Sesi Absensi Dibuka</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1.5">
              {schedules.filter((s) => s.sessionOpen).length}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Siap diisi mahasiswa</p>
          </div>
          <div className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <p className="text-xs text-slate-500 dark:text-slate-400">Tugas Aktif</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1.5">
              {assignments.length}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Total instruksi perkuliahan</p>
          </div>
          <div className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <p className="text-xs text-slate-500 dark:text-slate-400">Perlu Diperiksa</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-amber-700 dark:text-amber-400 mt-1.5">
              {submissions.filter((s) => s.status === 'sudah_dikumpulkan' || s.status === 'terlambat').length}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Pengumpulan menunggu nilai</p>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <p className="text-xs text-slate-500 dark:text-slate-400">Mata Kuliah</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1.5">
              {courses.length}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Semester berjalan</p>
          </div>
          <button
            type="button"
            onClick={() => (onOpenAttendanceRecap ? onOpenAttendanceRecap() : onNavigate('absensi'))}
            className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 hover:border-[#0F2342] dark:hover:border-[#D4B04C] rounded-xl p-5 text-left transition-colors"
          >
            <p className="text-xs text-slate-500 dark:text-slate-400">Kehadiran (Klik Rekap)</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1.5">
              {stats.myAttendancePct}%
            </p>
            <p className="text-xs text-blue-700 dark:text-blue-400 font-medium mt-1">
              {attendance.filter((a) => a.studentUid === profile.uid).length} pertemuan · Lihat Rekap
            </p>
          </button>
          <div className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <p className="text-xs text-slate-500 dark:text-slate-400">Tugas Belum Dikumpulkan</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-amber-700 dark:text-amber-400 mt-1.5">
              {stats.myUnsubmittedCount}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {stats.myGradedCount} tugas sudah dinilai
            </p>
          </div>
          <div className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <p className="text-xs text-slate-500 dark:text-slate-400">Tunggakan Uang Kas</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1.5">
              {formatRupiah(
                invoices
                  .filter(
                    (i) =>
                      i.studentUid === profile.uid &&
                      (i.status === 'belum_bayar' || i.status === 'terlambat' || i.status === 'ditolak')
                  )
                  .reduce((acc, i) => acc + i.amount, 0)
              )}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {formatRupiah(monthlyFee)} per bulan
            </p>
          </div>
        </div>
      )}

      {/* Quick Access Strip for Connect, Status, Schedule, Kalender, Organisasi & Musik Kampus */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        <button
          onClick={() => onNavigate('connect')}
          className="flex items-center gap-3 p-4 rounded-xl bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 hover:border-[#0F2342] dark:hover:border-[#D4B04C] text-left transition-colors"
        >
          <div className="w-10 h-10 rounded-lg bg-[#0F2342] text-[#D4B04C] flex items-center justify-center shrink-0">
            <MessageSquare className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold text-slate-900 dark:text-white truncate">Campus Connect</p>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              Chat, grup & presentasi
            </p>
          </div>
        </button>

        <button
          onClick={() => onNavigate('status')}
          className="flex items-center gap-3 p-4 rounded-xl bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 hover:border-[#0F2342] dark:hover:border-[#D4B04C] text-left transition-colors"
        >
          <div className="w-10 h-10 rounded-lg bg-emerald-700 text-white flex items-center justify-center shrink-0">
            <CircleDashed className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold text-slate-900 dark:text-white truncate">Campus Status</p>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              Update harian 24 jam
            </p>
          </div>
        </button>

        <button
          onClick={() => onNavigate('jadwal')}
          className="flex items-center gap-3 p-4 rounded-xl bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 hover:border-[#0F2342] dark:hover:border-[#D4B04C] text-left transition-colors"
        >
          <div className="w-10 h-10 rounded-lg bg-[#B8922E] text-white flex items-center justify-center shrink-0">
            <CalendarDays className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold text-slate-900 dark:text-white truncate">Jadwal Sem. I B</p>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              Ruang A-4 · 10 MK · 20 SKS
            </p>
          </div>
        </button>

        <button
          onClick={() => onNavigate('kalender')}
          className="flex items-center gap-3 p-4 rounded-xl bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 hover:border-[#0F2342] dark:hover:border-[#D4B04C] text-left transition-colors"
        >
          <div className="w-10 h-10 rounded-lg bg-red-700 text-white flex items-center justify-center shrink-0">
            <Calendar className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold text-slate-900 dark:text-white truncate">Kalender RI</p>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              Libur nasional &amp; jadwal
            </p>
          </div>
        </button>

        <button
          onClick={() => onNavigate('organisasi')}
          className="flex items-center gap-3 p-4 rounded-xl bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 hover:border-[#0F2342] dark:hover:border-[#D4B04C] text-left transition-colors"
        >
          <div className="w-10 h-10 rounded-lg bg-indigo-700 text-white flex items-center justify-center shrink-0">
            <Users className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold text-slate-900 dark:text-white truncate">Organisasi PAI-B</p>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              Organigram & PJ Matkul (WA)
            </p>
          </div>
        </button>

        <button
          onClick={() => onNavigate('musik')}
          className="flex items-center gap-3 p-4 rounded-xl bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 hover:border-[#0F2342] dark:hover:border-[#D4B04C] text-left transition-colors"
        >
          <div className="w-10 h-10 rounded-lg bg-rose-700 text-white flex items-center justify-center shrink-0">
            <Music2 className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold text-slate-900 dark:text-white truncate">Musik Kampus</p>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              YouTube Music &amp; Playlist
            </p>
          </div>
        </button>
      </div>

      {/* Charts for Admin/Bendahara */}
      {isAdminView && (
        <div className="grid lg:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Pembayaran Kas Bulanan
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Perbandingan terverifikasi lunas dan tunggakan (Rp)
                </p>
              </div>
              <button
                onClick={() => onNavigate('uang_kas')}
                className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline flex items-center gap-1"
              >
                Kelola <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="h-[240px] w-full">
              {cashChartData.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={cashChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                    <XAxis dataKey="bulan" tick={{ fontSize: 12 }} stroke="#64748b" />
                    <YAxis tick={{ fontSize: 11 }} stroke="#64748b" />
                    <Tooltip formatter={(v) => formatRupiah(Number(v))} />
                    <Bar dataKey="Lunas" fill="#0F2342" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Tunggakan" fill="#B8922E" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex items-center justify-center text-sm text-slate-500 dark:text-slate-400">
                  Belum ada data tagihan kas bulanan.
                </div>
              )}
            </div>
          </div>

          <div className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Rekap Status Absensi
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Distribusi Hadir, Izin, Sakit, dan Alpa tercatat
                </p>
              </div>
              <button
                onClick={() => onNavigate('absensi')}
                className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline flex items-center gap-1"
              >
                Lihat Rekap <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="h-[240px] w-full">
              {attendance.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={attendanceChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                    <XAxis dataKey="status" tick={{ fontSize: 12 }} stroke="#64748b" />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} stroke="#64748b" />
                    <Tooltip />
                    <Bar dataKey="Jumlah" fill="#1D4ED8" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex items-center justify-center text-sm text-slate-500 dark:text-slate-400">
                  Belum ada catatan absensi tersimpan.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Lower Two-Column Grid */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <FileCheck2 className="w-4 h-4 text-[#B8922E]" />
              {isAdminView ? 'Pendaftaran Mahasiswa Terbaru' : 'Jadwal Kuliah Terdekat'}
            </h2>
            <button
              onClick={() => onNavigate(isAdminView ? 'manajemen_admin' : 'jadwal')}
              className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline"
            >
              Lihat Semua
            </button>
          </div>

          {isAdminView ? (
            registrations.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-xs text-slate-500 dark:text-slate-400">
                      <th className="py-2.5 pr-3 font-medium">Nama / NIM</th>
                      <th className="py-2.5 px-3 font-medium">Prodi</th>
                      <th className="py-2.5 pl-3 font-medium text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {registrations.slice(0, 5).map((r) => (
                      <tr key={r.uid} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="py-3 pr-3">
                          <p className="font-semibold text-slate-900 dark:text-white">{r.fullName}</p>
                          <p className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">{r.nim}</p>
                        </td>
                        <td className="py-3 px-3 text-slate-600 dark:text-slate-300 text-xs">
                          {r.studyProgram} · {r.className}
                        </td>
                        <td className="py-3 pl-3 text-right text-xs font-medium text-slate-700 dark:text-slate-200">
                          {statusLabelId(r.status)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-sm text-slate-500 dark:text-slate-400 py-8 text-center">
                Belum ada pengajuan pendaftaran mahasiswa baru.
              </p>
            )
          ) : upcomingSchedules.length > 0 ? (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {upcomingSchedules.map((sch) => (
                <div key={sch.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold text-sm text-slate-900 dark:text-white">
                      {sch.courseName}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {formatDateId(sch.date)} · {sch.startTime ?? '-'}–{sch.endTime ?? '-'} · {sch.room ?? 'Ruang belum diatur'}
                    </p>
                  </div>
                  <span className="text-xs font-medium text-blue-700 dark:text-blue-400 whitespace-nowrap">
                    {sch.sessionOpen ? 'Sesi Absensi Dibuka' : statusLabelId(sch.status)}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-8 text-center">
              Belum ada jadwal kuliah terdaftar.
            </p>
          )}
        </div>

        <div className="lg:col-span-5 bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-[#B8922E]" />
              Info Terbaru Kampus
            </h2>
            <button
              onClick={() => onNavigate('info')}
              className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline"
            >
              Semua Info
            </button>
          </div>
          {activeAnnouncements.length > 0 ? (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {activeAnnouncements.map((info) => (
                <button
                  key={info.id}
                  onClick={() => onNavigate('info')}
                  className="w-full text-left py-3 hover:opacity-85 transition-opacity"
                >
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {info.category} · {formatDateId(info.publishDate)}
                    {info.isPinned ? ' · Disematkan' : ''}
                  </p>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5 line-clamp-2">
                    {info.title}
                  </p>
                </button>
              ))}
            </div>
          ) : (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-8 text-center">
              Belum ada pengumuman resmi diterbitkan.
            </p>
          )}

          {isAdminView && activityLogs.length > 0 && (
            <div className="mt-5 pt-5 border-t border-slate-200 dark:border-slate-800">
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                Aktivitas Admin Terakhir
              </p>
              <div className="space-y-1.5 text-xs text-slate-600 dark:text-slate-400">
                {activityLogs.slice(0, 3).map((log) => (
                  <p key={log.id} className="truncate">
                    <span className="font-medium text-slate-800 dark:text-slate-200">{log.actorName}</span> · {log.details} ({formatTimestampId(log.createdAt)})
                  </p>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Quick Actions Footer Strip for Students */}
      {!isAdminView && !isDosenView && (
        <div className="flex flex-wrap gap-3">
          <button
            onClick={() => (onOpenAttendanceRecap ? onOpenAttendanceRecap() : onNavigate('absensi'))}
            className="px-4 py-2.5 rounded-lg bg-[#0F2342] hover:bg-[#16315A] text-white text-sm font-medium transition-colors"
          >
            Lihat Rekap Absensi Saya
          </button>
          <button
            onClick={() => onNavigate('uang_kas')}
            className="px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1A2E] text-slate-800 dark:text-slate-100 text-sm font-medium flex items-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            <Wallet className="w-4 h-4 text-[#B8922E]" />
            Bayar Uang Kas ({formatRupiah(monthlyFee)}/bln)
          </button>
          <button
            onClick={() => onNavigate('organisasi')}
            className="px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1A2E] text-slate-800 dark:text-slate-100 text-sm font-medium flex items-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            <Users className="w-4 h-4 text-emerald-600" />
            Organisasi & PJ Matkul
          </button>
        </div>
      )}
    </div>
  );
};
