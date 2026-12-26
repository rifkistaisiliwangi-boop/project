import React, { useEffect, useState } from 'react';
import { Clock, MapPin } from 'lucide-react';
import {
  getAllMeetingsForDate,
  getBandungNow,
  isTimeSlotActive,
  isTimeSlotUpcoming,
  type BandungNow,
} from '../lib/bandungTime';
import type { ScheduleItem } from '../types/campus';

interface BandungClockProps {
  schedules?: ScheduleItem[];
  compact?: boolean;
}

export const BandungClock: React.FC<BandungClockProps> = ({
  schedules = [],
  compact = false,
}) => {
  const [now, setNow] = useState<BandungNow>(() => getBandungNow());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(getBandungNow());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const todayMeetings = getAllMeetingsForDate(now.dateIso, schedules).filter(
    (m) => m.kind === 'kuliah'
  );
  const activeClass = todayMeetings.find((m) =>
    isTimeSlotActive(m.startTime, m.endTime, now.minutesOfDay)
  );
  const nextClass = !activeClass
    ? todayMeetings.find((m) => isTimeSlotUpcoming(m.startTime, now.minutesOfDay))
    : undefined;

  if (compact) {
    return (
      <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#0F2342] text-white text-xs">
        <Clock className="w-3.5 h-3.5 text-[#D4B04C] shrink-0" />
        <span className="font-mono font-bold tabular-nums">{now.timeWithSec}</span>
        <span className="text-[#D4B04C] font-semibold">WIB</span>
        <span className="hidden sm:inline text-slate-300">
          · {now.dayName}, {now.dateLabel}
        </span>
      </div>
    );
  }

  return (
    <div className="bg-[#0F2342] text-white rounded-xl p-4 sm:p-5 border border-[#1B3864] flex flex-col md:flex-row md:items-center justify-between gap-4">
      <div className="flex items-center gap-3.5">
        <div className="w-11 h-11 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center shrink-0">
          <Clock className="w-5 h-5 text-[#D4B04C]" />
        </div>
        <div>
          <p className="text-[11px] font-medium text-[#D4B04C] flex items-center gap-1">
            <MapPin className="w-3 h-3" />
            Waktu Daerah Bandung (WIB · UTC+7)
          </p>
          <p className="text-2xl sm:text-3xl font-bold font-mono tabular-nums tracking-tight leading-tight">
            {now.timeWithSec}{' '}
            <span className="text-sm font-semibold text-slate-300">WIB</span>
          </p>
          <p className="text-xs text-slate-300 mt-0.5">
            {now.dayName}, {now.dateLabel} · Minggu{' '}
            <strong className="text-white capitalize">{now.weekParity}</strong>
          </p>
        </div>
      </div>

      <div className="md:text-right border-t md:border-t-0 md:border-l border-white/15 pt-3 md:pt-0 md:pl-5 min-w-0">
        {activeClass ? (
          <div>
            <p className="text-[11px] font-semibold text-emerald-300">
              Sedang Berlangsung Sekarang
            </p>
            <p className="text-sm font-bold text-white truncate">
              {activeClass.courseName}
            </p>
            <p className="text-xs text-slate-300 truncate">
              {activeClass.startTime}–{activeClass.endTime} WIB · Ruang {activeClass.room || 'A-4'}
              {activeClass.lecturerName ? ` · ${activeClass.lecturerName}` : ''}
            </p>
          </div>
        ) : nextClass ? (
          <div>
            <p className="text-[11px] font-semibold text-[#D4B04C]">
              Mata Kuliah Berikutnya Hari Ini
            </p>
            <p className="text-sm font-bold text-white truncate">
              {nextClass.courseName}
            </p>
            <p className="text-xs text-slate-300 truncate">
              {nextClass.startTime}–{nextClass.endTime} WIB · Ruang {nextClass.room || 'A-4'}
              {nextClass.lecturerName ? ` · ${nextClass.lecturerName}` : ''}
            </p>
          </div>
        ) : (
          <div>
            <p className="text-[11px] font-semibold text-slate-300">
              Status Jadwal Hari Ini ({now.dayName})
            </p>
            <p className="text-sm font-semibold text-white">
              {todayMeetings.length > 0
                ? 'Seluruh jadwal kuliah hari ini telah selesai'
                : 'Tidak ada jadwal kuliah Semester I Kelas B hari ini'}
            </p>
            <p className="text-xs text-slate-300 mt-0.5">
              Perkuliahan resmi: Jum&apos;at &amp; Sabtu (13.00–18.00 WIB · Ruang A-4)
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
