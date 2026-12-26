export type IndonesiaHolidayType = 'nasional' | 'cuti_bersama';

export interface IndonesiaHoliday {
  date: string; // YYYY-MM-DD
  name: string;
  shortName: string;
  type: IndonesiaHolidayType;
}

/**
 * Daftar resmi Hari Libur Nasional & Cuti Bersama Republik Indonesia
 * berdasarkan SKB 3 Menteri (2026 & 2027).
 */
export const INDONESIA_HOLIDAYS_2026_2027: IndonesiaHoliday[] = [
  // ===================== 2026 — HARI LIBUR NASIONAL (17 HARI) =====================
  { date: '2026-01-01', name: 'Tahun Baru 2026 Masehi', shortName: 'Tahun Baru', type: 'nasional' },
  { date: '2026-01-16', name: 'Isra Mikraj Nabi Muhammad SAW', shortName: 'Isra Mikraj', type: 'nasional' },
  { date: '2026-02-17', name: 'Tahun Baru Imlek 2577 Kongzili', shortName: 'Imlek', type: 'nasional' },
  { date: '2026-03-19', name: 'Hari Suci Nyepi (Tahun Baru Saka 1948)', shortName: 'Nyepi', type: 'nasional' },
  { date: '2026-03-21', name: 'Hari Raya Idulfitri 1447 H', shortName: 'Idulfitri', type: 'nasional' },
  { date: '2026-03-22', name: 'Hari Raya Idulfitri 1447 H', shortName: 'Idulfitri', type: 'nasional' },
  { date: '2026-04-03', name: 'Wafat Yesus Kristus', shortName: 'Wafat Yesus', type: 'nasional' },
  { date: '2026-04-05', name: 'Kebangkitan Yesus Kristus (Paskah)', shortName: 'Paskah', type: 'nasional' },
  { date: '2026-05-01', name: 'Hari Buruh Internasional', shortName: 'Hari Buruh', type: 'nasional' },
  { date: '2026-05-14', name: 'Kenaikan Yesus Kristus', shortName: 'Kenaikan Yesus', type: 'nasional' },
  { date: '2026-05-27', name: 'Hari Raya Iduladha 1447 H', shortName: 'Iduladha', type: 'nasional' },
  { date: '2026-05-31', name: 'Hari Raya Waisak 2570 BE', shortName: 'Waisak', type: 'nasional' },
  { date: '2026-06-01', name: 'Hari Lahir Pancasila', shortName: 'H. Pancasila', type: 'nasional' },
  { date: '2026-06-16', name: '1 Muharam Tahun Baru Islam 1448 H', shortName: 'Tahun Baru Islam', type: 'nasional' },
  { date: '2026-08-17', name: 'Proklamasi Kemerdekaan Republik Indonesia', shortName: 'HUT RI', type: 'nasional' },
  { date: '2026-08-25', name: 'Maulid Nabi Muhammad SAW', shortName: 'Maulid Nabi', type: 'nasional' },
  { date: '2026-12-25', name: 'Kelahiran Yesus Kristus (Hari Raya Natal)', shortName: 'Natal', type: 'nasional' },

  // ===================== 2026 — CUTI BERSAMA (8 HARI) =====================
  { date: '2026-02-16', name: 'Cuti Bersama Tahun Baru Imlek 2577 Kongzili', shortName: 'CB Imlek', type: 'cuti_bersama' },
  { date: '2026-03-18', name: 'Cuti Bersama Hari Suci Nyepi (Tahun Baru Saka 1948)', shortName: 'CB Nyepi', type: 'cuti_bersama' },
  { date: '2026-03-20', name: 'Cuti Bersama Hari Raya Idulfitri 1447 H', shortName: 'CB Idulfitri', type: 'cuti_bersama' },
  { date: '2026-03-23', name: 'Cuti Bersama Hari Raya Idulfitri 1447 H', shortName: 'CB Idulfitri', type: 'cuti_bersama' },
  { date: '2026-03-24', name: 'Cuti Bersama Hari Raya Idulfitri 1447 H', shortName: 'CB Idulfitri', type: 'cuti_bersama' },
  { date: '2026-05-15', name: 'Cuti Bersama Kenaikan Yesus Kristus', shortName: 'CB Kenaikan', type: 'cuti_bersama' },
  { date: '2026-05-28', name: 'Cuti Bersama Hari Raya Iduladha 1447 H', shortName: 'CB Iduladha', type: 'cuti_bersama' },
  { date: '2026-12-24', name: 'Cuti Bersama Kelahiran Yesus Kristus (Natal)', shortName: 'CB Natal', type: 'cuti_bersama' },

  // ===================== 2027 — HARI LIBUR NASIONAL (18 HARI) =====================
  { date: '2027-01-01', name: 'Tahun Baru 2027 Masehi', shortName: 'Tahun Baru', type: 'nasional' },
  { date: '2027-01-05', name: 'Isra Mikraj Nabi Muhammad SAW 1448 H', shortName: 'Isra Mikraj', type: 'nasional' },
  { date: '2027-02-06', name: 'Tahun Baru Imlek 2578 Kongzili', shortName: 'Imlek', type: 'nasional' },
  { date: '2027-03-08', name: 'Hari Suci Nyepi (Tahun Baru Saka 1949)', shortName: 'Nyepi', type: 'nasional' },
  { date: '2027-03-10', name: 'Hari Raya Idulfitri 1448 H', shortName: 'Idulfitri', type: 'nasional' },
  { date: '2027-03-11', name: 'Hari Raya Idulfitri 1448 H', shortName: 'Idulfitri', type: 'nasional' },
  { date: '2027-03-26', name: 'Wafat Yesus Kristus', shortName: 'Wafat Yesus', type: 'nasional' },
  { date: '2027-03-28', name: 'Kebangkitan Yesus Kristus (Paskah)', shortName: 'Paskah', type: 'nasional' },
  { date: '2027-05-01', name: 'Hari Buruh Internasional', shortName: 'Hari Buruh', type: 'nasional' },
  { date: '2027-05-06', name: 'Kenaikan Yesus Kristus', shortName: 'Kenaikan Yesus', type: 'nasional' },
  { date: '2027-05-17', name: 'Hari Raya Iduladha 1448 H', shortName: 'Iduladha', type: 'nasional' },
  { date: '2027-05-20', name: 'Hari Raya Waisak 2571 BE', shortName: 'Waisak', type: 'nasional' },
  { date: '2027-06-01', name: 'Hari Lahir Pancasila', shortName: 'H. Pancasila', type: 'nasional' },
  { date: '2027-06-06', name: 'Tahun Baru Islam 1449 H', shortName: 'Tahun Baru Islam', type: 'nasional' },
  { date: '2027-08-15', name: 'Maulid Nabi Muhammad SAW 1449 H', shortName: 'Maulid Nabi', type: 'nasional' },
  { date: '2027-08-17', name: 'Proklamasi Kemerdekaan Republik Indonesia', shortName: 'HUT RI', type: 'nasional' },
  { date: '2027-12-25', name: 'Kelahiran Yesus Kristus (Natal)', shortName: 'Natal', type: 'nasional' },
  { date: '2027-12-26', name: 'Isra Mikraj Nabi Muhammad SAW 1449 H', shortName: 'Isra Mikraj', type: 'nasional' },

  // ===================== 2027 — CUTI BERSAMA (8 HARI) =====================
  { date: '2027-02-05', name: 'Cuti Bersama Tahun Baru Imlek 2578 Kongzili', shortName: 'CB Imlek', type: 'cuti_bersama' },
  { date: '2027-03-09', name: 'Cuti Bersama Hari Raya Idulfitri 1448 H', shortName: 'CB Idulfitri', type: 'cuti_bersama' },
  { date: '2027-03-12', name: 'Cuti Bersama Hari Raya Idulfitri 1448 H', shortName: 'CB Idulfitri', type: 'cuti_bersama' },
  { date: '2027-03-15', name: 'Cuti Bersama Hari Raya Idulfitri 1448 H', shortName: 'CB Idulfitri', type: 'cuti_bersama' },
  { date: '2027-03-25', name: 'Cuti Bersama Wafat Yesus Kristus', shortName: 'CB Wafat Yesus', type: 'cuti_bersama' },
  { date: '2027-05-18', name: 'Cuti Bersama Hari Raya Iduladha 1448 H', shortName: 'CB Iduladha', type: 'cuti_bersama' },
  { date: '2027-05-19', name: 'Cuti Bersama Hari Raya Waisak 2571 BE', shortName: 'CB Waisak', type: 'cuti_bersama' },
  { date: '2027-12-24', name: 'Cuti Bersama Kelahiran Yesus Kristus (Natal)', shortName: 'CB Natal', type: 'cuti_bersama' },
];

