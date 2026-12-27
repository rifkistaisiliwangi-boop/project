import React, { useMemo, useState } from 'react';
import { addDoc, collection, deleteDoc, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { CalendarDays, CheckCircle2, ChevronLeft, ChevronRight, Download, Eye, EyeOff, Lock, LockOpen, Plus, Trash2 } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import {
  CAMPUS_ASSETS,
  MONTH_NAMES_ID,
  type AttendanceRecord,
  type Course,
  type ScheduleItem,
  type UserProfile,
  type UserRole,
} from '../../types/campus';
import { formatDateId, getDayNameId, statusLabelId } from '../../lib/format';
import { OFFICIAL_SEM1B_SCHEDULES, seedOfficialSem1BOnce } from '../../lib/officialScheduleSeed';
import {
  computePunctualityStatus,
  extractPunctualityLabel,
  getAllMeetingsForDate,
  getBandungNow,
  getWeekParityForIso,
  mergeSchedulesWithOfficial,
} from '../../lib/bandungTime';
import {
  getIndonesiaHoliday,
  getIndonesiaHolidaysForMonth,
  isSundayIso,
} from '../../lib/indonesiaHolidays';
import { BandungClock } from '../BandungClock';
import { AttendanceThanksModal, type AttendanceThanksData } from '../AttendanceThanksModal';

interface ScheduleViewProps {
  profile: UserProfile;
  effectiveRole: UserRole;
  isActualSuperAdmin?: boolean;
  officialSem1BSeeded?: boolean;
  courses: Course[];
  schedules: ScheduleItem[];
  attendance?: AttendanceRecord[];
  onReload: () => void;
}

export const ScheduleView: React.FC<ScheduleViewProps> = ({
  profile,
  effectiveRole,
  isActualSuperAdmin = false,
  officialSem1BSeeded = false,
  courses,
  schedules,
  attendance = [],
  onReload,
}) => {
  const isStaff = effectiveRole === 'SUPER_ADMIN' || effectiveRole === 'ADMIN' || effectiveRole === 'DOSEN';
  const [viewMode, setViewMode] = useState<'list' | 'month' | 'week'>('list');
  const [kindFilter, setKindFilter] = useState<string>('semua');
  const [parityFilter, setParityFilter] = useState<'semua' | 'ganjil' | 'genap'>('semua');
  const [showOfficialRef, setShowOfficialRef] = useState(true);
  const [showSchedulePhoto, setShowSchedulePhoto] = useState(false);
  const [importingOfficial, setImportingOfficial] = useState(false);
  const [importMsg, setImportMsg] = useState('');
  const [showForm, setShowForm] = useState(false);

  // Calendar cursor anchored to Bandung time
  const bandungNow = useMemo(() => getBandungNow(), []);
  const initialParts = bandungNow.dateIso.split('-').map(Number);
  const [calYear, setCalYear] = useState(initialParts[0] || 2027);
  const [calMonth, setCalMonth] = useState((initialParts[1] || 1) - 1);
  const [selectedCalDate, setSelectedCalDate] = useState(bandungNow.dateIso);

  const [submittingId, setSubmittingId] = useState<string>('');
  const [thanksData, setThanksData] = useState<AttendanceThanksData | null>(null);

  const handleQuickSelfCheckIn = async (sch: ScheduleItem) => {
    setSubmittingId(sch.id);
    setImportMsg('');
    try {
      const submitNow = getBandungNow();
      const punctuality = computePunctualityStatus(sch.startTime, submitNow);
      const docId = `${sch.id}_${profile.uid}`.replace(/[^a-zA-Z0-9_-]/g, '');
      await setDoc(doc(db, 'attendance', docId), {
        scheduleId: sch.id,
        courseId: sch.courseId ?? '',
        courseName: sch.courseName,
        studentUid: profile.uid,
        studentName: profile.fullName,
        nim: profile.nim || '-',
        className: profile.className || sch.className || '-',
        lecturerUid: sch.lecturerUid || '',
        lecturerName: sch.lecturerName || '',
        date: sch.date || submitNow.dateIso,
        status: 'HADIR',
        method: 'checklist',
        notes: punctuality.noteText,
        isLocked: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setImportMsg(
        `Absen ${sch.courseName} tercatat HADIR — ${punctuality.label} (${submitNow.timeStr} WIB).`
      );
      setThanksData({
        studentName: profile.fullName,
        courseName: sch.courseName,
        timeStr: submitNow.timeStr,
        label: punctuality.label,
        isLate: punctuality.isLate,
        methodLabel: 'Checklist Mandiri',
      });
      onReload();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'attendance');
    } finally {
      setSubmittingId('');
    }
  };

  const mergedSchedules = useMemo(
    () => mergeSchedulesWithOfficial(schedules),
    [schedules]
  );

  // New Schedule Form
  const [courseId, setCourseId] = useState('');
  const [courseName, setCourseName] = useState('');
  const [className, setClassName] = useState('');
  const [date, setDate] = useState('2027-01-04');
  const [startTime, setStartTime] = useState('08:00');
  const [endTime, setEndTime] = useState('10:00');
  const [room, setRoom] = useState('');
  const [meetingNumber, setMeetingNumber] = useState(1);
  const [kind, setKind] = useState<ScheduleItem['kind']>('kuliah');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const filtered = useMemo(() => {
    return mergedSchedules
      .filter((s) => (kindFilter === 'semua' ? true : s.kind === kindFilter))
      .filter((s) => {
        if (parityFilter === 'semua') return true;
        const d = (s.day ?? '').toLowerCase();
        return parityFilter === 'ganjil' ? d.includes('ganjil') : d.includes('genap');
      })
      .sort((a, b) => a.date.localeCompare(b.date) || (a.startTime ?? '').localeCompare(b.startTime ?? ''));
  }, [mergedSchedules, kindFilter, parityFilter]);

  const officialRowsFiltered = useMemo(() => {
    return OFFICIAL_SEM1B_SCHEDULES.filter((row) => {
      if (parityFilter === 'semua') return true;
      return row.dayParity.toLowerCase().includes(parityFilter);
    });
  }, [parityFilter]);

  const handleImportOfficialSem1B = async () => {
    setImportingOfficial(true);
    setImportMsg('');
    try {
      const ran = await seedOfficialSem1BOnce(profile.uid, profile.fullName, profile.email);
      setImportMsg(
        ran
          ? 'Jadwal Resmi Semester I Kelas B (10 mata kuliah, 20 SKS, Ruang A-4) berhasil dimuat ke database.'
          : 'Jadwal Resmi Semester I Kelas B sudah pernah dimuat sebelumnya.'
      );
      onReload();
    } catch (err) {
      setImportMsg(err instanceof Error ? err.message : 'Gagal memuat jadwal resmi.');
    } finally {
      setImportingOfficial(false);
    }
  };

  const monthCells = useMemo(() => {
    const firstDay = new Date(calYear, calMonth, 1);
    const startWeekday = firstDay.getDay();
    const totalDays = new Date(calYear, calMonth + 1, 0).getDate();
    const cells: { day: number | null; iso: string | null }[] = [];
    for (let i = 0; i < startWeekday; i++) cells.push({ day: null, iso: null });
    for (let d = 1; d <= totalDays; d++) {
      const iso = `${calYear}-${String(calMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({ day: d, iso });
    }
    return cells;
  }, [calYear, calMonth]);

  const monthHolidays = useMemo(
    () => getIndonesiaHolidaysForMonth(calYear, calMonth),
    [calYear, calMonth]
  );

  const handleSelectCourse = (id: string) => {
    setCourseId(id);
    const c = courses.find((item) => item.id === id);
    if (c) {
      setCourseName(c.name);
      setClassName(c.className);
    }
  };

  const handleCreateSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!courseName.trim() || !date) return;
    setSaving(true);
    try {
      const selectedCourse = courses.find((c) => c.id === courseId);
      await addDoc(collection(db, 'schedules'), {
        ...(selectedCourse ? { courseId: selectedCourse.id, courseCode: selectedCourse.code } : {}),
        courseName: courseName.trim(),
        lecturerUid: selectedCourse?.lecturerUid || profile.uid,
        lecturerName: selectedCourse?.lecturerName || profile.fullName,
        className: className.trim() || selectedCourse?.className || '',
        semester: selectedCourse?.semester || 1,
        academicYear: '2026/2027 Ganjil',
        day: getDayNameId(date),
        date,
        startTime,
        endTime,
        room: room.trim(),
        meetingNumber: Number(meetingNumber),
        kind,
        status: 'terjadwal',
        sessionOpen: false,
        notes: notes.trim(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setCourseName('');
      setRoom('');
      setNotes('');
      setShowForm(false);
      onReload();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'schedules');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleSession = async (sch: ScheduleItem) => {
    try {
      await updateDoc(doc(db, 'schedules', sch.id), {
        sessionOpen: !sch.sessionOpen,
        status: !sch.sessionOpen ? 'berlangsung' : 'selesai',
        updatedAt: serverTimestamp(),
      });
      onReload();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `schedules/${sch.id}`);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'schedules', id));
      onReload();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `schedules/${id}`);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            Jadwal Kuliah & Kalender Akademik
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Jadwal bertanggal, informasi ruang kuliah, agenda UTS/UAS, libur akademik, serta kontrol sesi absensi.
          </p>
        </div>
        {isStaff && (
          <button
            onClick={() => setShowForm((v) => !v)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#0F2342] hover:bg-[#16315A] text-white text-sm font-medium whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            {showForm ? 'Tutup Formulir' : 'Tambah Jadwal / Agenda'}
          </button>
        )}
      </div>

      {/* Live Bandung Clock (WIB) */}
      <BandungClock schedules={mergedSchedules} />

      {/* Jadwal Resmi Semester I Kelas B Banner */}
      <div className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-[#9F7C1F] dark:text-[#D4B04C]">
              Dokumen Resmi Akademik · STAI Siliwangi Bandung
            </p>
            <h2 className="text-base font-bold text-slate-900 dark:text-white mt-0.5">
              Jadwal Kuliah Semester I Kelas B
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Ruang A-4 · Total 20 SKS · 10 Mata Kuliah (Minggu Ganjil & Genap)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setShowSchedulePhoto((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {showSchedulePhoto ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              {showSchedulePhoto ? 'Sembunyikan Foto' : 'Lihat Foto Jadwal'}
            </button>
            <button
              onClick={() => setShowOfficialRef((v) => !v)}
              className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {showOfficialRef ? 'Ringkas Tabel' : 'Tampilkan Tabel'}
            </button>
            {isActualSuperAdmin && !officialSem1BSeeded && (
              <button
                onClick={() => void handleImportOfficialSem1B()}
                disabled={importingOfficial}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0F2342] hover:bg-[#16315A] text-white text-xs font-semibold disabled:opacity-60"
              >
                <Download className="w-3.5 h-3.5" />
                {importingOfficial ? 'Memuat...' : 'Muat Jadwal Resmi Sem. I Kelas B'}
              </button>
            )}
          </div>
        </div>

        {importMsg && (
          <div className="p-3 rounded-lg bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900 text-xs text-blue-800 dark:text-blue-200">
            {importMsg}
          </div>
        )}

        {showSchedulePhoto && (
          <div className="rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 bg-white p-2">
            <img
              src={CAMPUS_ASSETS.schedulePhoto}
              alt="Foto Jadwal Resmi Semester I Kelas B STAI Siliwangi Bandung"
              className="w-full h-auto max-h-[420px] object-contain mx-auto"
            />
          </div>
        )}

        {showOfficialRef && (
          <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-900/50 border-b border-slate-200 dark:border-slate-800 text-left text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 px-3 font-medium">Hari</th>
                  <th className="py-2.5 px-3 font-medium">Waktu</th>
                  <th className="py-2.5 px-3 font-medium">Mata Kuliah</th>
                  <th className="py-2.5 px-3 font-medium text-center">SKS</th>
                  <th className="py-2.5 px-3 font-medium">Dosen Pengampu</th>
                  <th className="py-2.5 px-3 font-medium text-center">Ruang</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {officialRowsFiltered.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                    <td className="py-2.5 px-3 font-semibold text-slate-800 dark:text-slate-100 whitespace-nowrap">
                      {row.dayParity}
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {row.startTime} - {row.endTime}
                    </td>
                    <td className="py-2.5 px-3 font-medium text-slate-900 dark:text-white">
                      {row.courseName}
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-center text-slate-700 dark:text-slate-300">
                      {row.sks}
                    </td>
                    <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300">
                      {row.lecturerName}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-center font-semibold text-[#0F2342] dark:text-[#D4B04C]">
                      {row.room}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-slate-50 dark:bg-slate-900/50 border-t border-slate-200 dark:border-slate-800 font-bold text-slate-900 dark:text-white">
                  <td colSpan={3} className="py-2 px-3 text-right">
                    Total SKS {parityFilter === 'semua' ? 'Semester I Kelas B' : `(${parityFilter})`}
                  </td>
                  <td className="py-2 px-3 font-mono tabular-nums text-center">
                    {officialRowsFiltered.reduce((acc, r) => acc + r.sks, 0)}
                  </td>
                  <td colSpan={2} className="py-2 px-3 text-xs font-medium text-slate-500">
                    Ruang A-4
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>

      {showForm && isStaff && (
        <form
          onSubmit={handleCreateSchedule}
          className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-5 grid sm:grid-cols-2 lg:grid-cols-4 gap-3"
        >
          <select
            value={kind}
            onChange={(e) => setKind(e.target.value as ScheduleItem['kind'])}
            className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1A2E] text-slate-900 dark:text-white"
          >
            <option value="kuliah">Perkuliahan</option>
            <option value="uts">Jadwal UTS</option>
            <option value="uas">Jadwal UAS</option>
            <option value="libur">Libur Akademik</option>
            <option value="kegiatan">Kegiatan Kampus</option>
          </select>

          <select
            value={courseId}
            onChange={(e) => handleSelectCourse(e.target.value)}
            className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1A2E] text-slate-900 dark:text-white"
          >
            <option value="">-- Pilih Mata Kuliah (Opsional) --</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>{c.code} · {c.name}</option>
            ))}
          </select>

          <input
            required
            value={courseName}
            onChange={(e) => setCourseName(e.target.value)}
            placeholder="Judul Mata Kuliah / Agenda"
            className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-slate-900 dark:text-white sm:col-span-2"
          />

          <input
            type="date"
            required
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-slate-900 dark:text-white"
          />
          <input
            type="time"
            value={startTime}
            onChange={(e) => setStartTime(e.target.value)}
            className="px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-slate-900 dark:text-white"
          />
          <input
            type="time"
            value={endTime}
            onChange={(e) => setEndTime(e.target.value)}
            className="px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-slate-900 dark:text-white"
          />
          <input
            value={room}
            onChange={(e) => setRoom(e.target.value)}
            placeholder="Ruangan (cth: A-204)"
            className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-slate-900 dark:text-white"
          />
          <input
            value={className}
            onChange={(e) => setClassName(e.target.value)}
            placeholder="Kelas (cth: PAI-3A)"
            className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-slate-900 dark:text-white"
          />
          <input
            type="number"
            min={1}
            max={32}
            value={meetingNumber}
            onChange={(e) => setMeetingNumber(Number(e.target.value))}
            placeholder="Pertemuan ke-"
            className="px-3 py-2 text-sm tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-slate-900 dark:text-white"
          />
          <input
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Catatan / perubahan jadwal"
            className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-slate-900 dark:text-white sm:col-span-2"
          />
          <div className="sm:col-span-2 lg:col-span-4 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm text-slate-700 dark:text-slate-300"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-lg bg-[#0F2342] text-white text-sm font-medium"
            >
              {saving ? 'Menyimpan...' : 'Simpan Jadwal'}
            </button>
          </div>
        </form>
      )}

      {/* Toolbar: View Mode + Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1 p-1 bg-slate-200/70 dark:bg-slate-800/70 rounded-lg">
          {(
            [
              { id: 'list', label: 'Daftar Jadwal' },
              { id: 'week', label: 'Mingguan' },
              { id: 'month', label: 'Kalender Bulanan' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              onClick={() => setViewMode(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                viewMode === tab.id
                  ? 'bg-white dark:bg-[#0F1A2E] text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex gap-1 p-1 bg-slate-200/70 dark:bg-slate-800/70 rounded-lg">
            {(
              [
                { id: 'semua', label: 'Semua' },
                { id: 'ganjil', label: 'Ganjil' },
                { id: 'genap', label: 'Genap' },
              ] as const
            ).map((p) => (
              <button
                key={p.id}
                onClick={() => setParityFilter(p.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap ${
                  parityFilter === p.id
                    ? 'bg-white dark:bg-[#0F1A2E] text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <select
            value={kindFilter}
            onChange={(e) => setKindFilter(e.target.value)}
            className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1A2E] text-slate-900 dark:text-white"
          >
            <option value="semua">Semua Agenda</option>
            <option value="kuliah">Perkuliahan</option>
            <option value="uts">UTS</option>
            <option value="uas">UAS</option>
            <option value="libur">Libur Akademik</option>
            <option value="kegiatan">Kegiatan</option>
          </select>
        </div>
      </div>

      {/* LIST VIEW */}
      {viewMode === 'list' && (
        <div className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 text-left text-xs text-slate-500">
                  <th className="py-3 px-4 font-medium">Tanggal</th>
                  <th className="py-3 px-4 font-medium">Mata Kuliah / Agenda</th>
                  <th className="py-3 px-4 font-medium">Jam & Ruang</th>
                  <th className="py-3 px-4 font-medium">Dosen</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  {isStaff && <th className="py-3 px-4 font-medium text-right">Kontrol</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                    <td className="py-3 px-4 whitespace-nowrap">
                      <p className="font-mono text-xs font-semibold text-slate-900 dark:text-white tabular-nums">
                        {formatDateId(s.date)}
                      </p>
                      <p className="text-[11px] text-slate-500">{s.day || getDayNameId(s.date)}</p>
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-semibold text-slate-900 dark:text-white">{s.courseName}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {s.kind.toUpperCase()}
                        {s.className ? ` · Kelas ${s.className}` : ''}
                        {s.meetingNumber ? ` · Pertemuan ${s.meetingNumber}` : ''}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      <p className="font-mono tabular-nums">{s.startTime || '-'} – {s.endTime || '-'}</p>
                      <p className="text-slate-500">{s.room || '-'}</p>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-700 dark:text-slate-300">
                      {s.lecturerName || '-'}
                    </td>
                    <td className="py-3 px-4 text-xs font-medium whitespace-nowrap">
                      {(() => {
                        const myRec = attendance.find(
                          (a) =>
                            a.studentUid === profile.uid &&
                            (a.scheduleId === s.id ||
                              (a.courseName.toLowerCase() === s.courseName.toLowerCase() &&
                                a.date === s.date))
                        );
                        const pBadge = myRec ? extractPunctualityLabel(myRec.notes) : null;
                        if (myRec) {
                          return (
                            <div className="flex flex-col gap-0.5">
                              <span className="inline-flex items-center gap-1 font-bold text-emerald-700 dark:text-emerald-400">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                {myRec.status}
                              </span>
                              {pBadge && (
                                <span
                                  className={`inline-block w-fit px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                    pBadge.isLate
                                      ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                                      : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                  }`}
                                >
                                  {pBadge.label}
                                </span>
                              )}
                            </div>
                          );
                        }
                        if (!isStaff && s.kind === 'kuliah') {
                          return (
                            <button
                              onClick={() => void handleQuickSelfCheckIn(s)}
                              disabled={submittingId === s.id}
                              className="px-2.5 py-1 rounded-md bg-[#0F2342] hover:bg-[#16315A] text-white text-[11px] font-semibold disabled:opacity-60"
                            >
                              {submittingId === s.id ? 'Menyimpan...' : 'Submit Absen'}
                            </button>
                          );
                        }
                        return (
                          <span className={s.sessionOpen ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-600 dark:text-slate-300'}>
                            {s.sessionOpen ? 'Absensi Dibuka' : statusLabelId(s.status)}
                          </span>
                        );
                      })()}
                    </td>
                    {isStaff && (
                      <td className="py-3 px-4 text-right whitespace-nowrap space-x-2">
                        {s.kind === 'kuliah' && (
                          <button
                            onClick={() => handleToggleSession(s)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            {s.sessionOpen ? <Lock className="w-3.5 h-3.5" /> : <LockOpen className="w-3.5 h-3.5" />}
                            {s.sessionOpen ? 'Tutup Sesi' : 'Buka Sesi'}
                          </button>
                        )}
                        {(effectiveRole === 'SUPER_ADMIN' || effectiveRole === 'ADMIN') && (
                          <button
                            onClick={() => handleDelete(s.id)}
                            className="text-red-600 hover:text-red-800 p-1 align-middle"
                            aria-label="Hapus jadwal"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {filtered.length === 0 && (
            <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
              <CalendarDays className="w-6 h-6 mx-auto mb-2 opacity-60" />
              Belum ada jadwal pada filter ini.
            </div>
          )}
        </div>
      )}

      {/* WEEKLY GROUPED VIEW */}
      {viewMode === 'week' && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'].map((day) => {
            const items = filtered.filter((s) => (s.day || getDayNameId(s.date)) === day);
            return (
              <div
                key={day}
                className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-5"
              >
                <h3 className="text-sm font-bold text-slate-900 dark:text-white pb-2 mb-3 border-b border-slate-100 dark:border-slate-800">
                  {day}
                </h3>
                {items.length === 0 ? (
                  <p className="text-xs text-slate-400">Tidak ada jadwal.</p>
                ) : (
                  <div className="space-y-3">
                    {items.map((item) => (
                      <div key={item.id} className="text-xs space-y-0.5">
                        <p className="font-semibold text-slate-900 dark:text-white">{item.courseName}</p>
                        <p className="font-mono text-slate-500 tabular-nums">
                          {formatDateId(item.date)} · {item.startTime}–{item.endTime}
                        </p>
                        <p className="text-slate-500">{item.room || '-'}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* MONTHLY CALENDAR VIEW */}
      {viewMode === 'month' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  {MONTH_NAMES_ID[calMonth]} {calYear}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Klik tanggal Jum&apos;at/Sabtu untuk melihat daftar mata kuliah &amp; dosen (WIB).
                </p>
              </div>
              <div className="flex gap-1.5">
                <button
                  onClick={() => {
                    const p = bandungNow.dateIso.split('-').map(Number);
                    setCalYear(p[0]);
                    setCalMonth(p[1] - 1);
                    setSelectedCalDate(bandungNow.dateIso);
                  }}
                  className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Hari Ini (WIB)
                </button>
                <button
                  onClick={() => {
                    if (calMonth === 0) {
                      setCalMonth(11);
                      setCalYear((y) => y - 1);
                    } else setCalMonth((m) => m - 1);
                  }}
                  className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                  aria-label="Bulan sebelumnya"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  onClick={() => {
                    if (calMonth === 11) {
                      setCalMonth(0);
                      setCalYear((y) => y + 1);
                    } else setCalMonth((m) => m + 1);
                  }}
                  className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                  aria-label="Bulan berikutnya"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-slate-600 dark:text-slate-400 mb-3 pb-3 border-b border-slate-100 dark:border-slate-800">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-red-600 inline-block" />
                Libur Nasional / Minggu
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-amber-500 inline-block" />
                Cuti Bersama
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#0F2342] inline-block" />
                Jadwal Kuliah
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm border border-emerald-500 bg-emerald-100 dark:bg-emerald-900/40 inline-block" />
                Hari Ini (WIB)
              </span>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center text-xs font-medium mb-2">
              {['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'].map((d, i) => (
                <div key={d} className={`py-1 ${i === 0 ? 'text-red-600 dark:text-red-400 font-semibold' : 'text-slate-500'}`}>{d}</div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1">
              {monthCells.map((cell, idx) => {
                const dayEvents = cell.iso
                  ? getAllMeetingsForDate(cell.iso, filtered)
                  : [];
                const holiday = getIndonesiaHoliday(cell.iso);
                const isSunday = isSundayIso(cell.iso);
                const isNationalHoliday = holiday?.type === 'nasional';
                const isCutiBersama = holiday?.type === 'cuti_bersama';
                const isToday = cell.iso === bandungNow.dateIso;
                const isSelected = cell.iso === selectedCalDate;
                return (
                  <button
                    type="button"
                    key={idx}
                    disabled={!cell.iso}
                    onClick={() => cell.iso && setSelectedCalDate(cell.iso)}
                    className={`min-h-[84px] p-1.5 rounded-lg border text-left transition-colors ${
                      !cell.day
                        ? 'border-transparent cursor-default'
                        : isSelected
                        ? 'border-[#0F2342] dark:border-[#D4B04C] bg-blue-50/70 dark:bg-slate-800/80'
                        : isNationalHoliday
                        ? 'border-red-200 dark:border-red-900/70 bg-red-50/70 dark:bg-red-950/25 hover:bg-red-100/70 dark:hover:bg-red-950/40'
                        : isCutiBersama
                        ? 'border-amber-200 dark:border-amber-900/70 bg-amber-50/70 dark:bg-amber-950/25 hover:bg-amber-100/70 dark:hover:bg-amber-950/40'
                        : isToday
                        ? 'border-emerald-500 bg-emerald-50/40 dark:bg-emerald-950/20'
                        : 'border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/20 hover:bg-slate-100/70 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    {cell.day && (
                      <>
                        <div className="flex items-center justify-between mb-1">
                          <span
                            className={`text-xs font-mono tabular-nums font-semibold ${
                              isNationalHoliday || isSunday
                                ? 'text-red-600 dark:text-red-400'
                                : isCutiBersama
                                ? 'text-amber-700 dark:text-amber-300'
                                : isToday
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            {cell.day}
                          </span>
                          {dayEvents.length > 0 && cell.iso && (
                            <span className="text-[9px] font-semibold uppercase text-[#9F7C1F] dark:text-[#D4B04C]">
                              {getWeekParityForIso(cell.iso) === 'ganjil' ? 'Gj' : 'Gn'}
                            </span>
                          )}
                        </div>
                        <div className="space-y-1">
                          {holiday && (
                            <div
                              className={`text-[9px] leading-tight font-semibold px-1.5 py-0.5 rounded truncate ${
                                isNationalHoliday
                                  ? 'bg-red-600 text-white'
                                  : 'bg-amber-500 text-white'
                              }`}
                              title={holiday.name}
                            >
                              {holiday.shortName}
                            </div>
                          )}
                          {dayEvents.slice(0, holiday ? 2 : 3).map((ev) => (
                            <div
                              key={ev.id}
                              className="text-[10px] leading-tight px-1.5 py-1 rounded bg-[#0F2342] text-white"
                              title={`${ev.courseName} (${ev.startTime || ''} WIB) — ${ev.lecturerName || ''}`}
                            >
                              <p className="font-medium truncate">{ev.courseName}</p>
                              {ev.startTime && (
                                <p className="text-[9px] text-[#D4B04C] font-mono tabular-nums truncate">
                                  {ev.startTime} WIB
                                </p>
                              )}
                            </div>
                          ))}
                        </div>
                      </>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Daftar Libur Nasional & Cuti Bersama bulan ini */}
            <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800">
              <p className="text-xs font-bold text-slate-800 dark:text-slate-200 mb-2">
                Hari Libur Nasional &amp; Cuti Bersama — {MONTH_NAMES_ID[calMonth]} {calYear}
              </p>
              {monthHolidays.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Tidak ada hari libur nasional atau cuti bersama pada bulan ini.
                </p>
              ) : (
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {monthHolidays.map((h) => (
                    <button
                      type="button"
                      key={h.date}
                      onClick={() => setSelectedCalDate(h.date)}
                      className={`text-left px-3 py-2 rounded-lg border text-xs transition-colors ${
                        h.type === 'nasional'
                          ? 'bg-red-50/70 dark:bg-red-950/25 border-red-200 dark:border-red-900/60 hover:bg-red-100/70'
                          : 'bg-amber-50/70 dark:bg-amber-950/25 border-amber-200 dark:border-amber-900/60 hover:bg-amber-100/70'
                      }`}
                    >
                      <p
                        className={`font-mono font-semibold tabular-nums ${
                          h.type === 'nasional'
                            ? 'text-red-700 dark:text-red-400'
                            : 'text-amber-800 dark:text-amber-300'
                        }`}
                      >
                        {formatDateId(h.date)} · {h.type === 'nasional' ? 'Libur Nasional' : 'Cuti Bersama'}
                      </p>
                      <p className="text-slate-800 dark:text-slate-200 font-medium mt-0.5">{h.name}</p>
                    </button>
                  ))}
                </div>
              )}
              {calYear !== 2026 && calYear !== 2027 && (
                <p className="text-[11px] text-slate-400 mt-2">
                  Catatan: Data SKB 3 Menteri lengkap tersedia untuk tahun 2026–2027. Tahun lainnya menampilkan libur nasional tanggal tetap.
                </p>
              )}
            </div>
          </div>

          {/* Detail panel for selected calendar date */}
          <div className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between pb-2.5 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Rincian Mata Kuliah & Dosen — {formatDateId(selectedCalDate)}
              </h3>
              <span className="text-xs text-slate-500 capitalize">
                Minggu {getWeekParityForIso(selectedCalDate)} · WIB
              </span>
            </div>
            {(() => {
              const selectedHoliday = getIndonesiaHoliday(selectedCalDate);
              if (!selectedHoliday) return null;
              return (
                <div
                  className={`p-3 rounded-lg border text-xs font-medium ${
                    selectedHoliday.type === 'nasional'
                      ? 'bg-red-50 dark:bg-red-950/35 border-red-200 dark:border-red-900 text-red-800 dark:text-red-300'
                      : 'bg-amber-50 dark:bg-amber-950/35 border-amber-200 dark:border-amber-900 text-amber-800 dark:text-amber-300'
                  }`}
                >
                  <strong>
                    {selectedHoliday.type === 'nasional' ? 'Hari Libur Nasional Indonesia:' : 'Cuti Bersama Nasional:'}
                  </strong>{' '}
                  {selectedHoliday.name}
                </div>
              );
            })()}
            {(() => {
              const items = getAllMeetingsForDate(selectedCalDate, filtered);
              if (items.length === 0) {
                return (
                  <p className="text-sm text-slate-500 py-3 text-center">
                    Tidak ada perkuliahan pada tanggal ini.
                  </p>
                );
              }
              return (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {items.map((item) => {
                    const myRec = attendance.find(
                      (a) =>
                        a.studentUid === profile.uid &&
                        (a.scheduleId === item.id ||
                          (a.courseName.toLowerCase() === item.courseName.toLowerCase() &&
                            a.date === item.date))
                    );
                    const pBadge = myRec ? extractPunctualityLabel(myRec.notes) : null;
                    return (
                      <div key={item.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <p className="font-bold text-sm text-slate-900 dark:text-white">
                            {item.courseName}
                          </p>
                          <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                            Dosen: <strong className="text-slate-900 dark:text-white">{item.lecturerName || '-'}</strong>
                          </p>
                          <p className="text-xs font-mono tabular-nums text-[#0F2342] dark:text-[#D4B04C] mt-0.5">
                            {item.startTime || '-'}–{item.endTime || '-'} WIB · Ruang {item.room || 'A-4'}
                          </p>
                        </div>
                        <div className="shrink-0">
                          {myRec ? (
                            <div className="flex flex-col sm:items-end gap-0.5">
                              <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                {myRec.status}
                              </span>
                              {pBadge && (
                                <span
                                  className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                                    pBadge.isLate
                                      ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                                      : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                  }`}
                                >
                                  {pBadge.label}
                                </span>
                              )}
                            </div>
                          ) : !isStaff && item.kind === 'kuliah' ? (
                            <button
                              onClick={() => void handleQuickSelfCheckIn(item)}
                              disabled={submittingId === item.id}
                              className="px-3 py-1.5 rounded-lg bg-[#0F2342] hover:bg-[#16315A] text-white text-xs font-semibold disabled:opacity-60"
                            >
                              {submittingId === item.id ? 'Menyimpan...' : 'Submit Absen'}
                            </button>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })()}
          </div>
        </div>
      )}
      <AttendanceThanksModal data={thanksData} onClose={() => setThanksData(null)} />
    </div>
  );
};
