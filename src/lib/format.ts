import { MONTH_NAMES_ID } from '../types/campus';

export function formatRupiah(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatDateId(dateStr?: string): string {
  if (!dateStr) return '-';
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  const year = Number(parts[0]);
  const monthIdx = Number(parts[1]) - 1;
  const day = Number(parts[2]);
  if (!year || monthIdx < 0 || monthIdx > 11 || !day) return dateStr;
  return `${day} ${MONTH_NAMES_ID[monthIdx]} ${year}`;
}

export function formatTimestampId(ts: unknown): string {
  if (!ts) return '-';
  try {
    if (typeof ts === 'object' && ts !== null && 'toDate' in ts && typeof (ts as { toDate: () => Date }).toDate === 'function') {
      const d = (ts as { toDate: () => Date }).toDate();
      return d.toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    }
    if (ts instanceof Date) {
      return ts.toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });
    }
  } catch {
    return '-';
  }
  return '-';
}

export function getDayNameId(dateStr: string): string {
  const days = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return '';
  return days[d.getDay()];
}

export function computeLetterGrade(finalScore: number): string {
  if (finalScore >= 85) return 'A';
  if (finalScore >= 80) return 'A-';
  if (finalScore >= 75) return 'B+';
  if (finalScore >= 70) return 'B';
  if (finalScore >= 65) return 'B-';
  if (finalScore >= 60) return 'C+';
  if (finalScore >= 55) return 'C';
  if (finalScore >= 40) return 'D';
  return 'E';
}

export function computeFinalScore(task: number, uts: number, uas: number): number {
  return Math.round((task * 0.3 + uts * 0.3 + uas * 0.4) * 10) / 10;
}

export function sanitizeUrl(url?: string): string | undefined {
  if (!url) return undefined;
  const trimmed = url.trim();
  if (!trimmed) return undefined;
  if (trimmed.startsWith('/')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return trimmed;
    }
  } catch {
    return undefined;
  }
  return undefined;
}

export function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120);
}

export function generateReceiptNo(prefix = 'KWT-STAI'): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const rand = Math.random().toString(36).slice(2, 7).toUpperCase();
  return `${prefix}-${y}${m}-${rand}`;
}

export function getPeriodLabel(periodKey: string): string {
  const [y, m] = periodKey.split('-');
  const monthIdx = Number(m) - 1;
  if (!y || monthIdx < 0 || monthIdx > 11) return periodKey;
  return `${MONTH_NAMES_ID[monthIdx]} ${y}`;
}

export function buildYearPeriods(year: number): { key: string; label: string; dueDate: string }[] {
  return MONTH_NAMES_ID.map((month, idx) => {
    const m = String(idx + 1).padStart(2, '0');
    return {
      key: `${year}-${m}`,
      label: `${month} ${year}`,
      dueDate: `${year}-${m}-10`,
    };
  });
}

export function todayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getInitials(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((n) => n[0]?.toUpperCase() ?? '')
    .join('');
}

export function statusLabelId(status: string): string {
  const map: Record<string, string> = {
    belum_bayar: 'Belum Bayar',
    menunggu_verifikasi: 'Menunggu Verifikasi',
    menunggu_persetujuan: 'Menunggu Persetujuan',
    disetujui: 'Disetujui',
    lunas: 'Lunas',
    ditolak: 'Ditolak',
    terlambat: 'Terlambat',
    perlu_perbaikan: 'Perlu Perbaikan Data',
    belum_dikerjakan: 'Belum Dikerjakan',
    sedang_dikerjakan: 'Sedang Dikerjakan',
    sudah_dikumpulkan: 'Sudah Dikumpulkan',
    sedang_diperiksa: 'Sedang Diperiksa',
    sudah_dinilai: 'Sudah Dinilai',
    perlu_revisi: 'Perlu Revisi',
    terjadwal: 'Terjadwal',
    berlangsung: 'Berlangsung',
    selesai: 'Selesai',
    dibatalkan: 'Dibatalkan',
    dijadwalkan_ulang: 'Dijadwalkan Ulang',
    active: 'Aktif',
    pending: 'Menunggu',
    inactive: 'Nonaktif',
  };
  return map[status] ?? status;
}

export function roleLabelId(role: string, adminType?: string): string {
  if (role === 'SUPER_ADMIN') return 'Super Admin / Owner';
  if (role === 'ADMIN') return adminType ? `Admin (${adminType})` : 'Admin';
  if (role === 'DOSEN') return 'Dosen';
  return 'Mahasiswa';
}

export function toWhatsAppUrl(rawPhone?: string, message?: string): string | null {
  if (!rawPhone) return null;
  const digits = rawPhone.replace(/\D/g, '');
  if (!digits || digits.length < 8) return null;
  let normalized = digits;
  if (normalized.startsWith('0')) {
    normalized = `62${normalized.slice(1)}`;
  } else if (!normalized.startsWith('62')) {
    normalized = `62${normalized}`;
  }
  const base = `https://wa.me/${normalized}`;
  return message ? `${base}?text=${encodeURIComponent(message)}` : base;
}