const HOLIDAY_MAP = new Map<string, IndonesiaHoliday>();
for (const h of INDONESIA_HOLIDAYS_2026_2027) {
  HOLIDAY_MAP.set(h.date, h);
}

const FIXED_HOLIDAYS: Array<{ mmdd: string; name: string; shortName: string }> = [
  { mmdd: '01-01', name: 'Tahun Baru Masehi', shortName: 'Tahun Baru' },
  { mmdd: '05-01', name: 'Hari Buruh Internasional', shortName: 'Hari Buruh' },
  { mmdd: '06-01', name: 'Hari Lahir Pancasila', shortName: 'H. Pancasila' },
  { mmdd: '08-17', name: 'Proklamasi Kemerdekaan Republik Indonesia', shortName: 'HUT RI' },
  { mmdd: '12-25', name: 'Kelahiran Yesus Kristus (Natal)', shortName: 'Natal' },
];

/**
 * Mengambil data hari libur nasional atau cuti bersama pada tanggal ISO (YYYY-MM-DD).
 * Untuk tahun di luar 2026–2027, menampilkan tanggal merah tetap nasional.
 */
export function getIndonesiaHoliday(isoDate: string | null | undefined): IndonesiaHoliday | null {
  if (!isoDate || isoDate.length < 10) return null;
  const exact = HOLIDAY_MAP.get(isoDate);
  if (exact) return exact;

  const year = Number(isoDate.slice(0, 4));
  if (year === 2026 || year === 2027) return null;

  const mmdd = isoDate.slice(5, 10);
  const fixed = FIXED_HOLIDAYS.find((f) => f.mmdd === mmdd);
  if (!fixed) return null;
  return {
    date: isoDate,
    name: fixed.name,
    shortName: fixed.shortName,
    type: 'nasional',
  };
}

/**
 * Mengembalikan seluruh hari libur nasional & cuti bersama dalam bulan tertentu.
 */
export function getIndonesiaHolidaysForMonth(year: number, monthIdx: number): IndonesiaHoliday[] {
  const prefix = `${year}-${String(monthIdx + 1).padStart(2, '0')}-`;
  if (year === 2026 || year === 2027) {
    return INDONESIA_HOLIDAYS_2026_2027.filter((h) => h.date.startsWith(prefix)).sort((a, b) =>
      a.date.localeCompare(b.date)
    );
  }
  const mm = String(monthIdx + 1).padStart(2, '0');
  return FIXED_HOLIDAYS.filter((f) => f.mmdd.startsWith(`${mm}-`)).map((f) => ({
    date: `${year}-${f.mmdd}`,
    name: f.name,
    shortName: f.shortName,
    type: 'nasional' as const,
  }));
}

/**
 * Mengecek apakah tanggal ISO jatuh pada hari Minggu.
 */
export function isSundayIso(isoDate: string | null | undefined): boolean {
  if (!isoDate) return false;
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return false;
  return new Date(y, m - 1, d).getDay() === 0;
}
