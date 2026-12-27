import React, { useState } from 'react';
import {
  Award,
  Bell,
  BookOpen,
  Calendar,
  CalendarDays,
  CircleDashed,
  ClipboardCheck,
  Download,
  FileText,
  Gamepad2,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Megaphone,
  MessageSquare,
  Moon,
  Music2,
  PanelBottom,
  Settings,
  Shield,
  Sun,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { CAMPUS_ASSETS, type NavTab, type UserProfile, type UserRole } from '../types/campus';
import { getInitials, roleLabelId } from '../lib/format';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface SidebarProps {
  profile: UserProfile;
  effectiveRole: UserRole;
  isActualSuperAdmin: boolean;
  onChangePreviewRole: (role: UserRole) => void;
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  unreadCount: number;
  darkMode: boolean;
  onToggleTheme: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onSignOut: () => void;
  onOpenInstall?: () => void;
  onSwitchToBottom?: () => void;
}

interface NavItem {
  id: NavTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: UserRole[];
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Beranda', icon: LayoutDashboard, roles: ['SUPER_ADMIN', 'ADMIN', 'DOSEN', 'MAHASISWA'] },
  { id: 'jadwal', label: 'Jadwal Kuliah', icon: CalendarDays, roles: ['SUPER_ADMIN', 'ADMIN', 'DOSEN', 'MAHASISWA'] },
  { id: 'connect', label: 'Connect', icon: MessageSquare, roles: ['SUPER_ADMIN', 'ADMIN', 'DOSEN', 'MAHASISWA'] },
  { id: 'status', label: 'Status', icon: CircleDashed, roles: ['SUPER_ADMIN', 'ADMIN', 'DOSEN', 'MAHASISWA'] },
  { id: 'kalender', label: 'Kalender', icon: Calendar, roles: ['SUPER_ADMIN', 'ADMIN', 'DOSEN', 'MAHASISWA'] },
  { id: 'absensi', label: 'Absensi Digital', icon: ClipboardCheck, roles: ['SUPER_ADMIN', 'ADMIN', 'DOSEN', 'MAHASISWA'] },
  { id: 'materi', label: 'Materi Kuliah', icon: BookOpen, roles: ['SUPER_ADMIN', 'ADMIN', 'DOSEN', 'MAHASISWA'] },
  { id: 'tugas', label: 'Tugas', icon: FileText, roles: ['SUPER_ADMIN', 'ADMIN', 'DOSEN', 'MAHASISWA'] },
  { id: 'nilai', label: 'Nilai Akademik', icon: Award, roles: ['SUPER_ADMIN', 'ADMIN', 'DOSEN', 'MAHASISWA'] },
  { id: 'uang_kas', label: 'Uang Kas', icon: Wallet, roles: ['SUPER_ADMIN', 'ADMIN', 'MAHASISWA'] },
  { id: 'info', label: 'Info Kampus', icon: Megaphone, roles: ['SUPER_ADMIN', 'ADMIN', 'DOSEN', 'MAHASISWA'] },
  { id: 'organisasi', label: 'Organisasi Kelas', icon: Users, roles: ['SUPER_ADMIN', 'ADMIN', 'DOSEN', 'MAHASISWA'] },
  { id: 'musik', label: 'Musik Kampus', icon: Music2, roles: ['SUPER_ADMIN', 'ADMIN', 'DOSEN', 'MAHASISWA'] },
  { id: 'minigame', label: 'Mini Game', icon: Gamepad2, roles: ['SUPER_ADMIN', 'ADMIN', 'DOSEN', 'MAHASISWA'] },
  { id: 'notifikasi', label: 'Notifikasi', icon: Bell, roles: ['SUPER_ADMIN', 'ADMIN', 'DOSEN', 'MAHASISWA'] },
  { id: 'profil', label: 'Profil & Pengaturan', icon: Settings, roles: ['SUPER_ADMIN', 'ADMIN', 'DOSEN', 'MAHASISWA'] },
  { id: 'akademik_master', label: 'Data Akademik', icon: Users, roles: ['SUPER_ADMIN', 'ADMIN'] },
  { id: 'manajemen_admin', label: 'Manajemen Admin', icon: Shield, roles: ['SUPER_ADMIN', 'ADMIN'] },
];

export const Sidebar: React.FC<SidebarProps> = ({
  profile,
  effectiveRole,
  isActualSuperAdmin,
  onChangePreviewRole,
  activeTab,
  onSelectTab,
  unreadCount,
  darkMode,
  onToggleTheme,
  mobileOpen,
  onCloseMobile,
  onSignOut,
  onOpenInstall,
  onSwitchToBottom,
}) => {
  const [emblemErr, setEmblemErr] = useState(false);
  const { isInstalled } = usePWAInstall();

  const visibleItems = NAV_ITEMS.filter((item) => item.roles.includes(effectiveRole));

  const renderContent = () => (
    <div className="flex flex-col h-full bg-[#0F2342] text-slate-100 select-none">
      {/* Brand header */}
      <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
        <div className="flex items-center gap-3 min-w-0">
          {!emblemErr ? (
            <img
              src={CAMPUS_ASSETS.emblem}
              alt="STAI Siliwangi"
              referrerPolicy="no-referrer"
              onError={() => setEmblemErr(true)}
              className="w-9 h-9 rounded-lg object-cover border border-white/15 shrink-0"
            />
          ) : (
            <div className="w-9 h-9 rounded-lg bg-white/10 text-[#D4B04C] flex items-center justify-center shrink-0">
              <GraduationCap className="w-5 h-5" />
            </div>
          )}
          <div className="min-w-0">
            <p className="text-sm font-bold text-white truncate">STAI Siliwangi</p>
            <p className="text-[11px] text-[#D4B04C] truncate">Digital Campus</p>
          </div>
        </div>
        <button
          onClick={onCloseMobile}
          className="lg:hidden p-1.5 rounded-md text-slate-300 hover:bg-white/10"
          aria-label="Tutup menu"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Super Admin Preview Role Switcher */}
      {isActualSuperAdmin && (
        <div className="px-4 py-3 border-b border-white/10">
          <label className="block text-[11px] text-slate-300 mb-1.5">
            Mode Tinjau Peran
          </label>
          <select
            value={effectiveRole}
            onChange={(e) => onChangePreviewRole(e.target.value as UserRole)}
            className="w-full px-2.5 py-1.5 text-xs rounded-md bg-white/10 border border-white/15 text-white focus:outline-none focus:ring-1 focus:ring-[#D4B04C]"
          >
            <option value="SUPER_ADMIN" className="text-slate-900">Super Admin / Owner</option>
            <option value="ADMIN" className="text-slate-900">Admin / Bendahara</option>
            <option value="DOSEN" className="text-slate-900">Dosen</option>
            <option value="MAHASISWA" className="text-slate-900">Mahasiswa</option>
          </select>
        </div>
      )}

      {/* Navigation links */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-0.5">
        {visibleItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => {
                onSelectTab(item.id);
                onCloseMobile();
              }}
              className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'bg-white/12 text-white'
                  : 'text-slate-300 hover:bg-white/5 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#D4B04C]' : 'text-slate-400'}`} />
                <span className="truncate">{item.label}</span>
              </span>
              {item.id === 'notifikasi' && unreadCount > 0 && (
                <span className="text-xs font-mono tabular-nums text-[#D4B04C] font-semibold">
                  {unreadCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Bottom Profile + Actions */}
      <div className="p-4 border-t border-white/10 space-y-3">
        <div className="flex items-center gap-3 min-w-0">
          {profile.photoUrl ? (
            <img
              src={profile.photoUrl}
              alt={profile.fullName}
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-full object-cover border border-white/20 shrink-0"
            />
          ) : (
            <div className="w-9 h-9 rounded-full bg-white/15 text-white text-xs font-bold flex items-center justify-center shrink-0">
              {getInitials(profile.fullName || 'U')}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-white truncate">{profile.fullName}</p>
            <p className="text-[11px] text-slate-300 truncate">
              {roleLabelId(profile.role, profile.adminType)}
            </p>
          </div>
        </div>
        {onSwitchToBottom && (
          <button
            type="button"
            onClick={() => {
              onCloseMobile();
              onSwitchToBottom();
            }}
            className="w-full py-2 px-3 rounded-lg bg-white/8 hover:bg-white/15 border border-white/10 text-xs font-medium text-slate-100 flex items-center justify-center gap-1.5 transition-colors"
          >
            <PanelBottom className="w-3.5 h-3.5 text-[#D4B04C]" />
            Pindah Menu ke Bawah
          </button>
        )}
        {onOpenInstall && !isInstalled && (
          <button
            type="button"
            onClick={() => {
              onCloseMobile();
              onOpenInstall();
            }}
            className="w-full py-2.5 px-3 rounded-lg bg-[#D4B04C] hover:bg-[#c5a13d] text-[#081224] text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            Download Aplikasi
          </button>
        )}
        <div className="flex items-center gap-2">
          <button
            onClick={onToggleTheme}
            className="flex-1 py-2 px-3 rounded-lg bg-white/8 hover:bg-white/15 text-xs font-medium text-slate-200 flex items-center justify-center gap-1.5 transition-colors"
          >
            {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            {darkMode ? 'Terang' : 'Gelap'}
          </button>
          <button
            onClick={onSignOut}
            className="py-2 px-3 rounded-lg bg-white/8 hover:bg-red-500/20 text-xs font-medium text-slate-200 hover:text-red-200 flex items-center justify-center gap-1.5 transition-colors"
            title="Keluar akun"
          >
            <LogOut className="w-3.5 h-3.5" />
            Keluar
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop persistent sidebar */}
      <aside className="hidden lg:block w-[260px] shrink-0 h-screen sticky top-0 border-r border-slate-200 dark:border-slate-800">
        {renderContent()}
      </aside>

      {/* Mobile slide-out drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative w-[272px] max-w-[82vw] h-full z-10 shadow-xl">
            {renderContent()}
          </aside>
        </div>
      )}
    </>
  );
};
