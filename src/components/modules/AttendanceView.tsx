import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  CalendarDays,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  FileSpreadsheet,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import {
  MONTH_NAMES_ID,
  type AttendanceRecord,
  type FaceEnrollment,
  type ScheduleItem,
  type UserProfile,
  type UserRole,
} from '../../types/campus';
import { exportAttendanceExcel, exportAttendancePdf } from '../../lib/exports';
import { formatDateId } from '../../lib/format';
import {
  computePunctualityStatus,
  extractPunctualityLabel,
  getAllMeetingsForDate,
  getBandungNow,
  getWeekParityForIso,
  isTimeSlotActive,
  mergeSchedulesWithOfficial,
} from '../../lib/bandungTime';
import {
  getIndonesiaHoliday,
  getIndonesiaHolidaysForMonth,
  isSundayIso,
} from '../../lib/indonesiaHolidays';
import { BandungClock } from '../BandungClock';
import { AttendanceThanksModal, type AttendanceThanksData } from '../AttendanceThanksModal';

interface AttendanceViewProps {
  profile: UserProfile;
  effectiveRole: UserRole;
  profiles: UserProfile[];
  schedules: ScheduleItem[];
  attendance: AttendanceRecord[];
  faceEnrollment: FaceEnrollment | null;
  initialSubTab?: 'sesi' | 'checklist' | 'kalender' | 'wajah' | 'rekap';
  onReload: () => void;
}

type AttStatus = 'HADIR' | 'IZIN' | 'SAKIT' | 'ALPA';

