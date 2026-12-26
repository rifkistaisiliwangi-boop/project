import React, { useMemo, useState } from 'react';
import { doc, serverTimestamp, setDoc, writeBatch } from 'firebase/firestore';
import { Check, Search, ShieldOff, UserPlus, X } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import {
  ADMIN_TYPES,
  SUPER_ADMIN_EMAIL,
  type ActivityLogItem,
  type AdminAssignment,
  type StudentRegistration,
  type UserProfile,
} from '../../types/campus';
import { formatTimestampId, roleLabelId, statusLabelId } from '../../lib/format';

interface AdminManagementViewProps {
  currentUser: UserProfile;
  isActualSuperAdmin: boolean;
  profiles: UserProfile[];
  admins: AdminAssignment[];
  registrations: StudentRegistration[];
  activityLogs: ActivityLogItem[];
  onReload: () => void;
}

export const AdminManagementView: React.FC<AdminManagementViewProps> = ({
  currentUser,
  isActualSuperAdmin,
  profiles,
  admins,
  registrations,
  activityLogs,
  onReload,
}) => {
  const [subTab, setSubTab] = useState<'admin' | 'pendaftaran' | 'log'>('admin');
  const [showAddModal, setShowAddModal] = useState(false);
  const [searchUser, setSearchUser] = useState('');
  const [selectedUser, setSelectedUser] = useState<UserProfile | null>(null);
  const [newRole, setNewRole] = useState<'ADMIN' | 'DOSEN'>('ADMIN');
  const [newAdminType, setNewAdminType] = useState<string>('Admin Akademik');
  const [newAdminDuty, setNewAdminDuty] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [reviewNoteMap, setReviewNoteMap] = useState<Record<string, string>>({});

  const filteredCandidates = useMemo(() => {
    const q = searchUser.trim().toLowerCase();
    return profiles
      .filter((p) => p.email !== SUPER_ADMIN_EMAIL)
      .filter((p) =>
        q ? p.fullName.toLowerCase().includes(q) || p.email.toLowerCase().includes(q) : true
      )
      .slice(0, 12);
  }, [profiles, searchUser]);

  const handleAssignRole = async () => {
    if (!isActualSuperAdmin) {
      setFeedback('Hanya Super Admin utama yang dapat mengangkat atau mengubah peran admin.');
      return;
    }
    if (!selectedUser) return;
    const cleanAdminType = newAdminType.trim().slice(0, 80);
    if (newRole === 'ADMIN' && !cleanAdminType) {
      setFeedback('Harap isi bagian / jabatan admin sesuai kebutuhan Super Admin.');
      return;
    }
    const dutyText = newAdminDuty.trim().slice(0, 80);
    const permissionsArr =
      newRole === 'ADMIN'
        ? [cleanAdminType, ...(dutyText ? [dutyText] : [])]
        : ['Mengajar', ...(dutyText ? [dutyText] : [])];

    setBusy(true);
    setFeedback('');
    try {
      const now = serverTimestamp();
      const batch = writeBatch(db);
      const adminRef = doc(db, 'admins', selectedUser.uid);
      const profileRef = doc(db, 'profiles', selectedUser.uid);
      const logRef = doc(db, 'admin_activity_logs', `role_${Date.now()}`);

      batch.set(adminRef, {
        uid: selectedUser.uid,
        email: selectedUser.email,
        fullName: selectedUser.fullName,
        role: newRole,
        adminType: newRole === 'ADMIN' ? cleanAdminType : dutyText || 'Dosen Pengampu',
        permissions: permissionsArr,
        active: true,
        assignedBy: currentUser.uid,
        createdAt: now,
        updatedAt: now,
      });

      batch.set(
        profileRef,
        {
          role: newRole,
          adminType: newRole === 'ADMIN' ? cleanAdminType : dutyText || '',
          status: 'active',
          updatedAt: now,
        },
        { merge: true }
      );

      batch.set(logRef, {
        actorUid: currentUser.uid,
        actorEmail: currentUser.email,
        actorName: currentUser.fullName,
        action: 'ANGKAT_PERAN',
        targetType: 'user',
        targetId: selectedUser.uid,
        details: `Menetapkan ${selectedUser.fullName} (${selectedUser.email}) sebagai ${newRole === 'ADMIN' ? `Admin (${cleanAdminType})` : 'Dosen'}${dutyText ? ` · Tugas: ${dutyText}` : ''}.`,
        createdAt: now,
      });

      await batch.commit();
      setShowAddModal(false);
      setSelectedUser(null);
      setSearchUser('');
      setNewAdminDuty('');
      setFeedback(
        `Berhasil menetapkan ${selectedUser.fullName} sebagai ${newRole === 'ADMIN' ? `Admin (${cleanAdminType})` : 'Dosen'}.`
      );
      onReload();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'admins');
    } finally {
      setBusy(false);
    }
  };

  const openEditAdmin = (adm: AdminAssignment) => {
    const matchedProfile =
      profiles.find((p) => p.uid === adm.uid) ?? {
        uid: adm.uid,
        email: adm.email,
        fullName: adm.fullName,
        role: adm.role,
        adminType: adm.adminType,
        status: 'active',
      };
    setSelectedUser(matchedProfile);
    setNewRole(adm.role === 'DOSEN' ? 'DOSEN' : 'ADMIN');
    setNewAdminType(adm.adminType || 'Admin Akademik');
    setNewAdminDuty(adm.permissions && adm.permissions[1] ? adm.permissions[1] : '');
    setShowAddModal(true);
  };

  const handleRevokeAdmin = async (assignment: AdminAssignment) => {
    if (!isActualSuperAdmin) return;
    if (assignment.email === SUPER_ADMIN_EMAIL) {
      setFeedback('Super Admin utama tidak dapat dicabut atau dinonaktifkan.');
      return;
    }
    setBusy(true);
    setFeedback('');
    try {
      const now = serverTimestamp();
      const batch = writeBatch(db);
      batch.set(
        doc(db, 'admins', assignment.uid),
        { active: false, updatedAt: now },
        { merge: true }
      );
      batch.set(
        doc(db, 'profiles', assignment.uid),
        { role: 'MAHASISWA', adminType: '', updatedAt: now },
        { merge: true }
      );
      batch.set(doc(db, 'admin_activity_logs', `revoke_${Date.now()}`), {
        actorUid: currentUser.uid,
        actorEmail: currentUser.email,
        actorName: currentUser.fullName,
        action: 'CABUT_ADMIN',
        targetType: 'user',
        targetId: assignment.uid,
        details: `Mencabut hak akses ${assignment.role} dari ${assignment.fullName} (${assignment.email}).`,
        createdAt: now,
      });
      await batch.commit();
      setFeedback(`Hak akses ${assignment.fullName} telah dicabut.`);
      onReload();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'admins');
    } finally {
      setBusy(false);
    }
  };

  const handleReviewRegistration = async (
    reg: StudentRegistration,
    decision: 'disetujui' | 'ditolak' | 'perlu_perbaikan'
  ) => {
    setBusy(true);
    setFeedback('');
    const note = (reviewNoteMap[reg.uid] ?? '').trim();
    try {
      const now = serverTimestamp();
      const batch = writeBatch(db);
      batch.set(
        doc(db, 'student_registrations', reg.uid),
        {
          status: decision,
          reviewNote: note,
          reviewedBy: currentUser.uid,
          updatedAt: now,
        },
        { merge: true }
      );
      if (decision === 'disetujui') {
        batch.set(
          doc(db, 'profiles', reg.uid),
          {
            status: 'active',
            role: 'MAHASISWA',
            updatedAt: now,
          },
          { merge: true }
        );
      } else if (decision === 'ditolak') {
        batch.set(
          doc(db, 'profiles', reg.uid),
          {
            status: 'inactive',
            updatedAt: now,
          },
          { merge: true }
        );
      }
      batch.set(doc(db, 'admin_activity_logs', `reg_${Date.now()}`), {
        actorUid: currentUser.uid,
        actorEmail: currentUser.email,
        actorName: currentUser.fullName,
        action: 'VERIFIKASI_PENDAFTARAN',
        targetType: 'student_registration',
        targetId: reg.uid,
        details: `Pendaftaran ${reg.fullName} (NIM ${reg.nim}) diubah menjadi ${statusLabelId(decision)}.`,
        createdAt: now,
      });
      await batch.commit();
      setFeedback(`Pendaftaran ${reg.fullName} ditandai: ${statusLabelId(decision)}.`);
      onReload();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'student_registrations');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            Manajemen Admin & Pendaftaran
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Pengangkatan admin baru, penetapan dosen, persetujuan mahasiswa mandiri, dan audit aktivitas sistem.
          </p>
        </div>
        {isActualSuperAdmin && subTab === 'admin' && (
          <button
            onClick={() => {
              setSelectedUser(null);
              setNewRole('ADMIN');
              setNewAdminType('');
              setNewAdminDuty('');
              setShowAddModal(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#0F2342] hover:bg-[#16315A] text-white text-sm font-medium whitespace-nowrap"
          >
            <UserPlus className="w-4 h-4" />
            Tunjuk Admin / Dosen Baru
          </button>
        )}
      </div>

      <div className="p-3.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 text-xs text-amber-900 dark:text-amber-200">
        <strong>Akses Khusus Admin & Super Admin:</strong> Menu ini tidak ditampilkan untuk mahasiswa biasa. Hanya <strong>Super Admin utama</strong> ({SUPER_ADMIN_EMAIL}) yang dapat menunjuk admin baru, menuliskan bagian/jabatan admin secara bebas, mengubah tugas, atau mencabut hak akses.
      </div>

      {/* Sub-navigation tabs */}
      <div className="flex flex-wrap gap-1 p-1 bg-slate-200/70 dark:bg-slate-800/70 rounded-lg w-fit">
        {(
          [
            { id: 'admin', label: `Daftar Admin (${admins.length + 1})` },
            { id: 'pendaftaran', label: `Pendaftaran (${registrations.filter((r) => r.status === 'menunggu_persetujuan').length} baru)` },
            { id: 'log', label: 'Audit Aktivitas' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            onClick={() => setSubTab(tab.id)}
            className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              subTab === tab.id
                ? 'bg-white dark:bg-[#0F1A2E] text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {feedback && (
        <div className="p-3 rounded-lg bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900 text-sm text-blue-800 dark:text-blue-200">
          {feedback}
        </div>
      )}

      {/* TAB: Daftar Admin */}
      {subTab === 'admin' && (
        <div className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 text-left text-xs text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-4 font-medium">Nama</th>
                  <th className="py-3 px-4 font-medium">Email</th>
                  <th className="py-3 px-4 font-medium">Peran & Jabatan</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                <tr>
                  <td className="py-3 px-4 font-semibold text-slate-900 dark:text-white">
                    Pemilik Sistem (Super Admin)
                  </td>
                  <td className="py-3 px-4 font-mono text-xs text-slate-600 dark:text-slate-300">
                    {SUPER_ADMIN_EMAIL}
                  </td>
                  <td className="py-3 px-4 text-slate-700 dark:text-slate-200">
                    Super Admin / Owner
                  </td>
                  <td className="py-3 px-4 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                    Aktif (Permanen)
                  </td>
                  <td className="py-3 px-4 text-right text-xs text-slate-400">
                    Dilindungi Sistem
                  </td>
                </tr>
                {admins.map((adm) => (
                  <tr key={adm.uid} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                    <td className="py-3 px-4 font-medium text-slate-900 dark:text-white">
                      {adm.fullName}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-600 dark:text-slate-300">
                      {adm.email}
                    </td>
                    <td className="py-3 px-4 text-slate-700 dark:text-slate-300">
                      {roleLabelId(adm.role, adm.adminType)}
                    </td>
                    <td className="py-3 px-4 text-xs font-medium">
                      <span className={adm.active ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-500'}>
                        {adm.active ? 'Aktif' : 'Dicabut'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      {isActualSuperAdmin && adm.email !== SUPER_ADMIN_EMAIL && (
                        <div className="inline-flex items-center gap-3">
                          <button
                            onClick={() => openEditAdmin(adm)}
                            disabled={busy}
                            className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline disabled:opacity-50"
                          >
                            Ubah Bagian
                          </button>
                          {adm.active && (
                            <button
                              onClick={() => handleRevokeAdmin(adm)}
                              disabled={busy}
                              className="inline-flex items-center gap-1 text-xs font-medium text-red-600 dark:text-red-400 hover:underline disabled:opacity-50"
                            >
                              <ShieldOff className="w-3.5 h-3.5" />
                              Cabut Akses
                            </button>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {admins.length === 0 && (
            <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400 border-t border-slate-100 dark:border-slate-800">
              Belum ada admin tambahan atau dosen yang diangkat. Klik "Tambah Admin / Dosen" untuk memilih pengguna terdaftar.
            </div>
          )}
        </div>
      )}

      {/* TAB: Pendaftaran Mandiri */}
      {subTab === 'pendaftaran' && (
        <div className="space-y-4">
          {registrations.length === 0 ? (
            <div className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center text-sm text-slate-500 dark:text-slate-400">
              Belum ada formulir pendaftaran mahasiswa mandiri.
            </div>
          ) : (
            registrations.map((reg) => (
              <div
                key={reg.uid}
                className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">{reg.fullName}</h3>
                    <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                      NIM {reg.nim}
                    </span>
                    <span className="text-xs font-medium text-blue-700 dark:text-blue-400">
                      · {statusLabelId(reg.status)}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    {reg.email} · WA {reg.whatsapp} · {reg.studyProgram} · Kelas {reg.className} · Sem. {reg.semester} · Angkatan {reg.entryYear}
                  </p>
                  {reg.reviewNote && (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Catatan: {reg.reviewNote}
                    </p>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
                  <input
                    value={reviewNoteMap[reg.uid] ?? ''}
                    onChange={(e) =>
                      setReviewNoteMap((prev) => ({ ...prev, [reg.uid]: e.target.value }))
                    }
                    placeholder="Catatan verifikasi..."
                    className="px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-blue-600"
                  />
                  <button
                    onClick={() => handleReviewRegistration(reg, 'disetujui')}
                    disabled={busy}
                    className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-medium inline-flex items-center justify-center gap-1"
                  >
                    <Check className="w-3.5 h-3.5" /> Setujui
                  </button>
                  <button
                    onClick={() => handleReviewRegistration(reg, 'perlu_perbaikan')}
                    disabled={busy}
                    className="px-3 py-1.5 rounded-lg border border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300 text-xs font-medium hover:bg-amber-50 dark:hover:bg-amber-950/30"
                  >
                    Perbaikan
                  </button>
                  <button
                    onClick={() => handleReviewRegistration(reg, 'ditolak')}
                    disabled={busy}
                    className="px-3 py-1.5 rounded-lg border border-red-300 dark:border-red-800 text-red-700 dark:text-red-400 text-xs font-medium inline-flex items-center justify-center gap-1 hover:bg-red-50 dark:hover:bg-red-950/30"
                  >
                    <X className="w-3.5 h-3.5" /> Tolak
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB: Log Audit */}
      {subTab === 'log' && (
        <div className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 text-left text-xs text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-4 font-medium">Waktu</th>
                  <th className="py-3 px-4 font-medium">Pelaku</th>
                  <th className="py-3 px-4 font-medium">Aksi</th>
                  <th className="py-3 px-4 font-medium">Detail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {activityLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="py-3 px-4 font-mono text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {formatTimestampId(log.createdAt)}
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <p className="font-medium text-slate-900 dark:text-white">{log.actorName}</p>
                      <p className="text-slate-500 dark:text-slate-400">{log.actorEmail}</p>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-blue-700 dark:text-blue-400 whitespace-nowrap">
                      {log.action}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-700 dark:text-slate-300">
                      {log.details}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {activityLogs.length === 0 && (
            <p className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              Belum ada catatan audit aktivitas.
            </p>
          )}
        </div>
      )}

      {/* Modal Tambah Admin / Dosen */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                Angkat Admin / Dosen Baru
              </h2>
              <button
                onClick={() => setShowAddModal(false)}
                className="p-1 text-slate-500 hover:text-slate-900 dark:hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                value={searchUser}
                onChange={(e) => setSearchUser(e.target.value)}
                placeholder="Cari pengguna terdaftar berdasarkan nama atau email..."
                className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-slate-900 dark:text-white"
              />
            </div>

            <div className="max-h-48 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
              {filteredCandidates.map((cand) => (
                <button
                  key={cand.uid}
                  onClick={() => setSelectedUser(cand)}
                  className={`w-full text-left px-3 py-2.5 text-sm flex items-center justify-between hover:bg-slate-50 dark:hover:bg-slate-800/50 ${
                    selectedUser?.uid === cand.uid ? 'bg-blue-50 dark:bg-blue-950/50' : ''
                  }`}
                >
                  <div>
                    <p className="font-medium text-slate-900 dark:text-white">{cand.fullName}</p>
                    <p className="text-xs font-mono text-slate-500 dark:text-slate-400">{cand.email}</p>
                  </div>
                  <span className="text-xs text-slate-500">{cand.role}</span>
                </button>
              ))}
              {filteredCandidates.length === 0 && (
                <p className="p-4 text-xs text-center text-slate-500">
                  Tidak ada pengguna terdaftar yang cocok. Minta pengguna login terlebih dahulu agar muncul di sini.
                </p>
              )}
            </div>

            {selectedUser && (
              <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Dipilih: <strong className="text-slate-900 dark:text-white">{selectedUser.fullName}</strong> ({selectedUser.email})
                </p>
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Tetapkan Peran
                    </label>
                    <select
                      value={newRole}
                      onChange={(e) => setNewRole(e.target.value as 'ADMIN' | 'DOSEN')}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1A2E] text-slate-900 dark:text-white"
                    >
                      <option value="ADMIN">Admin</option>
                      <option value="DOSEN">Dosen</option>
                    </select>
                  </div>

                  {newRole === 'ADMIN' && (
                    <div className="space-y-2">
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                        Bagian / Jabatan Admin (Bebas Ditulis Super Admin)
                      </label>
                      <input
                        value={newAdminType}
                        onChange={(e) => setNewAdminType(e.target.value)}
                        maxLength={80}
                        placeholder="Ketik bebas, mis. Admin Keuangan / Bendahara PAI-B, Koordinator Absensi..."
                        className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1A2E] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                      <div className="flex flex-wrap gap-1.5">
                        {ADMIN_TYPES.map((t) => (
                          <button
                            key={t}
                            type="button"
                            onClick={() => setNewAdminType(t)}
                            className={`px-2 py-1 rounded text-[11px] border transition-colors ${
                              newAdminType === t
                                ? 'bg-[#0F2342] text-white border-[#0F2342]'
                                : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                            }`}
                          >
                            {t}
                          </button>
                        ))}
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Tips: Anda bisa menulis nama bagian apa saja secara bebas. Untuk izin penuh verifikasi & kelola uang kas, gunakan tombol saran <strong>Admin Keuangan / Bendahara</strong> atau <strong>Semua Akses</strong>.
                      </p>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Catatan Tugas / Kewenangan (Opsional)
                    </label>
                    <input
                      value={newAdminDuty}
                      onChange={(e) => setNewAdminDuty(e.target.value)}
                      maxLength={80}
                      placeholder="Mis. Kelola kas kelas PAI-B & rekap absensi"
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1A2E] text-slate-900 dark:text-white"
                    />
                  </div>
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setShowAddModal(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm text-slate-700 dark:text-slate-300"
              >
                Batal
              </button>
              <button
                onClick={handleAssignRole}
                disabled={!selectedUser || busy}
                className="px-4 py-2 rounded-lg bg-[#0F2342] hover:bg-[#16315A] text-white text-sm font-medium disabled:opacity-50"
              >
                {busy ? 'Menyimpan...' : 'Konfirmasi Penetapan'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
