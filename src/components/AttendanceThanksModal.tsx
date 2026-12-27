import React, { useEffect } from 'react';
import { CheckCircle2, Clock, Sparkles, X } from 'lucide-react';

export interface AttendanceThanksData {
  studentName: string;
  courseName: string;
  timeStr: string;
  label: string;
  isLate: boolean;
  methodLabel?: string;
}

interface AttendanceThanksModalProps {
  data: AttendanceThanksData | null;
  onClose: () => void;
}

const CONFETTI_PIECES = [
  { tx: '-115px', ty: '-120px', color: '#D4B04C', delay: '0.05s', size: 'w-2.5 h-2.5', shape: 'rounded-full' },
  { tx: '115px', ty: '-125px', color: '#10B981', delay: '0.08s', size: 'w-2.5 h-2.5', shape: 'rounded-full' },
  { tx: '-135px', ty: '-40px', color: '#0F2342', delay: '0.12s', size: 'w-3 h-1.5', shape: 'rounded-sm' },
  { tx: '138px', ty: '-35px', color: '#D4B04C', delay: '0.14s', size: 'w-3 h-1.5', shape: 'rounded-sm' },
  { tx: '-80px', ty: '-145px', color: '#34D399', delay: '0.02s', size: 'w-2 h-3', shape: 'rounded-sm' },
  { tx: '78px', ty: '-148px', color: '#FBBF24', delay: '0.06s', size: 'w-2 h-3', shape: 'rounded-sm' },
  { tx: '-95px', ty: '25px', color: '#10B981', delay: '0.15s', size: 'w-2 h-2', shape: 'rounded-full' },
  { tx: '98px', ty: '20px', color: '#60A5FA', delay: '0.11s', size: 'w-2 h-2', shape: 'rounded-full' },
  { tx: '-40px', ty: '-160px', color: '#0F2342', delay: '0.09s', size: 'w-2.5 h-2.5', shape: 'rounded-sm' },
  { tx: '38px', ty: '-156px', color: '#10B981', delay: '0.13s', size: 'w-2.5 h-2.5', shape: 'rounded-full' },
  { tx: '-120px', ty: '-85px', color: '#F59E0B', delay: '0.04s', size: 'w-2 h-2', shape: 'rounded-full' },
  { tx: '122px', ty: '-80px', color: '#0F2342', delay: '0.07s', size: 'w-2.5 h-1.5', shape: 'rounded-sm' },
];

export const AttendanceThanksModal: React.FC<AttendanceThanksModalProps> = ({
  data,
  onClose,
}) => {
  useEffect(() => {
    if (!data) return;
    const timer = window.setTimeout(() => {
      onClose();
    }, 5200);
    return () => window.clearTimeout(timer);
  }, [data, onClose]);

  if (!data) return null;

  return (
    <div
      className="fixed inset-0 z-[80] bg-slate-950/60 backdrop-blur-[3px] flex items-center justify-center p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Terima kasih telah melakukan absensi"
    >
      <div
        className="relative w-full max-w-sm bg-white dark:bg-[#0F1A2E] rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden animate-thanks-pop"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup"
          className="absolute top-3 right-3 z-10 p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Top celebratory header */}
        <div className="pt-8 pb-5 px-6 text-center relative overflow-hidden">
          {/* Confetti burst */}
          <div className="pointer-events-none absolute left-1/2 top-16">
            {CONFETTI_PIECES.map((p, i) => (
              <span
                key={i}
                className={`absolute ${p.size} ${p.shape} animate-confetti-piece`}
                style={{
                  backgroundColor: p.color,
                  animationDelay: p.delay,
                  ['--tx' as string]: p.tx,
                  ['--ty' as string]: p.ty,
                }}
              />
            ))}
          </div>

          {/* Animated SVG checkmark with pulsing ring */}
          <div className="relative w-20 h-20 mx-auto mb-4">
            <span
              className={`absolute inset-0 rounded-full animate-thanks-pulse ${
                data.isLate ? 'bg-amber-400/35' : 'bg-emerald-400/35'
              }`}
            />
            <svg viewBox="0 0 52 52" className="w-20 h-20 relative z-10" aria-hidden="true">
              <circle
                cx="26"
                cy="26"
                r="24"
                fill="none"
                stroke={data.isLate ? '#F59E0B' : '#10B981'}
                strokeWidth="3.5"
                className="animate-thanks-circle"
              />
              <path
                fill="none"
                stroke={data.isLate ? '#D97706' : '#059669'}
                strokeWidth="4"
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M14.5 27.5l7.2 7.2 15.8-16.2"
                className="animate-thanks-check"
              />
            </svg>
          </div>

          <p className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-[#9F7C1F] dark:text-[#D4B04C] mb-1">
            <Sparkles className="w-3.5 h-3.5" />
            Absensi Berhasil Tercatat
          </p>
          <h2 className="text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            Terima Kasih!
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-1.5 leading-relaxed">
            Kehadiran <strong className="text-slate-900 dark:text-white">{data.studentName}</strong> sudah tersimpan otomatis di rekap absensi kelas.
          </p>
        </div>

        {/* Summary pill */}
        <div className="mx-6 mb-5 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-2 text-xs">
          <div className="flex items-start justify-between gap-2">
            <span className="text-slate-500 dark:text-slate-400">Mata Kuliah</span>
            <span className="font-bold text-slate-900 dark:text-white text-right">
              {data.courseName}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-500 dark:text-slate-400">Waktu Absen</span>
            <span className="font-mono font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-slate-400" />
              {data.timeStr} WIB
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-200/80 dark:border-slate-800">
            <span className="text-slate-500 dark:text-slate-400">Status</span>
            <span
              className={`inline-flex items-center gap-1 font-bold ${
                data.isLate
                  ? 'text-amber-700 dark:text-amber-400'
                  : 'text-emerald-700 dark:text-emerald-400'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              {data.label}
            </span>
          </div>
          {data.methodLabel && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 dark:text-slate-400">Metode</span>
              <span className="font-medium text-slate-700 dark:text-slate-300">
                {data.methodLabel}
              </span>
            </div>
          )}
        </div>

        <div className="px-6 pb-5">
          <button
            type="button"
            onClick={onClose}
            className="w-full py-2.5 rounded-xl bg-[#0F2342] hover:bg-[#16315A] text-white text-sm font-bold transition-colors"
          >
            Selesai &amp; Semangat Kuliah!
          </button>
        </div>

        {/* Auto-close progress bar */}
        <div className="h-1 w-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
          <div
            className={`h-full animate-thanks-bar ${
              data.isLate ? 'bg-amber-500' : 'bg-emerald-500'
            }`}
          />
        </div>
      </div>
    </div>
  );
};
