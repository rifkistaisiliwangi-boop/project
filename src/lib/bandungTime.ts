import { OFFICIAL_SEM1B_SCHEDULES, type OfficialScheduleRow } from './officialScheduleSeed';
import { MONTH_NAMES_ID, type ScheduleItem } from '../types/campus';

const BANDUNG_TZ = 'Asia/Jakarta';
const DAY_NAMES_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

export interface BandungNow {
  dateIso: string;
  dayName: string;
  dateLabel: string;
  timeStr: string;
  timeWithSec: string;
  weekdayIndex: number;
  minutesOfDay: number;
  weekParity: 'ganjil' | 'genap';
}

/**
 * Menghitung tanggal, hari, jam (WIB / Asia/Jakarta), serta paritas minggu (Ganjil/Genap).
 * Referensi paritas: 2027-01-01 (Jum'at) = Minggu Ganjil (sesuai jadwal resmi Sem. I Kelas B).
 */
export function getWeekParityForIso(isoDate: string): 'ganjil' | 'genap' {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return 'ganjil';
  const targetUtc = Date.UTC(parts[0], parts[1] - 1, parts[2]);
  // Anchor: Monday 2026-12-28 (start of the week containing Friday 2027-01-01 = Ganjil)
  const anchorUtc = Date.UTC(2026, 11, 28);
  const diffDays = Math.floor((targetUtc - anchorUtc) / (1000 * 60 * 60 * 24));
  const weekIndex = Math.floor(diffDays / 7);
  return Math.abs(weekIndex) % 2 === 0 ? 'ganjil' : 'genap';
}

export function getBandungNow(now: Date = new Date()): BandungNow {
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: BANDUNG_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });

  const parts = formatter.formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '00';
  const year = get('year');
  const month = get('month');
  const day = get('day');
  const hourNum = Number(get('hour')) % 24;
  const minuteNum = Number(get('minute'));
  const secondStr = get('second');
  const hourStr = String(hourNum).padStart(2, '0');
  const minStr = String(minuteNum).padStart(2, '0');

  const dateIso = `${year}-${month}-${day}`;
  const localRef = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  const weekdayIndex = localRef.getUTCDay();
  const dayName = DAY_NAMES_ID[weekdayIndex] ?? 'Senin';
  const monthName = MONTH_NAMES_ID[Number(month) - 1] ?? month;
  const dateLabel = `${Number(day)} ${monthName} ${year}`;

  return {
    dateIso,
    dayName,
    dateLabel,
    timeStr: `${hourStr}:${minStr}`,
    timeWithSec: `${hourStr}:${minStr}:${secondStr}`,
    weekdayIndex,
    minutesOfDay: hourNum * 60 + minuteNum,
    weekParity: getWeekParityForIso(dateIso),
  };
}

export function parseTimeToMinutes(t?: string): number | null {
  if (!t) return null;
  const cleaned = t.replace('.', ':').trim();
  const [h, m] = cleaned.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return null;
  return h * 60 + m;
}

export function isTimeSlotActive(
  startTime: string | undefined,
  endTime: string | undefined,
  nowMinutes: number
): boolean {
  const s = parseTimeToMinutes(startTime);
  const e = parseTimeToMinutes(endTime);
  if (s === null || e === null) return false;
  return nowMinutes >= s && nowMinutes <= e;
}

export function isTimeSlotUpcoming(
  startTime: string | undefined,
  nowMinutes: number
): boolean {
  const s = parseTimeToMinutes(startTime);
  if (s === null) return false;
  return nowMinutes < s;
}

export interface PunctualityResult {
  isLate: boolean;
  lateMinutes: number;
  label: string;
  noteText: string;
  submitTimeWib: string;
  scheduledStartWib: string;
}

/**
 * Menghitung ketepatan waktu absen mahasiswa berdasarkan jam masuk jadwal
 * dan waktu daerah Bandung (WIB / Asia/Jakarta).
 * - Tepat waktu: waktu submit <= jam mulai jadwal
 * - Terlambat: menampilkan jumlah menit keterlambatan
 */
export function computePunctualityStatus(
  startTime: string | undefined,
  now: BandungNow = getBandungNow()
): PunctualityResult {
  const scheduledStartWib = (startTime || '13:00').replace('.', ':').trim();
  const startMinutes = parseTimeToMinutes(scheduledStartWib);
  if (startMinutes === null || now.minutesOfDay <= startMinutes) {
    return {
      isLate: false,
      lateMinutes: 0,
      label: 'Tepat Waktu',
      noteText: `Tepat waktu (Submit ${now.timeStr} WIB · Jadwal ${scheduledStartWib} WIB)`,
      submitTimeWib: now.timeStr,
      scheduledStartWib,
    };
  }

  const lateMinutes = now.minutesOfDay - startMinutes;
  const label = `Terlambat ${lateMinutes} menit`;
  return {
    isLate: true,
    lateMinutes,
    label,
    noteText: `Terlambat ${lateMinutes} menit (Submit ${now.timeStr} WIB · Jadwal ${scheduledStartWib} WIB)`,
    submitTimeWib: now.timeStr,
    scheduledStartWib,
  };
}