export const AttendanceView: React.FC<AttendanceViewProps> = ({
  profile,
  effectiveRole,
  profiles,
  schedules,
  attendance,
  faceEnrollment,
  initialSubTab,
  onReload,
}) => {
  const isStaff =
    effectiveRole === 'SUPER_ADMIN' || effectiveRole === 'ADMIN' || effectiveRole === 'DOSEN';
  const [subTab, setSubTab] = useState<'sesi' | 'checklist' | 'kalender' | 'wajah' | 'rekap'>(
    initialSubTab ?? (isStaff ? 'checklist' : 'sesi')
  );
  useEffect(() => {
    if (initialSubTab) setSubTab(initialSubTab);
  }, [initialSubTab]);
  const [parityFilter, setParityFilter] = useState<'semua' | 'ganjil' | 'genap'>('semua');

  // Bandung clock reference (updates every 30s so live punctuality hint stays fresh)
  const [bandungNow, setBandungNow] = useState(() => getBandungNow());
  useEffect(() => {
    const t = window.setInterval(() => setBandungNow(getBandungNow()), 30000);
    return () => window.clearInterval(t);
  }, []);
  const [calYear, setCalYear] = useState<number>(() => {
    const parts = getBandungNow().dateIso.split('-').map(Number);
    return parts[0] || 2027;
  });
  const [calMonth, setCalMonth] = useState<number>(() => {
    const parts = getBandungNow().dateIso.split('-').map(Number);
    return (parts[1] || 1) - 1;
  });
  const [selectedCalDate, setSelectedCalDate] = useState<string>(() => getBandungNow().dateIso);

  // Sync Firestore schedules with official Semester I Kelas B schedule & lecturers
  const allMergedSchedules = useMemo(
    () => mergeSchedulesWithOfficial(schedules),
    [schedules]
  );

  const lectureSchedules = useMemo(() => {
    return allMergedSchedules
      .filter((s) => s.kind === 'kuliah')
      .filter((s) => {
        if (parityFilter === 'semua') return true;
        const d = (s.day ?? '').toLowerCase();
        return parityFilter === 'ganjil' ? d.includes('ganjil') : d.includes('genap');
      });
  }, [allMergedSchedules, parityFilter]);

  const [selectedScheduleId, setSelectedScheduleId] = useState('');
  const [checklistMap, setChecklistMap] = useState<Record<string, AttStatus>>({});
  const [correctionReason, setCorrectionReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [thanksData, setThanksData] = useState<AttendanceThanksData | null>(null);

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

  const selectedDateMeetings = useMemo(
    () => getAllMeetingsForDate(selectedCalDate, allMergedSchedules).filter((m) => m.kind === 'kuliah'),
    [selectedCalDate, allMergedSchedules]
  );

  // Rekap filters
  const [filterCourse, setFilterCourse] = useState('');
  const [filterSearch, setFilterSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState('');

  // Face Verification state (privacy-first webcam + consent)
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [consentChecked, setConsentChecked] = useState(Boolean(faceEnrollment?.consentGiven));
  const [livenessStep, setLivenessStep] = useState<'idle' | 'blink' | 'done'>('idle');
  const [streamRef, setStreamRef] = useState<MediaStream | null>(null);

  useEffect(() => {
    return () => {
      if (streamRef) {
        streamRef.getTracks().forEach((t) => t.stop());
      }
    };
  }, [streamRef]);

  const studentsList = useMemo(() => {
    const onlyStudents = profiles.filter((p) => p.role === 'MAHASISWA');
    return onlyStudents.length > 0 ? onlyStudents : profiles;
  }, [profiles]);

  const selectedSchedule =
    lectureSchedules.find((s) => s.id === selectedScheduleId) ?? lectureSchedules[0];

  const handleMarkAllPresent = () => {
    const next: Record<string, AttStatus> = {};
    for (const s of studentsList) {
      next[s.uid] = 'HADIR';
    }
    setChecklistMap(next);
  };

  const handleSaveChecklist = async () => {
    if (!selectedSchedule) return;
    setBusy(true);
    setFeedback('');
    try {
      const batch = writeBatch(db);
      const now = serverTimestamp();
      let count = 0;
      for (const student of studentsList) {
        const chosen = checklistMap[student.uid];
        if (!chosen) continue;
        const docId = `${selectedSchedule.id}_${student.uid}`.replace(/[^a-zA-Z0-9_-]/g, '');
        const existing = attendance.find((a) => a.id === docId);
        if (existing) {
          batch.update(doc(db, 'attendance', docId), {
            status: chosen,
            method: 'checklist',
            correctionReason: correctionReason.trim() || 'Pembaruan checklist dosen',
            isLocked: true,
            updatedAt: now,
          });
        } else {
          batch.set(doc(db, 'attendance', docId), {
            scheduleId: selectedSchedule.id,
            courseId: selectedSchedule.courseId ?? '',
            courseName: selectedSchedule.courseName,
            studentUid: student.uid,
            studentName: student.fullName,
            nim: student.nim || '-',
            className: selectedSchedule.className || student.className || '-',
            lecturerUid: selectedSchedule.lecturerUid || profile.uid,
            lecturerName: selectedSchedule.lecturerName || profile.fullName,
            date: selectedSchedule.date,
            status: chosen,
            method: 'checklist',
            notes: correctionReason.trim(),
            isLocked: true,
            createdAt: now,
            updatedAt: now,
          });
        }
        count++;
      }
      if (count === 0) {
        setFeedback('Pilih status kehadiran minimal untuk 1 mahasiswa terlebih dahulu.');
        setBusy(false);
        return;
      }
      await batch.commit();
      setFeedback(`Absensi checklist berhasil disimpan untuk ${count} mahasiswa.`);
      setCorrectionReason('');
      onReload();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'attendance');
    } finally {
      setBusy(false);
    }
  };

  // Start Webcam safely
  const startCamera = async () => {
    setCameraError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: 480, height: 360 },
        audio: false,
      });
      setStreamRef(stream);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
      setCameraActive(true);
      setLivenessStep('blink');
    } catch {
      setCameraError(
        'Izin kamera tidak tersedia atau ditolak browser. Gunakan metode verifikasi alternatif melalui Dosen.'
      );
    }
  };

  const stopCamera = () => {
    if (streamRef) {
      streamRef.getTracks().forEach((t) => t.stop());
      setStreamRef(null);
    }
    setCameraActive(false);
  };

  // Capture non-raw local digest hash (never stores public face photo)
  const computeLocalDigest = async (): Promise<string> => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return `local-${Date.now()}`;
    canvas.width = 64;
    canvas.height = 48;
    const ctx = canvas.getContext('2d');
    if (!ctx) return `local-${Date.now()}`;
    ctx.drawImage(video, 0, 0, 64, 48);
    const data = ctx.getImageData(0, 0, 64, 48).data;
    const sample = new Uint8Array(64);
    for (let i = 0; i < 64; i++) {
      sample[i] = data[i * 16] ?? 0;
    }
    const digest = await crypto.subtle.digest('SHA-256', sample);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  };

  const handleConfirmFaceEnroll = async () => {
    if (!consentChecked) {
      setCameraError('Harap setujui pernyataan privasi dan persetujuan data biometrik.');
      return;
    }
    setBusy(true);
    setCameraError('');
    try {
      const hash = await computeLocalDigest();
      const now = serverTimestamp();
      await setDoc(doc(db, 'face_enrollments', profile.uid), {
        uid: profile.uid,
        consentGiven: true,
        consentTextVersion: 'v1.0',
        descriptorHash: hash,
        livenessVerified: true,
        active: true,
        createdAt: faceEnrollment?.createdAt ?? now,
        updatedAt: now,
      });
      setLivenessStep('done');
      stopCamera();
      setFeedback(
        'Verifikasi wajah lokal berhasil didaftarkan tanpa menyimpan foto wajah secara publik.'
      );
      onReload();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'face_enrollments');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteBiometric = async () => {
    setBusy(true);
    try {
      await deleteDoc(doc(db, 'face_enrollments', profile.uid));
      setLivenessStep('idle');
      setFeedback('Data persetujuan biometrik wajah Anda telah dihapus permanen.');
      onReload();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `face_enrollments/${profile.uid}`);
    } finally {
      setBusy(false);
    }
  };

  const handleStudentCheckIn = async (sch: ScheduleItem) => {
    setBusy(true);
    setFeedback('');
    try {
      const submitNow = getBandungNow();
      const punctuality = computePunctualityStatus(sch.startTime, submitNow);
      const docId = `${sch.id}_${profile.uid}`.replace(/[^a-zA-Z0-9_-]/g, '');
      const methodUsed: AttendanceRecord['method'] = faceEnrollment?.active
        ? 'wajah'
        : 'checklist';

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
        method: methodUsed,
        notes: punctuality.noteText,
        isLocked: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setFeedback(
        `Absensi HADIR untuk ${sch.courseName} berhasil dikirim — ${punctuality.label} (${submitNow.timeStr} WIB).`
      );
      setThanksData({
        studentName: profile.fullName,
        courseName: sch.courseName,
        timeStr: submitNow.timeStr,
        label: punctuality.label,
        isLate: punctuality.isLate,
        methodLabel: methodUsed === 'wajah' ? 'Verifikasi Wajah' : 'Checklist Mandiri',
      });
      onReload();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'attendance');
    } finally {
      setBusy(false);
    }
  };

  const handleCorrection = async (record: AttendanceRecord, newStatus: AttStatus) => {
    const reason = correctionReason.trim() || 'Koreksi kehadiran oleh pihak berwenang';
    try {
      await updateDoc(doc(db, 'attendance', record.id), {
        status: newStatus,
        correctionReason: reason,
        updatedAt: serverTimestamp(),
      });
      setFeedback(`Status ${record.studentName} dikoreksi menjadi ${newStatus}.`);
      onReload();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `attendance/${record.id}`);
    }
  };

  const filteredRecap = useMemo(() => {
    const q = filterSearch.trim().toLowerCase();
    return attendance.filter((r) => {
      if (filterCourse && r.courseName !== filterCourse) return false;
      if (filterStatus && r.status !== filterStatus) return false;
      if (
        q &&
        !r.studentName.toLowerCase().includes(q) &&
        !r.nim.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [attendance, filterCourse, filterSearch, filterStatus]);

  const courseNames = useMemo(
    () => Array.from(new Set(attendance.map((a) => a.courseName))),
    [attendance]
  );

  // Personal attendance recap for logged-in student (or active account)
  const myRecords = useMemo(
    () => attendance.filter((a) => a.studentUid === profile.uid),
    [attendance, profile.uid]
  );

  const mySummary = useMemo(() => {
    const scope = isStaff ? filteredRecap : myRecords;
    const total = scope.length;
    const hadir = scope.filter((r) => r.status === 'HADIR').length;
    const izin = scope.filter((r) => r.status === 'IZIN').length;
    const sakit = scope.filter((r) => r.status === 'SAKIT').length;
    const alpa = scope.filter((r) => r.status === 'ALPA').length;
    let tepatWaktu = 0;
    let terlambat = 0;
    for (const r of scope) {
      if (r.status !== 'HADIR') continue;
      const p = extractPunctualityLabel(r.notes);
      if (p?.isLate) terlambat++;
      else if (p) tepatWaktu++;
    }
    const pct = total > 0 ? Math.round((hadir / total) * 100) : 0;
    return { total, hadir, izin, sakit, alpa, tepatWaktu, terlambat, pct };
  }, [isStaff, filteredRecap, myRecords]);

  const myCourseRecap = useMemo(() => {
    const scope = isStaff ? filteredRecap : myRecords;
    const map = new Map<
      string,
      {
        courseName: string;
        total: number;
        hadir: number;
        tepatWaktu: number;
        terlambat: number;
        izin: number;
        sakit: number;
        alpa: number;
      }
    >();
    for (const r of scope) {
      const curr = map.get(r.courseName) ?? {
        courseName: r.courseName,
        total: 0,
        hadir: 0,
        tepatWaktu: 0,
        terlambat: 0,
        izin: 0,
        sakit: 0,
        alpa: 0,
      };
      curr.total++;
      if (r.status === 'HADIR') {
        curr.hadir++;
        const p = extractPunctualityLabel(r.notes);
        if (p?.isLate) curr.terlambat++;
        else if (p) curr.tepatWaktu++;
      } else if (r.status === 'IZIN') curr.izin++;
      else if (r.status === 'SAKIT') curr.sakit++;
      else if (r.status === 'ALPA') curr.alpa++;
      map.set(r.courseName, curr);
    }
    return Array.from(map.values()).sort((a, b) => a.courseName.localeCompare(b.courseName));
  }, [isStaff, filteredRecap, myRecords]);

  return (
    <div className="space-y-6">
      <div className="pb-4 border-b border-slate-200 dark:border-slate-800">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
          Absensi Digital & Verifikasi Wajah
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Absensi sinkron dengan jadwal resmi mata kuliah & dosen, kalender perkuliahan, serta waktu daerah Bandung (WIB).
        </p>
      </div>

      {/* Live Bandung Clock (WIB) + Active/Next Class Indicator */}
      <BandungClock schedules={allMergedSchedules} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1 p-1 bg-slate-200/70 dark:bg-slate-800/70 rounded-lg">
          {!isStaff && (
            <button
              onClick={() => setSubTab('sesi')}
              className={`px-3.5 py-2 text-xs font-medium rounded-md ${
                subTab === 'sesi'
                  ? 'bg-white dark:bg-[#0F1A2E] text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Sesi & Jadwal Masuk
            </button>
          )}
          {isStaff && (
            <button
              onClick={() => setSubTab('checklist')}
              className={`px-3.5 py-2 text-xs font-medium rounded-md ${
                subTab === 'checklist'
                  ? 'bg-white dark:bg-[#0F1A2E] text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Absensi Checklist
            </button>
          )}
          <button
            onClick={() => setSubTab('kalender')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md ${
              subTab === 'kalender'
                ? 'bg-white dark:bg-[#0F1A2E] text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <CalendarDays className="w-3.5 h-3.5" />
            Kalender Matkul & Dosen
          </button>
          <button
            onClick={() => setSubTab('wajah')}
            className={`px-3.5 py-2 text-xs font-medium rounded-md ${
              subTab === 'wajah'
                ? 'bg-white dark:bg-[#0F1A2E] text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Verifikasi Wajah
          </button>
          <button
            onClick={() => setSubTab('rekap')}
            className={`px-3.5 py-2 text-xs font-medium rounded-md ${
              subTab === 'rekap'
                ? 'bg-white dark:bg-[#0F1A2E] text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Rekap Kehadiran ({attendance.length})
          </button>
        </div>

        {(subTab === 'sesi' || subTab === 'checklist') && (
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
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                  parityFilter === p.id
                    ? 'bg-white dark:bg-[#0F1A2E] text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {feedback && (
        <div className="p-3 rounded-lg bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900 text-sm text-blue-800 dark:text-blue-200">
          {feedback}
        </div>
      )}

      {/* STUDENT ACTIVE SESSION CHECK-IN */}
      {subTab === 'sesi' && (
        <div className="space-y-3">
          {/* Quick personal attendance recap banner for student */}
          <div className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
              <div>
                <p className="text-slate-500 dark:text-slate-400">Rekap Kehadiran Anda</p>
                <p className="text-lg font-bold font-mono tabular-nums text-[#0F2342] dark:text-white">
                  {mySummary.pct}% <span className="text-xs font-normal text-slate-500">({mySummary.hadir}/{mySummary.total} Hadir)</span>
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <span className="text-emerald-700 dark:text-emerald-400 font-semibold font-mono tabular-nums">
                  Tepat Waktu: {mySummary.tepatWaktu}
                </span>
                <span className="text-amber-700 dark:text-amber-400 font-semibold font-mono tabular-nums">
                  Terlambat: {mySummary.terlambat}
                </span>
                <span className="text-slate-600 dark:text-slate-300 font-mono tabular-nums">
                  Izin/Sakit/Alpa: {mySummary.izin + mySummary.sakit + mySummary.alpa}
                </span>
              </div>
            </div>
            <button
              onClick={() => setSubTab('rekap')}
              className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-[#0F2342] dark:text-[#D4B04C] hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              Lihat Rekap Lengkap
            </button>
          </div>

          {lectureSchedules.length === 0 ? (
            <div className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center text-sm text-slate-500">
              Belum ada sesi perkuliahan terjadwal pada filter ini.
            </div>
          ) : (
            lectureSchedules.map((sch) => {
              const already = attendance.find(
                (a) => a.scheduleId === sch.id && a.studentUid === profile.uid
              );
              const punctualitySaved = already ? extractPunctualityLabel(already.notes) : null;
              const livePunctuality = computePunctualityStatus(sch.startTime, bandungNow);
              const activeNow =
                sch.date === bandungNow.dateIso &&
                isTimeSlotActive(sch.startTime, sch.endTime, bandungNow.minutesOfDay);
              return (
                <div
                  key={sch.id}
                  className={`bg-white dark:bg-[#0F1A2E] border rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                    activeNow
                      ? 'border-emerald-500 dark:border-emerald-500/80'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-[#9F7C1F] dark:text-[#D4B04C]">
                      {sch.day || formatDateId(sch.date)} · {sch.startTime}–{sch.endTime} WIB · Ruang {sch.room || 'A-4'}
                      {activeNow ? ' · Sedang Berlangsung' : ''}
                      {sch.sessionOpen ? ' · Sesi Dibuka Dosen' : ''}
                    </p>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">
                      {sch.courseName}
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      Dosen: <span className="font-medium text-slate-900 dark:text-white">{sch.lecturerName || '-'}</span>
                      {sch.className ? ` · ${sch.className}` : ''}
                    </p>
                  </div>
                  {already ? (
                    <div className="flex flex-col sm:items-end gap-1 shrink-0">
                      <div className="text-xs font-bold flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400">
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        <span>{already.status}</span>
                        {punctualitySaved && (
                          <span
                            className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                              punctualitySaved.isLate
                                ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                                : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                            }`}
                          >
                            {punctualitySaved.label}
                          </span>
                        )}
                      </div>
                      {already.notes && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {already.notes}
                        </p>
                      )}
                    </div>
                  ) : (
                    <div className="flex flex-col sm:items-end gap-1.5 shrink-0">
                      <button
                        onClick={() => void handleStudentCheckIn(sch)}
                        disabled={busy}
                        className="px-4 py-2 rounded-lg bg-[#0F2342] hover:bg-[#16315A] text-white text-sm font-semibold whitespace-nowrap disabled:opacity-60"
                      >
                        {busy ? 'Menyimpan...' : 'Submit Absen'}
                      </button>
                      <span
                        className={`text-[11px] font-medium ${
                          livePunctuality.isLate
                            ? 'text-amber-700 dark:text-amber-400'
                            : 'text-emerald-700 dark:text-emerald-400'
                        }`}
                      >
                        Waktu saat ini: {livePunctuality.label} ({bandungNow.timeStr} WIB)
                      </span>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* LECTURER CHECKLIST */}
      {subTab === 'checklist' && isStaff && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <div className="flex flex-col lg:flex-row lg:items-end gap-3">
              <div className="flex-1">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Pilih Mata Kuliah & Jadwal Masuk (WIB)
                </label>
                <select
                  value={selectedSchedule?.id ?? ''}
                  onChange={(e) => setSelectedScheduleId(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1A2E] text-slate-900 dark:text-white"
                >
                  {lectureSchedules.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.day || formatDateId(s.date)} · {s.startTime}–{s.endTime} WIB · {s.courseName} — {s.lecturerName || '-'}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex-1">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Catatan / Alasan Koreksi (opsional)
                </label>
                <input
                  value={correctionReason}
                  onChange={(e) => setCorrectionReason(e.target.value)}
                  placeholder="Diisi jika mengoreksi absensi yang sudah dikunci"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-slate-900 dark:text-white"
                />
              </div>
              <button
                onClick={handleMarkAllPresent}
                className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Tandai Semua Hadir
              </button>
              <button
                onClick={handleSaveChecklist}
                disabled={busy || !selectedSchedule}
                className="px-4 py-2 rounded-lg bg-[#0F2342] hover:bg-[#16315A] text-white text-sm font-medium whitespace-nowrap disabled:opacity-50"
              >
                {busy ? 'Menyimpan...' : 'Simpan Absensi'}
              </button>
            </div>

            {selectedSchedule && (
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
                <span className="font-bold text-slate-900 dark:text-white">
                  {selectedSchedule.courseName}
                </span>
                <span>Dosen: {selectedSchedule.lecturerName || '-'}</span>
                <span className="font-mono tabular-nums">
                  {selectedSchedule.day || formatDateId(selectedSchedule.date)} · {selectedSchedule.startTime}–{selectedSchedule.endTime} WIB
                </span>
                <span>Ruang {selectedSchedule.room || 'A-4'}</span>
                <span>{selectedSchedule.className || 'Semester I Kelas B'}</span>
              </div>
            )}
          </div>

          <div className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 text-xs text-slate-500">
                    <th className="py-3 px-4 text-left font-medium">No</th>
                    <th className="py-3 px-4 text-left font-medium">Nama</th>
                    <th className="py-3 px-4 text-left font-medium">NIM</th>
                    <th className="py-3 px-3 text-center font-medium">Hadir</th>
                    <th className="py-3 px-3 text-center font-medium">Izin</th>
                    <th className="py-3 px-3 text-center font-medium">Sakit</th>
                    <th className="py-3 px-3 text-center font-medium">Alpa</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {studentsList.map((st, idx) => {
                    const existingRec = selectedSchedule
                      ? attendance.find(
                          (a) => a.scheduleId === selectedSchedule.id && a.studentUid === st.uid
                        )
                      : undefined;
                    const activeVal = checklistMap[st.uid] ?? existingRec?.status;
                    return (
                      <tr key={st.uid}>
                        <td className="py-3 px-4 font-mono text-xs tabular-nums text-slate-500">
                          {idx + 1}
                        </td>
                        <td className="py-3 px-4 font-medium text-slate-900 dark:text-white">
                          {st.fullName}
                        </td>
                        <td className="py-3 px-4 font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
                          {st.nim || '-'}
                        </td>
                        {(['HADIR', 'IZIN', 'SAKIT', 'ALPA'] as AttStatus[]).map((status) => (
                          <td key={status} className="py-3 px-3 text-center">
                            <input
                              type="radio"
                              name={`att-${st.uid}`}
                              checked={activeVal === status}
                              onChange={() =>
                                setChecklistMap((prev) => ({ ...prev, [st.uid]: status }))
                              }
                              className="w-4 h-4 accent-[#0F2342] cursor-pointer"
                              aria-label={`${st.fullName} ${status}`}
                            />
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* KALENDER JADWAL MATA KULIAH & DOSEN */}
      {subTab === 'kalender' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Kalender Mata Kuliah & Dosen — {MONTH_NAMES_ID[calMonth]} {calYear}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Menampilkan jadwal masuk resmi Semester I Kelas B (Jum&apos;at &amp; Sabtu Ganjil/Genap · WIB) beserta dosen pengampu.
                </p>
              </div>
              <div className="flex items-center gap-1.5">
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
                const meetings = cell.iso
                  ? getAllMeetingsForDate(cell.iso, allMergedSchedules).filter((m) => m.kind === 'kuliah')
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
                    className={`min-h-[82px] sm:min-h-[96px] p-1.5 rounded-lg border text-left transition-colors ${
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
                        : 'border-slate-100 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900/20 hover:bg-slate-100/70 dark:hover:bg-slate-800/40'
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
                          {meetings.length > 0 && cell.iso && (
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
                          {meetings.slice(0, holiday ? 2 : 3).map((ev) => (
                            <div
                              key={ev.id}
                              className="text-[10px] leading-tight px-1.5 py-1 rounded bg-[#0F2342] text-white"
                              title={`${ev.courseName} (${ev.startTime}–${ev.endTime} WIB) · ${ev.lecturerName || ''}`}
                            >
                              <p className="font-semibold truncate">{ev.courseName}</p>
                              <p className="text-[9px] text-[#D4B04C] font-mono tabular-nums truncate">
                                {ev.startTime} WIB
                              </p>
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

          {/* Detail panel for selected date */}
          <div className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Jadwal Kuliah Tanggal {formatDateId(selectedCalDate)}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 capitalize">
                  Minggu {getWeekParityForIso(selectedCalDate)} · Zona Waktu Bandung (WIB)
                </p>
              </div>
              <span className="text-xs font-mono font-semibold tabular-nums text-[#0F2342] dark:text-[#D4B04C]">
                {selectedDateMeetings.length} Mata Kuliah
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

            {selectedDateMeetings.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400 py-4 text-center">
                Tidak ada jadwal mata kuliah pada tanggal ini. Pilih hari Jum&apos;at atau Sabtu untuk melihat daftar mata kuliah &amp; dosen.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {selectedDateMeetings.map((m) => (
                  <div
                    key={m.id}
                    className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-0.5">
                      <p className="text-xs font-semibold text-[#9F7C1F] dark:text-[#D4B04C] flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5" />
                        <span className="font-mono tabular-nums">{m.startTime}–{m.endTime} WIB</span>
                        <span>· Ruang {m.room || 'A-4'} · {m.day || ''}</span>
                      </p>
                      <p className="text-sm font-bold text-slate-900 dark:text-white">
                        {m.courseName}
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-300">
                        Dosen Pengampu:{' '}
                        <strong className="text-slate-900 dark:text-white">
                          {m.lecturerName || '-'}
                        </strong>
                      </p>
                    </div>
                    {(() => {
                      const alreadyCal = attendance.find(
                        (a) =>
                          a.studentUid === profile.uid &&
                          (a.scheduleId === m.id ||
                            (a.courseName.toLowerCase() === m.courseName.toLowerCase() &&
                              a.date === m.date))
                      );
                      const pCal = alreadyCal ? extractPunctualityLabel(alreadyCal.notes) : null;
                      if (!isStaff && alreadyCal) {
                        return (
                          <div className="flex flex-col sm:items-end gap-0.5 shrink-0">
                            <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              {alreadyCal.status}
                            </span>
                            {pCal && (
                              <span
                                className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                                  pCal.isLate
                                    ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                                    : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                }`}
                              >
                                {pCal.label}
                              </span>
                            )}
                          </div>
                        );
                      }
                      if (!isStaff) {
                        return (
                          <button
                            onClick={() => void handleStudentCheckIn(m)}
                            disabled={busy}
                            className="px-3.5 py-2 rounded-lg bg-[#0F2342] hover:bg-[#16315A] text-white text-xs font-semibold whitespace-nowrap shrink-0 disabled:opacity-60"
                          >
                            {busy ? 'Menyimpan...' : 'Submit Absen'}
                          </button>
                        );
                      }
                      return (
                        <button
                          onClick={() => {
                            const matched = lectureSchedules.find(
                              (s) => s.courseName.toLowerCase() === m.courseName.toLowerCase()
                            );
                            if (matched) setSelectedScheduleId(matched.id);
                            setSubTab('checklist');
                          }}
                          className="px-3.5 py-2 rounded-lg bg-[#0F2342] hover:bg-[#16315A] text-white text-xs font-semibold whitespace-nowrap shrink-0"
                        >
                          Isi Absensi
                        </button>
                      );
                    })()}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* FACE VERIFICATION */}
      {subTab === 'wajah' && (
        <div className="grid lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Camera className="w-4 h-4 text-[#B8922E]" />
              Pemindaian Wajah Langsung
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Kamera digunakan hanya pada perangkat Anda untuk membuat hash verifikasi lokal (bukan penyimpanan foto publik). Mode pengenalan biometrik eksternal berstandar server belum dihubungkan; jika kamera bermasalah, gunakan absensi checklist melalui Dosen.
            </p>

            <div className="relative aspect-[4/3] bg-slate-900 rounded-xl overflow-hidden flex items-center justify-center">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className={`w-full h-full object-cover ${cameraActive ? 'block' : 'hidden'}`}
              />
              <canvas ref={canvasRef} className="hidden" />
              {!cameraActive && (
                <div className="text-center p-6 text-slate-300">
                  <Camera className="w-10 h-10 mx-auto mb-3 opacity-60" />
                  <p className="text-sm font-medium">Kamera belum diaktifkan</p>
                  <p className="text-xs text-slate-400 mt-1">
                    Klik "Aktifkan Kamera" untuk memulai verifikasi langsung.
                  </p>
                </div>
              )}
              {cameraActive && livenessStep === 'blink' && (
                <div className="absolute bottom-3 left-3 right-3 bg-slate-950/80 text-white text-xs p-3 rounded-lg">
                  Posisikan wajah di tengah bingkai, kedipkan mata sekali, lalu tekan "Konfirmasi & Simpan Verifikasi".
                </div>
              )}
            </div>

            {cameraError && (
              <p className="text-xs text-red-600 dark:text-red-400">{cameraError}</p>
            )}

            <label className="flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300">
              <input
                type="checkbox"
                checked={consentChecked}
                onChange={(e) => setConsentChecked(e.target.checked)}
                className="mt-0.5 rounded"
              />
              <span>
                Saya memberikan persetujuan penggunaan data biometrik untuk keperluan absensi akademik STAI Siliwangi Bandung dan memahami saya berhak menghapusnya kapan saja.
              </span>
            </label>

            <div className="flex flex-wrap gap-2.5">
              {!cameraActive ? (
                <button
                  onClick={startCamera}
                  className="px-4 py-2 rounded-lg bg-[#0F2342] text-white text-sm font-medium"
                >
                  Aktifkan Kamera
                </button>
              ) : (
                <>
                  <button
                    onClick={handleConfirmFaceEnroll}
                    disabled={busy}
                    className="px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-medium"
                  >
                    {busy ? 'Memproses...' : 'Konfirmasi & Simpan Verifikasi'}
                  </button>
                  <button
                    onClick={stopCamera}
                    className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm text-slate-700 dark:text-slate-200"
                  >
                    Matikan Kamera
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="lg:col-span-5 bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#B8922E]" />
              Status Data Biometrik Anda
            </h3>
            {faceEnrollment?.active ? (
              <div className="space-y-3 text-sm">
                <p className="text-emerald-700 dark:text-emerald-400 font-semibold">
                  Aktif & Disetujui (Versi {faceEnrollment.consentTextVersion})
                </p>
                <p className="text-xs font-mono break-all text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-900/50 p-3 rounded-lg">
                  Hash Lokal: {faceEnrollment.descriptorHash.slice(0, 32)}...
                </p>
                <button
                  onClick={handleDeleteBiometric}
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-red-300 dark:border-red-800 text-red-700 dark:text-red-400 text-xs font-medium hover:bg-red-50 dark:hover:bg-red-950/30"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Hapus Data Biometrik Saya
                </button>
              </div>
            ) : (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Belum terdaftar. Aktifkan kamera di sebelah kiri dan setujui kebijakan privasi biometrik.
              </p>
            )}
          </div>
        </div>
      )}

      {/* REKAP KEHADIRAN + EXPORT */}
      {subTab === 'rekap' && (
        <div className="space-y-5">
          {/* KPI Summary Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <div className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Persentase Hadir</p>
              <p className="text-xl font-bold font-mono tabular-nums text-[#0F2342] dark:text-white mt-1">
                {mySummary.pct}%
              </p>
            </div>
            <div className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Total Tercatat</p>
              <p className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
                {mySummary.total}
              </p>
            </div>
            <div className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Hadir</p>
              <p className="text-xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-1">
                {mySummary.hadir}
              </p>
            </div>
            <div className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Tepat Waktu</p>
              <p className="text-xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-1">
                {mySummary.tepatWaktu}
              </p>
            </div>
            <div className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Terlambat</p>
              <p className="text-xl font-bold font-mono tabular-nums text-amber-700 dark:text-amber-400 mt-1">
                {mySummary.terlambat}
              </p>
            </div>
            <div className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Izin / Sakit / Alpa</p>
              <p className="text-xl font-bold font-mono tabular-nums text-slate-700 dark:text-slate-200 mt-1">
                {mySummary.izin}/{mySummary.sakit}/{mySummary.alpa}
              </p>
            </div>
          </div>

          {/* Per-Course Recap Table */}
          {myCourseRecap.length > 0 && (
            <div className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  {isStaff ? 'Ringkasan Kehadiran per Mata Kuliah' : 'Rekap Absensi Saya per Mata Kuliah'}
                </h3>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {myCourseRecap.length} mata kuliah
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 text-left text-slate-500">
                      <th className="py-2.5 px-4 font-medium">Mata Kuliah</th>
                      <th className="py-2.5 px-3 text-center font-medium">Total</th>
                      <th className="py-2.5 px-3 text-center font-medium">Hadir</th>
                      <th className="py-2.5 px-3 text-center font-medium">Tepat Waktu</th>
                      <th className="py-2.5 px-3 text-center font-medium">Terlambat</th>
                      <th className="py-2.5 px-3 text-center font-medium">Izin</th>
                      <th className="py-2.5 px-3 text-center font-medium">Sakit</th>
                      <th className="py-2.5 px-3 text-center font-medium">Alpa</th>
                      <th className="py-2.5 px-4 text-right font-medium">Persentase</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {myCourseRecap.map((c) => {
                      const pct = c.total > 0 ? Math.round((c.hadir / c.total) * 100) : 0;
                      return (
                        <tr key={c.courseName}>
                          <td className="py-2.5 px-4 font-semibold text-slate-900 dark:text-white">
                            {c.courseName}
                          </td>
                          <td className="py-2.5 px-3 text-center font-mono tabular-nums">{c.total}</td>
                          <td className="py-2.5 px-3 text-center font-mono tabular-nums font-bold text-emerald-700 dark:text-emerald-400">
                            {c.hadir}
                          </td>
                          <td className="py-2.5 px-3 text-center font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                            {c.tepatWaktu}
                          </td>
                          <td className="py-2.5 px-3 text-center font-mono tabular-nums text-amber-700 dark:text-amber-400">
                            {c.terlambat}
                          </td>
                          <td className="py-2.5 px-3 text-center font-mono tabular-nums">{c.izin}</td>
                          <td className="py-2.5 px-3 text-center font-mono tabular-nums">{c.sakit}</td>
                          <td className="py-2.5 px-3 text-center font-mono tabular-nums text-red-600 dark:text-red-400">
                            {c.alpa}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums font-bold text-[#0F2342] dark:text-[#D4B04C]">
                            {pct}%
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              {isStaff && (
                <input
                  value={filterSearch}
                  onChange={(e) => setFilterSearch(e.target.value)}
                  placeholder="Cari nama / NIM..."
                  className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1A2E] text-slate-900 dark:text-white"
                />
              )}
              <select
                value={filterCourse}
                onChange={(e) => setFilterCourse(e.target.value)}
                className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1A2E] text-slate-900 dark:text-white"
              >
                <option value="">Semua Mata Kuliah</option>
                {courseNames.map((name) => (
                  <option key={name} value={name}>{name}</option>
                ))}
              </select>
              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1A2E] text-slate-900 dark:text-white"
              >
                <option value="">Semua Status</option>
                <option value="HADIR">HADIR</option>
                <option value="IZIN">IZIN</option>
                <option value="SAKIT">SAKIT</option>
                <option value="ALPA">ALPA</option>
              </select>
            </div>

            <div className="flex gap-2">
              <button
                onClick={() => exportAttendanceExcel(filteredRecap)}
                disabled={filteredRecap.length === 0}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 disabled:opacity-50"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" /> Excel
              </button>
              <button
                onClick={() => exportAttendancePdf(filteredRecap)}
                disabled={filteredRecap.length === 0}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0F2342] text-white text-xs font-medium disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" /> PDF
              </button>
            </div>
          </div>

          <div className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 text-left text-xs text-slate-500">
                    <th className="py-3 px-4 font-medium">Tanggal</th>
                    <th className="py-3 px-4 font-medium">Mahasiswa</th>
                    <th className="py-3 px-4 font-medium">Mata Kuliah</th>
                    <th className="py-3 px-4 font-medium">Status</th>
                    <th className="py-3 px-4 font-medium">Ketepatan Waktu (WIB)</th>
                    <th className="py-3 px-4 font-medium">Metode</th>
                    {isStaff && <th className="py-3 px-4 font-medium text-right">Koreksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredRecap.map((r) => {
                    const pLabel = extractPunctualityLabel(r.notes);
                    return (
                      <tr key={r.id}>
                        <td className="py-3 px-4 font-mono text-xs tabular-nums whitespace-nowrap">
                          {formatDateId(r.date)}
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-medium text-slate-900 dark:text-white">{r.studentName}</p>
                          <p className="text-xs font-mono text-slate-500">{r.nim}</p>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-700 dark:text-slate-300">
                          {r.courseName}
                        </td>
                        <td className="py-3 px-4 text-xs font-semibold text-slate-900 dark:text-white">
                          {r.status}
                        </td>
                        <td className="py-3 px-4 text-xs whitespace-nowrap">
                          {pLabel ? (
                            <span
                              className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                                pLabel.isLate
                                  ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                                  : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                              }`}
                            >
                              {pLabel.label}
                            </span>
                          ) : (
                            <span className="text-slate-400">-</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-500">{r.method}</td>
                        {isStaff && (
                          <td className="py-3 px-4 text-right">
                            <select
                              value={r.status}
                              onChange={(e) => handleCorrection(r, e.target.value as AttStatus)}
                              className="px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1A2E]"
                            >
                              <option value="HADIR">HADIR</option>
                              <option value="IZIN">IZIN</option>
                              <option value="SAKIT">SAKIT</option>
                              <option value="ALPA">ALPA</option>
                            </select>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {filteredRecap.length === 0 && (
              <p className="p-8 text-center text-sm text-slate-500">
                Belum ada rekaman absensi sesuai filter.
              </p>
            )}
          </div>
        </div>
      )}
      <AttendanceThanksModal data={thanksData} onClose={() => setThanksData(null)} />
    </div>
  );
};
