import React, { useState } from 'react';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { LogOut, Moon, Sun } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import type { FaceEnrollment, UserProfile } from '../../types/campus';
import { roleLabelId, sanitizeUrl } from '../../lib/format';

interface ProfileSettingsViewProps {
  profile: UserProfile;
  faceEnrollment: FaceEnrollment | null;
  darkMode: boolean;
  onToggleTheme: () => void;
  onSignOut: () => void;
  onReload: () => void;
}

export const ProfileSettingsView: React.FC<ProfileSettingsViewProps> = ({
  profile,
  faceEnrollment,
  darkMode,
  onToggleTheme,
  onSignOut,
  onReload,
}) => {
  const [fullName, setFullName] = useState(profile.fullName);
  const [phone, setPhone] = useState(profile.phone ?? '');
  const [photoUrl, setPhotoUrl] = useState(profile.photoUrl ?? '');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState('');

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback('');
    try {
      await updateDoc(doc(db, 'profiles', profile.uid), {
        fullName: fullName.trim() || profile.fullName,
        phone: phone.trim(),
        photoUrl: sanitizeUrl(photoUrl) ?? '',
        updatedAt: serverTimestamp(),
      });
      setFeedback('Profil Anda berhasil diperbarui.');
      onReload();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `profiles/${profile.uid}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div className="pb-5 border-b border-slate-200 dark:border-slate-800">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
          Profil & Pengaturan
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Kelola identitas akun yang diizinkan, preferensi tampilan, dan informasi keamanan.
        </p>
      </div>

      {feedback && (
        <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-sm text-emerald-800 dark:text-emerald-200">
          {feedback}
        </div>
      )}

      <form
        onSubmit={handleSave}
        className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
      >
        <div className="grid sm:grid-cols-2 gap-4 text-sm">
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">Email Akun</label>
            <input
              disabled
              value={profile.email}
              className="w-full px-3 py-2 font-mono rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 text-slate-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">Peran & Kewenangan</label>
            <input
              disabled
              value={roleLabelId(profile.role, profile.adminType)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 text-slate-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Nama Lengkap
            </label>
            <input
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Nomor WhatsApp / Telepon
            </label>
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full px-3 py-2 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-slate-900 dark:text-white"
            />
          </div>
          {profile.nim && (
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">NIM (Hanya diubah Admin)</label>
              <input
                disabled
                value={profile.nim}
                className="w-full px-3 py-2 font-mono rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 text-slate-500"
              />
            </div>
          )}
          {profile.studyProgram && (
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">Program Studi & Kelas</label>
              <input
                disabled
                value={`${profile.studyProgram} · ${profile.className || '-'}`}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 text-slate-500"
              />
            </div>
          )}
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              URL Foto Profil (https://...)
            </label>
            <input
              value={photoUrl}
              onChange={(e) => setPhotoUrl(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-slate-900 dark:text-white"
            />
          </div>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="px-5 py-2.5 rounded-lg bg-[#0F2342] text-white text-sm font-medium"
        >
          {saving ? 'Menyimpan...' : 'Simpan Perubahan Profil'}
        </button>
      </form>

      <div className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-bold text-slate-900 dark:text-white">Mode Tampilan</p>
            <p className="text-xs text-slate-500">Pilih tema terang atau gelap sesuai kenyamanan mata.</p>
          </div>
          <button
            onClick={onToggleTheme}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium"
          >
            {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            {darkMode ? 'Mode Terang' : 'Mode Gelap'}
          </button>
        </div>
        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <div>
            <p className="text-sm font-bold text-slate-900 dark:text-white">Data Biometrik Wajah</p>
            <p className="text-xs text-slate-500">
              {faceEnrollment?.active
                ? 'Status: Aktif (Dapat dihapus melalui menu Absensi Digital > Verifikasi Wajah).'
                : 'Status: Belum didaftarkan.'}
            </p>
          </div>
        </div>
        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <div>
            <p className="text-sm font-bold text-slate-900 dark:text-white">Keluar Akun</p>
            <p className="text-xs text-slate-500">Akhiri sesi aktif Anda di perangkat ini.</p>
          </div>
          <button
            onClick={onSignOut}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-red-300 dark:border-red-800 text-red-700 dark:text-red-400 text-xs font-medium"
          >
            <LogOut className="w-4 h-4" /> Keluar
          </button>
        </div>
      </div>
    </div>
  );
};