/**
 * Mengekstrak label ketepatan waktu dari field notes absensi yang tersimpan.
 */
export function extractPunctualityLabel(notes?: string): {
  isLate: boolean;
  label: string;
} | null {
  if (!notes) return null;
  const lower = notes.toLowerCase();
  const lateMatch = notes.match(/Terlambat\s+\d+\s+menit/i);
  if (lateMatch) {
    return { isLate: true, label: lateMatch[0] };
  }
  if (lower.includes('tepat waktu')) {
    return { isLate: false, label: 'Tepat Waktu' };
  }
  return null;
}

/**
 * Mengembalikan daftar mata kuliah resmi Semester I Kelas B untuk tanggal tertentu
 * (Jum'at/Sabtu sesuai minggu Ganjil atau Genap).
 */
export function getOfficialCoursesForDate(isoDate: string): OfficialScheduleRow[] {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return [];
  const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  const weekday = d.getUTCDay(); // 5 = Jumat, 6 = Sabtu
  if (weekday !== 5 && weekday !== 6) return [];

  const parity = getWeekParityForIso(isoDate);
  const targetDay = weekday === 5 ? 'Jumat' : 'Sabtu';
  return OFFICIAL_SEM1B_SCHEDULES.filter(
    (row) => row.day === targetDay && row.dayParity.toLowerCase().includes(parity)
  );
}

/**
 * Menggabungkan jadwal dari Firestore dengan jadwal resmi Semester I Kelas B
 * agar menu Absensi & Kalender selalu sinkron dengan jadwal masuk mata kuliah + dosennya.
 */
export function mergeSchedulesWithOfficial(
  schedules: ScheduleItem[]
): ScheduleItem[] {
  const existingKeys = new Set(
    schedules.map((s) => `${s.courseName.toLowerCase().trim()}_${s.className?.toLowerCase().trim() ?? ''}`)
  );

  const merged: ScheduleItem[] = [...schedules];
  for (const row of OFFICIAL_SEM1B_SCHEDULES) {
    const key = `${row.courseName.toLowerCase().trim()}_${row.className.toLowerCase().trim()}`;
    if (!existingKeys.has(key)) {
      merged.push({
        id: `sch_${row.id}`,
        courseId: `course_${row.id}`,
        courseCode: row.code,
        courseName: row.courseName,
        lecturerName: row.lecturerName,
        className: row.className,
        semester: row.semester,
        academicYear: '2026/2027 Ganjil',
        day: row.dayParity,
        date: row.date,
        startTime: row.startTime,
        endTime: row.endTime,
        room: row.room,
        meetingNumber: 1,
        kind: 'kuliah',
        status: 'terjadwal',
        sessionOpen: false,
        notes: `Jadwal Resmi ${row.className} · ${row.dayParity} · ${row.sks} SKS · Ruang ${row.room}`,
      });
    }
  }
  return merged.sort((a, b) => a.date.localeCompare(b.date) || (a.startTime ?? '').localeCompare(b.startTime ?? ''));
}

/**
 * Mengembalikan seluruh sesi kuliah (Firestore + pola mingguan resmi Sem. I Kelas B) pada tanggal tertentu.
 */
export function getAllMeetingsForDate(
  isoDate: string,
  schedules: ScheduleItem[]
): ScheduleItem[] {
  const exact = schedules.filter((s) => s.date === isoDate);
  const officialForDay = getOfficialCoursesForDate(isoDate);

  const byCourse = new Map<string, ScheduleItem>();
  for (const s of exact) {
    byCourse.set(s.courseName.toLowerCase().trim(), s);
  }
  for (const row of officialForDay) {
    const key = row.courseName.toLowerCase().trim();
    if (!byCourse.has(key)) {
      byCourse.set(key, {
        id: `sch_${row.id}_${isoDate}`,
        courseId: `course_${row.id}`,
        courseCode: row.code,
        courseName: row.courseName,
        lecturerName: row.lecturerName,
        className: row.className,
        semester: row.semester,
        academicYear: '2026/2027 Ganjil',
        day: row.dayParity,
        date: isoDate,
        startTime: row.startTime,
        endTime: row.endTime,
        room: row.room,
        meetingNumber: 1,
        kind: 'kuliah',
        status: 'terjadwal',
        sessionOpen: false,
        notes: `Jadwal Resmi ${row.className} · ${row.dayParity} · ${row.sks} SKS · Ruang ${row.room}`,
      });
    }
  }

  return Array.from(byCourse.values()).sort((a, b) =>
    (a.startTime ?? '').localeCompare(b.startTime ?? '')
  );
}
