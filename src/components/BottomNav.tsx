import React, { useState } from 'react';
import {
  Award,
  Bell,
  BookOpen,
  Calendar,
  CalendarDays,
  CircleDashed,
  ClipboardList,
  Database,
  Download,
  Gamepad2,
  Home,
  LayoutGrid,
  LogOut,
  Megaphone,
  MessageSquare,
  Moon,
  Music2,
  ScanFace,
  ShieldCheck,
  Sun,
  UserCircle2,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {
  CAMPUS_ASSETS,
  type NavTab,
  type UserProfile,
  type UserRole,
} from '../types/campus';
import { roleLabelId } from '../lib/format';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface BottomNavProps {
  profile: UserProfile;
  effectiveRole: UserRole;
  activeTab: NavTab;
  unreadCount: number;
  darkMode: boolean;
  onSelectTab: (tab: NavTab) => void;
  onToggleTheme: () => void;
  onSignOut: () => void;
  onOpenInstall?: () => void;
}

interface MenuCardItem {
  id: NavTab;
  label: string;
  desc: string;
  icon: React.FC<{ className?: string }>;
  badge?: number;
}

export const BottomNav: React.FC<BottomNavProps> = ({
  profile,
  effectiveRole,
  activeTab,
  unreadCount,
  darkMode,
  onSelectTab,
  onToggleTheme,
  onSignOut,
  onOpenInstall,
}) => {
  const [sheetOpen, setSheetOpen] = useState(false);
  const [logoError, setLogoError] = useState(false);
  const { isInstalled } = usePWAInstall();

  const isAdminRole = effectiveRole === 'SUPER_ADMIN' || effectiveRole === 'ADMIN';

  const primaryTabs: { id: NavTab; label: string; icon: React.FC<{ className?: string }> }[] = [
    { id: 'dashboard', label: 'Beranda', icon: Home },
    { id: 'jadwal', label: 'Jadwal', icon: CalendarDays },
    { id: 'connect', label: 'Connect', icon: MessageSquare },
    { id: 'status', label: 'Status', icon: CircleDashed },
  ];

  const isMenuRouteActive =
    !primaryTabs.some((t) => t.id === activeTab);

  const academicItems: MenuCardItem[] = [
    { id: 'kalender', label: 'Kalender', desc: 'Libur RI & kuliah', icon: Calendar },
    { id: 'absensi', label: 'Absensi', desc: 'Checklist & wajah', icon: ScanFace },
    { id: 'materi', label: 'Materi', desc: 'Modul kuliah', icon: BookOpen },
    { id: 'tugas', label: 'Tugas', desc: 'Kumpul & periksa', icon: ClipboardList },
    { id: 'nilai', label: 'Nilai', desc: 'Rekap & IP', icon: Award },
    { id: 'uang_kas', label: 'Uang Kas', desc: 'Tagihan & bayar', icon: Wallet },
    { id: 'info', label: 'Info Kampus', desc: 'Pengumuman resmi', icon: Megaphone },
    { id: 'organisasi', label: 'Organisasi Kelas', desc: 'Organigram & PJ MK', icon: Users },
    { id: 'musik', label: 'Musik Kampus', desc: 'Playlist & YT Music', icon: Music2 },
    { id: 'minigame', label: 'Mini Game', desc: '10 game siap main', icon: Gamepad2 },
    { id: 'notifikasi', label: 'Notifikasi', desc: 'Pemberitahuan', icon: Bell, badge: unreadCount },
    { id: 'profil', label: 'Profil', desc: 'Akun & pengaturan', icon: UserCircle2 },
  ];

  const adminItems: MenuCardItem[] = isAdminRole
    ? [
        { id: 'akademik_master', label: 'Data Akademik', desc: 'Prodi & MK', icon: Database },
        { id: 'manajemen_admin', label: 'Manajemen Admin', desc: 'Peran & approval', icon: ShieldCheck },
      ]
    : [];

  const handlePick = (tab: NavTab) => {
    onSelectTab(tab);
    setSheetOpen(false);
  };

  return (
    <>
      {/* Bottom Sheet: All Campus Features */}
      {sheetOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/55 backdrop-blur-[2px]"
          onClick={() => setSheetOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Semua Fitur Kampus"
        >
          <div
            className="w-full max-w-3xl bg-white dark:bg-[#0F1A2E] rounded-t-2xl border-t border-x border-slate-200 dark:border-slate-800 shadow-2xl max-h-[82vh] overflow-y-auto p-5 sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mb-4" />

            <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-3 min-w-0">
                {!logoError ? (
                  <img
                    src={CAMPUS_ASSETS.emblem}
                    alt="Logo STAI Siliwangi"
                    onError={() => setLogoError(true)}
                    className="w-10 h-10 rounded-lg object-contain bg-white p-0.5 border border-slate-200 dark:border-slate-700 shrink-0"
                  />
                ) : (
                  <div className="w-10 h-10 rounded-lg bg-[#0F2342] text-[#D4B04C] flex items-center justify-center font-bold text-sm shrink-0">
                    SS
                  </div>
                )}
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                    {profile.fullName}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {roleLabelId(effectiveRole, profile.adminType)}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setSheetOpen(false)}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Tutup menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-5">
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-3">
                Fitur Utama & Akademik
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {academicItems.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => handlePick(item.id)}
                      className={`relative flex flex-col items-center text-center gap-1.5 p-3.5 rounded-xl border transition-colors ${
                        active
                          ? 'bg-[#0F2342] border-[#0F2342] text-white'
                          : 'bg-slate-50/70 dark:bg-slate-900/40 border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                      }`}
                    >
                      <Icon className={`w-6 h-6 ${active ? 'text-[#D4B04C]' : 'text-[#0F2342] dark:text-[#D4B04C]'}`} />
                      <span className="text-xs font-semibold leading-tight">{item.label}</span>
                      <span className={`text-[10px] leading-tight ${active ? 'text-slate-200' : 'text-slate-500 dark:text-slate-400'}`}>
                        {item.desc}
                      </span>
                      {item.badge && item.badge > 0 ? (
                        <span className="absolute top-2 right-2 min-w-[18px] h-[18px] px-1 rounded-full bg-[#B8922E] text-white text-[10px] font-mono font-bold flex items-center justify-center tabular-nums">
                          {item.badge > 99 ? '99+' : item.badge}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </div>

            {adminItems.length > 0 && (
              <div className="mt-5">
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-3">
                  Administrasi Kampus
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {adminItems.map((item) => {
                    const Icon = item.icon;
                    const active = activeTab === item.id;
                    return (
                      <button
                        key={item.id}
                        onClick={() => handlePick(item.id)}
                        className={`flex flex-col items-center text-center gap-1.5 p-3.5 rounded-xl border transition-colors ${
                          active
                            ? 'bg-[#0F2342] border-[#0F2342] text-white'
                            : 'bg-slate-50/70 dark:bg-slate-900/40 border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                        }`}
                      >
                        <Icon className={`w-6 h-6 ${active ? 'text-[#D4B04C]' : 'text-[#0F2342] dark:text-[#D4B04C]'}`} />
                        <span className="text-xs font-semibold leading-tight">{item.label}</span>
                        <span className={`text-[10px] leading-tight ${active ? 'text-slate-200' : 'text-slate-500 dark:text-slate-400'}`}>
                          {item.desc}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {onOpenInstall && !isInstalled && (
              <div className="mt-5">
                <button
                  type="button"
                  onClick={() => {
                    setSheetOpen(false);
                    onOpenInstall();
                  }}
                  className="w-full p-3.5 rounded-xl bg-gradient-to-r from-[#0F2342] to-[#16315A] hover:from-[#16315A] hover:to-[#1d3f73] text-white flex items-center justify-between gap-3 shadow-sm transition-all text-left"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-lg bg-[#D4B04C]/20 border border-[#D4B04C]/40 flex items-center justify-center shrink-0">
                      <Download className="w-5 h-5 text-[#D4B04C]" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold leading-tight truncate">
                        Download Aplikasi
                      </p>
                      <p className="text-[11px] text-slate-200/90 truncate mt-0.5">
                        Pasang di layar utama HP (Android / iPhone) &amp; Laptop
                      </p>
                    </div>
                  </div>
                  <span className="px-3 py-1.5 rounded-lg bg-[#D4B04C] text-[#081224] text-xs font-bold shrink-0">
                    Instal
                  </span>
                </button>
              </div>
            )}

            <div className="mt-5 pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <button
                onClick={onToggleTheme}
                className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                {darkMode ? 'Mode Terang' : 'Mode Gelap'}
              </button>
              <button
                onClick={() => {
                  setSheetOpen(false);
                  onSignOut();
                }}
                className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg border border-red-200 dark:border-red-900/70 bg-red-50/70 dark:bg-red-950/30 text-xs font-semibold text-red-700 dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-950/60"
              >
                <LogOut className="w-4 h-4" />
                Keluar Akun
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Persistent Bottom Navigation Bar */}
      <nav
        aria-label="Navigasi Utama"
        className="fixed bottom-0 inset-x-0 z-40 h-16 bg-white/95 dark:bg-[#0F1A2E]/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 shadow-[0_-4px_20px_rgba(15,35,66,0.06)]"
      >
        <div className="max-w-3xl h-full mx-auto px-2 grid grid-cols-5 items-center">
          {primaryTabs.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  setSheetOpen(false);
                  onSelectTab(item.id);
                }}
                className="relative flex flex-col items-center justify-center gap-1 h-full rounded-xl transition-colors"
                aria-current={active ? 'page' : undefined}
              >
                {active && (
                  <span className="absolute top-0 w-10 h-0.5 rounded-full bg-[#B8922E]" />
                )}
                <Icon
                  className={`w-5 h-5 transition-transform ${
                    active
                      ? 'text-[#0F2342] dark:text-[#D4B04C] scale-105'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                />
                <span
                  className={`text-[11px] leading-none whitespace-nowrap ${
                    active
                      ? 'font-bold text-[#0F2342] dark:text-white'
                      : 'font-medium text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {item.label}
                </span>
              </button>
            );
          })}

          <button
            onClick={() => setSheetOpen((v) => !v)}
            className="relative flex flex-col items-center justify-center gap-1 h-full rounded-xl transition-colors"
            aria-expanded={sheetOpen}
            aria-label="Buka semua fitur"
          >
            {(isMenuRouteActive || sheetOpen) && (
              <span className="absolute top-0 w-10 h-0.5 rounded-full bg-[#B8922E]" />
            )}
            <div className="relative">
              <LayoutGrid
                className={`w-5 h-5 transition-transform ${
                  isMenuRouteActive || sheetOpen
                    ? 'text-[#0F2342] dark:text-[#D4B04C] scale-105'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1.5 min-w-[14px] h-[14px] px-0.5 rounded-full bg-[#B8922E] text-white text-[9px] font-mono font-bold flex items-center justify-center tabular-nums">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </div>
            <span
              className={`text-[11px] leading-none whitespace-nowrap ${
                isMenuRouteActive || sheetOpen
                  ? 'font-bold text-[#0F2342] dark:text-white'
                  : 'font-medium text-slate-500 dark:text-slate-400'
              }`}
            >
              Menu
            </span>
          </button>
        </div>
      </nav>
    </>
  );
};
