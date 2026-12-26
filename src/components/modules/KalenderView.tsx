import React, { useMemo, useState } from 'react';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  Presentation,
  Sparkles,
} from 'lucide-react';
import {
  MONTH_NAMES_ID,
  type PresentationItem,
  type ScheduleItem,
} from '../../types/campus';
import { formatDateId, getDayNameId } from '../../lib/format';
import {
  getAllMeetingsForDate,
  getBandungNow,
  getWeekParityForIso,
  mergeSchedulesWithOfficial,
} from '../../lib/bandungTime';
import {
  INDONESIA_HOLIDAYS_2026_2027,
  getIndonesiaHoliday,
  getIndonesiaHolidaysForMonth,
  isSundayIso,
  type IndonesiaHoliday,
} from '../../lib/indonesiaHolidays';
import { BandungClock } from '../BandungClock';

interface KalenderViewProps {
  schedules: ScheduleItem[];
  presentations: PresentationItem[];
}

export const KalenderView: React.FC<KalenderViewProps> = ({
  schedules,
  presentations,
}) => {
  const bandungNow = useMemo(() => getBandungNow(), []);
  const initParts = bandungNow.dateIso.split('-').map(Number);

  const [subTab, setSubTab] = useState<'bulanan' | 'tahunan'>('bulanan');
  const [calYear, setCalYear] = useState<number>(initParts[0] || 2026);
  const [calMonth, setCalMonth] = useState<number>((initParts[1] || 1) - 1);
  const [selectedDate, setSelectedDate] = useState<string>(bandungNow.dateIso);

  const [annualYear, setAnnualYear] = useState<number>(
    initParts[0] === 2027 ? 2027 : 2026
  );
  const [holidayFilter, setHolidayFilter] = useState<'semua' | 'nasional' | 'cuti_bersama'>('semua');

  const mergedSchedules = useMemo(
    () => mergeSchedulesWithOfficial(schedules),
    [schedules]
  );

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

  const selectedHoliday = getIndonesiaHoliday(selectedDate);
  const selectedSchedules = useMemo(
    () => getAllMeetingsForDate(selectedDate, mergedSchedules),
    [selectedDate, mergedSchedules]
  );
  const selectedPresentations = useMemo(
    () => presentations.filter((p) => p.date === selectedDate),
    [selectedDate, presentations]
  );

  const annualHolidays = useMemo<IndonesiaHoliday[]>(() => {
    const prefix = `${annualYear}-`;
    return INDONESIA_HOLIDAYS_2026_2027
      .filter((h) => h.date.startsWith(prefix))
      .filter((h) => (holidayFilter === 'semua' ? true : h.type === holidayFilter))
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [annualYear, holidayFilter]);

  const annualSummary = useMemo(() => {
    const prefix = `${annualYear}-`;
    const allInYear = INDONESIA_HOLIDAYS_2026_2027.filter((h) => h.date.startsWith(prefix));
    const nasional = allInYear.filter((h) => h.type === 'nasional').length;
    const cuti = allInYear.filter((h) => h.type === 'cuti_bersama').length;
    return { nasional, cuti, total: allInYear.length };
  }, [annualYear]);

  const jumpToDate = (iso: string) => {
    const [y, m] = iso.split('-').map(Number);
    if (y && m) {
      setCalYear(y);
      setCalMonth(m - 1);
      setSelectedDate(iso);
      setSubTab('bulanan');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div>
          <p className="text-xs font-semibold text-[#9F7C1F] dark:text-[#D4B04C] mb-1">
            SKB 3 Menteri RI · Jadwal Akademik STAI Siliwangi Bandung
          </p>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            Kalender Indonesia &amp; Akademik
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Hari Libur Nasional, Cuti Bersama, jadwal kuliah Semester I Kelas B, agenda UTS/UAS, dan presentasi kelompok.
          </p>
        </div>

        <div className="flex gap-1 p-1 bg-slate-200/70 dark:bg-slate-800/70 rounded-lg self-start sm:self-auto">
          <button
            onClick={() => setSubTab('bulanan')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap transition-colors ${
              subTab === 'bulanan'
                ? 'bg-white dark:bg-[#0F1A2E] text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Kalender Bulanan
          </button>
          <button
            onClick={() => setSubTab('tahunan')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap transition-colors ${
              subTab === 'tahunan'
                ? 'bg-white dark:bg-[#0F1A2E] text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Libur Nasional Tahunan
          </button>
        </div>
      </div>

      {/* Live Bandung Clock (WIB) */}
      <BandungClock schedules={mergedSchedules} />

      {subTab === 'bulanan' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <CalendarIcon className="w-5 h-5 text-[#B8922E]" />
                  {MONTH_NAMES_ID[calMonth]} {calYear}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Klik tanggal untuk melihat detail libur nasional, mata kuliah &amp; dosen, serta presentasi.
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => {
                    const p = bandungNow.dateIso.split('-').map(Number);
                    setCalYear(p[0]);
                    setCalMonth(p[1] - 1);
                    setSelectedDate(bandungNow.dateIso);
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

            {/* Legenda warna */}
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
                <span className="w-2.5 h-2.5 rounded-sm bg-emerald-600 inline-block" />
                Presentasi
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm border border-emerald-500 bg-emerald-100 dark:bg-emerald-900/40 inline-block" />
                Hari Ini (WIB)
              </span>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center text-xs font-medium mb-2">
              {['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'].map((d, i) => (
                <div
                  key={d}
                  className={`py-1 ${
                    i === 0 ? 'text-red-600 dark:text-red-400 font-semibold' : 'text-slate-500'
                  }`}
                >
                  {d}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1">
              {monthCells.map((cell, idx) => {
                const daySchedules = cell.iso
                  ? getAllMeetingsForDate(cell.iso, mergedSchedules)
                  : [];
                const dayPresentations = cell.iso
                  ? presentations.filter((p) => p.date === cell.iso)
                  : [];
                const holiday = getIndonesiaHoliday(cell.iso);
                const isSunday = isSundayIso(cell.iso);
                const isNationalHoliday = holiday?.type === 'nasional';
                const isCutiBersama = holiday?.type === 'cuti_bersama';
                const isToday = cell.iso === bandungNow.dateIso;
                const isSelected = cell.iso === selectedDate;
                return (
                  <button
                    type="button"
                    key={idx}
                    disabled={!cell.iso}
                    onClick={() => cell.iso && setSelectedDate(cell.iso)}
                    className={`min-h-[82px] sm:min-h-[98px] p-1.5 rounded-lg border text-left transition-colors ${
                      !cell.day
                        ? 'border-transparent cursor-default'
                        : isSelected
                        ? 'border-[#0F2342] dark:border-[#D4B04C] bg-blue-50/70 dark:bg-slate-800/80 ring-1 ring-[#0F2342]/20 dark:ring-[#D4B04C]/30'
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
                          {daySchedules.length > 0 && cell.iso && (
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
                          {daySchedules.slice(0, holiday ? 1 : 2).map((ev) => (
                            <div
                              key={ev.id}
                              className="text-[9px] leading-tight px-1.5 py-0.5 rounded bg-[#0F2342] text-white truncate"
                              title={`${ev.courseName} (${ev.startTime || ''} WIB)`}
                            >
                              {ev.courseName}
                            </div>
                          ))}
                          {dayPresentations.slice(0, 1).map((pr) => (
                            <div
                              key={pr.id}
                              className="text-[9px] leading-tight px-1.5 py-0.5 rounded bg-emerald-600 text-white truncate"
                              title={`Presentasi: ${pr.groupName}`}
                            >
                              {pr.groupName}
                            </div>
                          ))}
                          {daySchedules.length + dayPresentations.length > (holiday ? 2 : 3) && (
                            <p className="text-[9px] font-medium text-slate-500 dark:text-slate-400 px-1">
                              +{daySchedules.length + dayPresentations.length - (holiday ? 2 : 3)} lainnya
                            </p>
                          )}
                        </div>
                      </>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Daftar Libur Bulan Ini */}
            <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800">
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  Hari Libur Nasional &amp; Cuti Bersama — {MONTH_NAMES_ID[calMonth]} {calYear}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    if (calYear === 2026 || calYear === 2027) setAnnualYear(calYear);
                    setSubTab('tahunan');
                  }}
                  className="text-[11px] font-semibold text-blue-700 dark:text-blue-400 hover:underline"
                >
                  Lihat Setahun Penuh
                </button>
              </div>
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
                      onClick={() => setSelectedDate(h.date)}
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

          {/* Detail Tanggal Terpilih */}
          <div className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Detail Tanggal — {getDayNameId(selectedDate)}, {formatDateId(selectedDate)}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 capitalize">
                  Minggu {getWeekParityForIso(selectedDate)} · Waktu Daerah Bandung (WIB)
                </p>
              </div>
              <span className="text-xs font-mono font-semibold tabular-nums text-[#0F2342] dark:text-[#D4B04C]">
                {selectedSchedules.length} Agenda · {selectedPresentations.length} Presentasi
              </span>
            </div>

            {selectedHoliday && (
              <div
                className={`p-3.5 rounded-lg border text-xs flex items-start gap-2.5 ${
                  selectedHoliday.type === 'nasional'
                    ? 'bg-red-50 dark:bg-red-950/35 border-red-200 dark:border-red-900 text-red-800 dark:text-red-300'
                    : 'bg-amber-50 dark:bg-amber-950/35 border-amber-200 dark:border-amber-900 text-amber-800 dark:text-amber-300'
                }`}
              >
                <Sparkles className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold">
                    {selectedHoliday.type === 'nasional'
                      ? 'Hari Libur Nasional Indonesia'
                      : 'Cuti Bersama Nasional'}
                  </p>
                  <p className="mt-0.5">{selectedHoliday.name}</p>
                </div>
              </div>
            )}

            {selectedSchedules.length === 0 && selectedPresentations.length === 0 && !selectedHoliday ? (
              <p className="text-sm text-slate-500 dark:text-slate-400 py-4 text-center">
                Tidak ada jadwal kuliah, agenda kampus, atau libur nasional pada tanggal ini.
              </p>
            ) : (
              <div className="space-y-4">
                {selectedSchedules.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      Jadwal Kuliah &amp; Agenda Kampus
                    </p>
                    <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-100 dark:border-slate-800 rounded-lg px-3">
                      {selectedSchedules.map((item) => (
                        <div key={item.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div>
                            <p className="text-sm font-bold text-slate-900 dark:text-white">
                              {item.courseName}
                            </p>
                            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                              Dosen: <strong>{item.lecturerName || '-'}</strong> · {item.kind.toUpperCase()}
                            </p>
                          </div>
                          <p className="text-xs font-mono tabular-nums text-[#0F2342] dark:text-[#D4B04C] inline-flex items-center gap-1 shrink-0">
                            <Clock className="w-3.5 h-3.5" />
                            {item.startTime || '-'}–{item.endTime || '-'} WIB · Ruang {item.room || 'A-4'}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {selectedPresentations.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-bold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                      <Presentation className="w-3.5 h-3.5" />
                      Jadwal Presentasi Kelompok
                    </p>
                    <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-emerald-200/70 dark:border-emerald-900/50 rounded-lg px-3">
                      {selectedPresentations.map((pr) => (
                        <div key={pr.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div>
                            <p className="text-sm font-bold text-slate-900 dark:text-white">
                              {pr.groupName} — {pr.courseName}
                            </p>
                            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                              Penguji: {pr.examinerName || '-'} · Kelas {pr.className || '-'}
                            </p>
                          </div>
                          <p className="text-xs font-mono tabular-nums text-emerald-700 dark:text-emerald-400 shrink-0">
                            {pr.startTime}–{pr.endTime} WIB · {pr.room || '-'}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {subTab === 'tahunan' && (
        <div className="space-y-4">
          {/* Tahun & Filter */}
          <div className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              {[2026, 2027].map((yr) => (
                <button
                  key={yr}
                  onClick={() => setAnnualYear(yr)}
                  className={`px-4 py-2 rounded-lg text-sm font-bold transition-colors ${
                    annualYear === yr
                      ? 'bg-[#0F2342] text-white'
                      : 'border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  Tahun {yr}
                </button>
              ))}
            </div>
            <div className="flex gap-1 p-1 bg-slate-200/70 dark:bg-slate-800/70 rounded-lg">
              {(
                [
                  { id: 'semua', label: 'Semua' },
                  { id: 'nasional', label: 'Libur Nasional' },
                  { id: 'cuti_bersama', label: 'Cuti Bersama' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  onClick={() => setHolidayFilter(f.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                    holidayFilter === f.id
                      ? 'bg-white dark:bg-[#0F1A2E] text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {/* KPI Strip */}
          <div className="grid grid-cols-3 gap-3">
            <div className="bg-red-50/70 dark:bg-red-950/25 border border-red-200 dark:border-red-900/60 rounded-xl p-4">
              <p className="text-xs text-red-700 dark:text-red-400 font-medium">Libur Nasional</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-red-800 dark:text-red-300 mt-1">
                {annualSummary.nasional}
              </p>
            </div>
            <div className="bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-900/60 rounded-xl p-4">
              <p className="text-xs text-amber-800 dark:text-amber-300 font-medium">Cuti Bersama</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-amber-900 dark:text-amber-200 mt-1">
                {annualSummary.cuti}
              </p>
            </div>
            <div className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">Total {annualYear}</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
                {annualSummary.total}
              </p>
            </div>
          </div>

          {/* Tabel Daftar Hari Libur */}
          <div className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 text-left text-xs text-slate-500">
                    <th className="py-3 px-4 font-medium">Tanggal</th>
                    <th className="py-3 px-4 font-medium">Hari</th>
                    <th className="py-3 px-4 font-medium">Peringatan / Keterangan</th>
                    <th className="py-3 px-4 font-medium text-right">Jenis</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {annualHolidays.map((h) => (
                    <tr
                      key={h.date}
                      onClick={() => jumpToDate(h.date)}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer transition-colors"
                    >
                      <td className="py-3 px-4 font-mono text-xs font-semibold tabular-nums whitespace-nowrap text-slate-900 dark:text-white">
                        {formatDateId(h.date)}
                      </td>
                      <td className="py-3 px-4 text-xs whitespace-nowrap text-slate-600 dark:text-slate-300">
                        {getDayNameId(h.date)}
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-900 dark:text-white">
                        {h.name}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <span
                          className={`inline-block px-2 py-0.5 rounded text-[11px] font-semibold ${
                            h.type === 'nasional'
                              ? 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300'
                              : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                          }`}
                        >
                          {h.type === 'nasional' ? 'Libur Nasional' : 'Cuti Bersama'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="px-4 py-3 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
              Sumber: SKB 3 Menteri RI (Menteri Agama, Menteri Ketenagakerjaan, &amp; Menteri PANRB). Klik baris untuk membuka tanggal di Kalender Bulanan.
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
