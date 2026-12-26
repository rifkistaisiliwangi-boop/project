import React, { useEffect, useMemo, useState } from 'react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  Check,
  Copy,
  Edit3,
  MessageCircle,
  Plus,
  RotateCcw,
  Save,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import {
  DEFAULT_CLASS_ORG_ID,
  DEFAULT_PAI_B_ORGANIZATION,
} from '../../lib/classOrgDefaults';
import type {
  ClassOrganizationData,
  OrgOfficerItem,
  OrgPjMatkulItem,
  UserProfile,
  UserRole,
} from '../../types/campus';
import { formatTimestampId, toWhatsAppUrl } from '../../lib/format';

interface ClassOrganizationViewProps {
  profile: UserProfile;
  effectiveRole: UserRole;
  classOrg: ClassOrganizationData | null;
  onReload: () => void;
}

export const ClassOrganizationView: React.FC<ClassOrganizationViewProps> = ({
  profile,
  effectiveRole,
  classOrg,
  onReload,
}) => {
  const canEdit =
    effectiveRole === 'SUPER_ADMIN' ||
    effectiveRole === 'ADMIN' ||
    effectiveRole === 'DOSEN';

  const activeData = classOrg ?? DEFAULT_PAI_B_ORGANIZATION;

  const [editing, setEditing] = useState(false);
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [copied, setCopied] = useState(false);

  // Editable draft state
  const [draftTitle, setDraftTitle] = useState(activeData.title);
  const [draftClassName, setDraftClassName] = useState(activeData.className);
  const [draftOfficers, setDraftOfficers] = useState<OrgOfficerItem[]>(activeData.officers);
  const [draftPj, setDraftPj] = useState<OrgPjMatkulItem[]>(activeData.pjMatkul);

  useEffect(() => {
    if (!editing) {
      setDraftTitle(activeData.title);
      setDraftClassName(activeData.className);
      setDraftOfficers(activeData.officers);
      setDraftPj(activeData.pjMatkul);
    }
  }, [activeData, editing]);

  const filteredOfficers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return activeData.officers;
    return activeData.officers.filter(
      (o) =>
        o.role.toLowerCase().includes(q) ||
        o.name.toLowerCase().includes(q) ||
        o.phone.toLowerCase().includes(q)
    );
  }, [activeData.officers, search]);

  const filteredPj = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return activeData.pjMatkul;
    return activeData.pjMatkul.filter(
      (p) =>
        p.courseName.toLowerCase().includes(q) ||
        p.name.toLowerCase().includes(q) ||
        p.phone.toLowerCase().includes(q)
    );
  }, [activeData.pjMatkul, search]);

  const handleCopyText = async () => {
    const lines: string[] = [
      `*${activeData.title}*`,
      '',
      ...activeData.officers.map((o) => `${o.role}: ${o.name} (${o.phone})`),
      '',
      '*PJ Matkul*',
      ...activeData.pjMatkul.map((p, i) => `${i + 1}. ${p.courseName}: ${p.name} (${p.phone})`),
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setFeedback('Tidak dapat menyalin otomatis. Silakan blok teks dan salin manual.');
    }
  };

  const handleAddOfficer = () => {
    setDraftOfficers((prev) => [
      ...prev,
      { id: `off_${Date.now()}`, role: 'Jabatan Baru', name: '', phone: '+62 ' },
    ]);
  };

  const handleAddPj = () => {
    setDraftPj((prev) => [
      ...prev,
      { id: `pj_${Date.now()}`, courseName: '', name: '', phone: '+62 ' },
    ]);
  };

  const handleResetDefaults = () => {
    setDraftTitle(DEFAULT_PAI_B_ORGANIZATION.title);
    setDraftClassName(DEFAULT_PAI_B_ORGANIZATION.className);
    setDraftOfficers(DEFAULT_PAI_B_ORGANIZATION.officers);
    setDraftPj(DEFAULT_PAI_B_ORGANIZATION.pjMatkul);
    setFeedback('Formulir diisi ulang ke data awal Organigram PAI-B. Tekan Simpan Perubahan untuk menyimpan.');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = draftTitle.trim().slice(0, 160);
    const cleanClass = draftClassName.trim().slice(0, 120);
    if (!cleanTitle || !cleanClass) {
      setFeedback('Judul dan nama kelas wajib diisi.');
      return;
    }

    const cleanOfficers = draftOfficers
      .map((o, idx) => ({
        id: (o.id || `off_${idx}`).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40),
        role: o.role.trim().slice(0, 80),
        name: o.name.trim().slice(0, 120),
        phone: o.phone.trim().slice(0, 32),
      }))
      .filter((o) => o.role && o.name)
      .slice(0, 30);

    const cleanPj = draftPj
      .map((p, idx) => ({
        id: (p.id || `pj_${idx}`).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40),
        courseName: p.courseName.trim().slice(0, 120),
        name: p.name.trim().slice(0, 120),
        phone: p.phone.trim().slice(0, 32),
      }))
      .filter((p) => p.courseName && p.name)
      .slice(0, 40);

    setBusy(true);
    setFeedback('');
    try {
      await setDoc(doc(db, 'class_organization', DEFAULT_CLASS_ORG_ID), {
        title: cleanTitle,
        className: cleanClass,
        officers: cleanOfficers,
        pjMatkul: cleanPj,
        updatedBy: profile.uid,
        updatedByName: profile.fullName,
        updatedAt: serverTimestamp(),
      });
      setEditing(false);
      setFeedback('Struktur Organisasi Kelas & PJ Matkul berhasil disimpan.');
      onReload();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `class_organization/${DEFAULT_CLASS_ORG_ID}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <p className="text-xs font-semibold text-[#9F7C1F] dark:text-[#D4B04C] flex items-center gap-1.5 mb-1">
            <Users className="w-3.5 h-3.5" />
            {activeData.className}
          </p>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            {activeData.title}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Klik nomor telepon untuk langsung menghubungi pengurus atau PJ Mata Kuliah melalui WhatsApp.
            {classOrg?.updatedByName ? (
              <span className="ml-1 text-xs text-slate-500">
                (Diperbarui oleh {classOrg.updatedByName} · {formatTimestampId(classOrg.updatedAt)})
              </span>
            ) : null}
          </p>
        </div>

        <div className="flex flex-wrap gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void handleCopyText()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1A2E] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Disalin!' : 'Salin Format WA'}
          </button>

          {canEdit && !editing && (
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0F2342] hover:bg-[#16315A] text-white text-xs font-semibold"
            >
              <Edit3 className="w-3.5 h-3.5" />
              Ubah Organigram
            </button>
          )}
          {canEdit && editing && (
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200"
            >
              <X className="w-3.5 h-3.5" />
              Batal
            </button>
          )}
        </div>
      </div>

      {feedback && (
        <div className="p-3 rounded-lg bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900 text-sm text-blue-800 dark:text-blue-200">
          {feedback}
        </div>
      )}

      {/* EDIT MODE */}
      {editing && canEdit ? (
        <form onSubmit={handleSave} className="space-y-6">
          <div className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-5 grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Judul Organigram
              </label>
              <input
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
                maxLength={160}
                required
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Nama Kelas / Semester
              </label>
              <input
                value={draftClassName}
                onChange={(e) => setDraftClassName(e.target.value)}
                maxLength={120}
                required
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-slate-900 dark:text-white"
              />
            </div>
          </div>

          {/* Edit Officers */}
          <div className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Pengurus Inti Kelas ({draftOfficers.length})
              </h2>
              <button
                type="button"
                onClick={handleAddOfficer}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-200 dark:hover:bg-slate-700"
              >
                <Plus className="w-3.5 h-3.5" /> Tambah Pengurus
              </button>
            </div>
            <div className="space-y-2.5">
              {draftOfficers.map((off, idx) => (
                <div key={off.id} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                  <input
                    value={off.role}
                    onChange={(e) =>
                      setDraftOfficers((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, role: e.target.value } : item))
                      )
                    }
                    placeholder="Jabatan (mis. Kosma)"
                    className="sm:col-span-3 px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent"
                  />
                  <input
                    value={off.name}
                    onChange={(e) =>
                      setDraftOfficers((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, name: e.target.value } : item))
                      )
                    }
                    placeholder="Nama Lengkap"
                    className="sm:col-span-4 px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent"
                  />
                  <input
                    value={off.phone}
                    onChange={(e) =>
                      setDraftOfficers((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, phone: e.target.value } : item))
                      )
                    }
                    placeholder="No. WhatsApp (+62 ...)"
                    className="sm:col-span-4 px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent"
                  />
                  <button
                    type="button"
                    onClick={() => setDraftOfficers((prev) => prev.filter((_, i) => i !== idx))}
                    className="sm:col-span-1 p-2 rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 flex items-center justify-center"
                    aria-label="Hapus pengurus"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Edit PJ Matkul */}
          <div className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                PJ Mata Kuliah ({draftPj.length})
              </h2>
              <button
                type="button"
                onClick={handleAddPj}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-200 dark:hover:bg-slate-700"
              >
                <Plus className="w-3.5 h-3.5" /> Tambah PJ Matkul
              </button>
            </div>
            <div className="space-y-2.5">
              {draftPj.map((pj, idx) => (
                <div key={pj.id} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                  <input
                    value={pj.courseName}
                    onChange={(e) =>
                      setDraftPj((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, courseName: e.target.value } : item
                        )
                      )
                    }
                    placeholder="Mata Kuliah"
                    className="sm:col-span-4 px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent"
                  />
                  <input
                    value={pj.name}
                    onChange={(e) =>
                      setDraftPj((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, name: e.target.value } : item))
                      )
                    }
                    placeholder="Nama PJ"
                    className="sm:col-span-3 px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent"
                  />
                  <input
                    value={pj.phone}
                    onChange={(e) =>
                      setDraftPj((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, phone: e.target.value } : item))
                      )
                    }
                    placeholder="No. WhatsApp (+62 ...)"
                    className="sm:col-span-4 px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent"
                  />
                  <button
                    type="button"
                    onClick={() => setDraftPj((prev) => prev.filter((_, i) => i !== idx))}
                    className="sm:col-span-1 p-2 rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 flex items-center justify-center"
                    aria-label="Hapus PJ matkul"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={handleResetDefaults}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset Default PAI-B
            </button>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-lg bg-[#0F2342] hover:bg-[#16315A] text-white text-sm font-semibold disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              {busy ? 'Menyimpan...' : 'Simpan Perubahan'}
            </button>
          </div>
        </form>
      ) : (
        <div className="space-y-6">
          {/* Search bar */}
          <div className="relative max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari jabatan, mata kuliah, nama, atau nomor WA..."
              className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1A2E] text-slate-900 dark:text-white"
            />
          </div>

          {/* Pengurus Inti Cards */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Pengurus Inti Kelas
              </h2>
              <span className="text-xs text-slate-500 font-mono tabular-nums">
                {filteredOfficers.length} Pengurus
              </span>
            </div>

            {filteredOfficers.length === 0 ? (
              <p className="text-sm text-slate-500 py-6 text-center bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl">
                Tidak ada data pengurus yang sesuai pencarian.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredOfficers.map((off, idx) => {
                  const waUrl = toWhatsAppUrl(
                    off.phone,
                    `Assalamu'alaikum ${off.name} (${off.role} PAI-B), izin menghubungi dari STAI Siliwangi Digital Campus.`
                  );
                  const isTop = idx < 2 && !search.trim();
                  return (
                    <div
                      key={off.id}
                      className={`bg-white dark:bg-[#0F1A2E] rounded-xl p-5 border flex flex-col justify-between gap-4 transition-colors ${
                        isTop
                          ? 'border-[#B8922E]/60 dark:border-[#D4B04C]/50'
                          : 'border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      <div>
                        <p className="text-xs font-bold uppercase tracking-wide text-[#9F7C1F] dark:text-[#D4B04C]">
                          {off.role}
                        </p>
                        <p className="text-base font-bold text-slate-900 dark:text-white mt-1">
                          {off.name}
                        </p>
                      </div>

                      {waUrl ? (
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:hover:bg-emerald-950/70 border border-emerald-200 dark:border-emerald-900/70 text-emerald-800 dark:text-emerald-300 transition-colors"
                        >
                          <span className="font-mono text-xs font-semibold tabular-nums truncate">
                            {off.phone}
                          </span>
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold whitespace-nowrap shrink-0">
                            <MessageCircle className="w-3.5 h-3.5" />
                            Chat WA
                          </span>
                        </a>
                      ) : (
                        <p className="text-xs font-mono text-slate-500">{off.phone || '-'}</p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* PJ Matkul Table */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                PJ Matkul (Penanggung Jawab Mata Kuliah)
              </h2>
              <span className="text-xs text-slate-500 font-mono tabular-nums">
                {filteredPj.length} Mata Kuliah
              </span>
            </div>

            <div className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 text-left text-xs text-slate-500">
                      <th className="py-3 px-4 font-medium w-12">No</th>
                      <th className="py-3 px-4 font-medium">Mata Kuliah</th>
                      <th className="py-3 px-4 font-medium">Nama PJ</th>
                      <th className="py-3 px-4 font-medium text-right">WhatsApp</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredPj.map((pj, idx) => {
                      const waUrl = toWhatsAppUrl(
                        pj.phone,
                        `Assalamu'alaikum ${pj.name}, izin koordinasi terkait mata kuliah ${pj.courseName} (PAI-B).`
                      );
                      return (
                        <tr key={pj.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                          <td className="py-3 px-4 font-mono text-xs tabular-nums text-slate-500">
                            {idx + 1}
                          </td>
                          <td className="py-3 px-4 font-semibold text-slate-900 dark:text-white">
                            {pj.courseName}
                          </td>
                          <td className="py-3 px-4 text-slate-700 dark:text-slate-200">
                            {pj.name}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            {waUrl ? (
                              <a
                                href={waUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors"
                              >
                                <MessageCircle className="w-3.5 h-3.5" />
                                <span className="font-mono tabular-nums">{pj.phone}</span>
                              </a>
                            ) : (
                              <span className="text-xs font-mono text-slate-500">
                                {pj.phone || '-'}
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {filteredPj.length === 0 && (
                <p className="p-8 text-center text-sm text-slate-500">
                  Tidak ada PJ mata kuliah yang sesuai pencarian.
                </p>
              )}
            </div>
          </section>

          {!canEdit && (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Data struktur organisasi dan PJ Matkul dapat diubah oleh Admin, Dosen, atau Super Admin.
            </p>
          )}
        </div>
      )}
    </div>
  );
};
