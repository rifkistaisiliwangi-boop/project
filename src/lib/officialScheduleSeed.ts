import { doc, getDoc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';

export interface OfficialScheduleRow {
  id: string;
  code: string;
  courseName: string;
  sks: number;
  lecturerName: string;
  dayParity: 'Jum\'at Ganjil' | 'Sabtu Ganjil' | 'Jum\'at Genap' | 'Sabtu Genap';
  day: string;
  date: string;
  startTime: string;
  endTime: string;
  room: string;
  className: string;
  semester: number;
}

/**
 * Jadwal Resmi STAI Siliwangi Bandung — Semester I Kelas B (Ruang A-4, Total 20 SKS)
 * Disalin tepat sesuai dokumen jadwal resmi yang diunggah pengguna.
 */
export const OFFICIAL_SEM1B_SCHEDULES: OfficialScheduleRow[] = [
  {
    id: 'sem1b_landasan_pendidikan',
    code: 'STAI-101',
    courseName: 'Landasan Pendidikan',
    sks: 2,
    lecturerName: 'Dr. Hj. Popon Sumarni., S. Ag. M.Pd.',
    dayParity: "Jum'at Ganjil",
    day: 'Jumat',
    date: '2027-01-01',
    startTime: '13:00',
    endTime: '14:40',
    room: 'A-4',
    className: 'Semester I Kelas B',
    semester: 1,
  },
  {
    id: 'sem1b_pendidikan_akhlak',
    code: 'STAI-102',
    courseName: 'Pendidikan Akhlak',
    sks: 2,
    lecturerName: 'Dr. Muhammad Parhan Mubarok., S.Pd.I, M.Ag.',
    dayParity: "Jum'at Ganjil",
    day: 'Jumat',
    date: '2027-01-01',
    startTime: '14:40',
    endTime: '16:20',
    room: 'A-4',
    className: 'Semester I Kelas B',
    semester: 1,
  },
  {
    id: 'sem1b_sejarah_siliwangi',
    code: 'STAI-103',
    courseName: 'Sejarah Perjuangan Siliwangi',
    sks: 2,
    lecturerName: 'Letkol (Purn) Drs. H. Asep Abdullah., M.Ag.',
    dayParity: "Jum'at Ganjil",
    day: 'Jumat',
    date: '2027-01-01',
    startTime: '16:20',
    endTime: '18:00',
    room: 'A-4',
    className: 'Semester I Kelas B',
    semester: 1,
  },
  {
    id: 'sem1b_hadits',
    code: 'STAI-104',
    courseName: 'Hadits',
    sks: 2,
    lecturerName: 'Pepep., M.Pd.',
    dayParity: 'Sabtu Ganjil',
    day: 'Sabtu',
    date: '2027-01-02',
    startTime: '13:00',
    endTime: '14:40',
    room: 'A-4',
    className: 'Semester I Kelas B',
    semester: 1,
  },
  {
    id: 'sem1b_ilmu_kalam',
    code: 'STAI-105',
    courseName: 'Ilmu Kalam',
    sks: 2,
    lecturerName: 'Dr. Yudi Kuswandi., S.Pd.I, M.Ag.',
    dayParity: 'Sabtu Ganjil',
    day: 'Sabtu',
    date: '2027-01-02',
    startTime: '14:40',
    endTime: '16:20',
    room: 'A-4',
    className: 'Semester I Kelas B',
    semester: 1,
  },
  {
    id: 'sem1b_bahasa_indonesia',
    code: 'STAI-106',
    courseName: 'Bahasa Indonesia',
    sks: 2,
    lecturerName: 'Nurhasanah, M. Hum.',
    dayParity: "Jum'at Genap",
    day: 'Jumat',
    date: '2027-01-08',
    startTime: '13:00',
    endTime: '14:40',
    room: 'A-4',
    className: 'Semester I Kelas B',
    semester: 1,
  },
  {
    id: 'sem1b_bahasa_inggris',
    code: 'STAI-107',
    courseName: 'Bahasa Inggris',
    sks: 2,
    lecturerName: 'Jaka Lodra Ardita., SS., M.Hum.',
    dayParity: "Jum'at Genap",
    day: 'Jumat',
    date: '2027-01-08',
    startTime: '14:40',
    endTime: '16:20',
    room: 'A-4',
    className: 'Semester I Kelas B',
    semester: 1,
  },
  {
    id: 'sem1b_pancasila',
    code: 'STAI-108',
    courseName: 'Pancasila',
    sks: 2,
    lecturerName: 'Letkol Drs. Subandi., M.Si.',
    dayParity: "Jum'at Genap",
    day: 'Jumat',
    date: '2027-01-08',
    startTime: '16:20',
    endTime: '18:00',
    room: 'A-4',
    className: 'Semester I Kelas B',
    semester: 1,
  },
  {
    id: 'sem1b_ushul_fiqh',
    code: 'STAI-109',
    courseName: 'Ushul Fiqh',
    sks: 2,
    lecturerName: 'Aris Rahman Saleh., M.Pd.',
    dayParity: 'Sabtu Genap',
    day: 'Sabtu',
    date: '2027-01-09',
    startTime: '13:00',
    endTime: '14:40',
    room: 'A-4',
    className: 'Semester I Kelas B',
    semester: 1,
  },
  {
    id: 'sem1b_bahasa_arab',
    code: 'STAI-110',
    courseName: 'Bahasa Arab',
    sks: 2,
    lecturerName: 'Dr. Kefi Fadhillah., M.Pd.',
    dayParity: 'Sabtu Genap',
    day: 'Sabtu',
    date: '2027-01-09',
    startTime: '14:40',
    endTime: '16:20',
    room: 'A-4',
    className: 'Semester I Kelas B',
    semester: 1,
  },
];

export async function seedOfficialSem1BOnce(
  actorUid: string,
  actorName: string,
  actorEmail: string
): Promise<boolean> {
  const flagRef = doc(db, 'meta', 'official_sem1b_seed');
  try {
    const snap = await getDoc(flagRef);
    if (snap.exists() && snap.data()?.seeded === true) {
      return false;
    }

    const batch = writeBatch(db);
    const now = serverTimestamp();

    for (const row of OFFICIAL_SEM1B_SCHEDULES) {
      batch.set(doc(db, 'courses', `course_${row.id}`), {
        code: row.code,
        name: row.courseName,
        sks: row.sks,
        studyProgram: 'Pendidikan Agama Islam (PAI)',
        semester: row.semester,
        className: row.className,
        lecturerUid: actorUid,
        lecturerName: row.lecturerName,
        isDemo: false,
        createdAt: now,
      });

      batch.set(doc(db, 'schedules', `sch_${row.id}`), {
        courseId: `course_${row.id}`,
        courseCode: row.code,
        courseName: row.courseName,
        lecturerUid: actorUid,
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
        isDemo: false,
        createdAt: now,
        updatedAt: now,
      });
    }

    batch.set(doc(db, 'admin_activity_logs', `sem1b_${Date.now()}`), {
      actorUid,
      actorEmail,
      actorName,
      action: 'IMPORT_JADWAL_RESMI_SEM1B',
      targetType: 'schedules',
      targetId: 'official_sem1b_seed',
      details: 'Memuat jadwal resmi Semester I Kelas B (10 mata kuliah, 20 SKS, Ruang A-4).',
      createdAt: now,
    });

    batch.set(flagRef, {
      seeded: true,
      seededBy: actorUid,
      updatedAt: now,
    });

    await batch.commit();
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'schedules');
  }
}
