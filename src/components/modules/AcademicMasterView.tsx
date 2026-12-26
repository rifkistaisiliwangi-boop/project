import React, { useState } from 'react';
import { addDoc, collection, deleteDoc, doc, serverTimestamp } from 'firebase/firestore';
import { Plus, Trash2 } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import {
  DEFAULT_STUDY_PROGRAMS,
  type Course,
  type StudyProgram,
  type UserProfile,
} from '../../types/campus';
import { roleLabelId, statusLabelId } from '../../lib/format';

interface AcademicMasterViewProps {
  currentUser: UserProfile;
  profiles: UserProfile[];
  studyPrograms: StudyProgram[];
  courses: Course[];
  onReload: () => void;
}

export const AcademicMasterView: React.FC<AcademicMasterViewProps> = ({
  currentUser,
  profiles,
  studyPrograms,
  courses,
  onReload,
}) => {
  const [subTab, setSubTab] = useState<'mk' | 'prodi' | 'pengguna'>('mk');
  const [courseCode, setCourseCode] = useState('');
  const [courseName, setCourseName] = useState('');
  const [courseSks, setCourseSks] = useState(3);
  const [courseProdi, setCourseProdi] = useState(DEFAULT_STUDY_PROGRAMS[0]);
  const [courseSemester, setCourseSemester] = useState(1);
  const [courseClass, setCourseClass] = useState('PAI-1A');
  const [lecturerUid, setLecturerUid] = useState(currentUser.uid);

  const [prodiCode, setProdiCode] = useState('');
  const [prodiName, setProdiName] = useState('');
  const [prodiDegree, setProdiDegree] = useState('S1');
  const [saving, setSaving] = useState(false);

  const lecturerOptions = profiles.filter(
    (p) => p.role === 'DOSEN' || p.role === 'SUPER_ADMIN' || p.role === 'ADMIN'
  );

  const handleAddCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!courseCode.trim() || !courseName.trim()) return;
    setSaving(true);
    try {
      const lecturer =
        profiles.find((p) => p.uid === lecturerUid) ?? currentUser;
      await addDoc(collection(db, 'courses'), {
        code: courseCode.trim().toUpperCase(),
        name: courseName.trim(),
        sks: Number(courseSks),
        studyProgram: courseProdi,
        semester: Number(courseSemester),
        className: courseClass.trim(),
        lecturerUid: lecturer.uid,
        lecturerName: lecturer.fullName,
        createdAt: serverTimestamp(),
      });
      setCourseCode('');
      setCourseName('');
      onReload();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'courses');
    } finally {
      setSaving(false);
    }
  };

  const handleAddProdi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prodiCode.trim() || !prodiName.trim()) return;
    setSaving(true);
    try {
      await addDoc(collection(db, 'study_programs'), {
        code: prodiCode.trim().toUpperCase(),
        name: prodiName.trim(),
        degree: prodiDegree,
        createdAt: serverTimestamp(),
      });
      setProdiCode('');
      setProdiName('');
      onReload();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'study_programs');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteCourse = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'courses', id));
      onReload();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `courses/${id}`);
    }
  };

  return (
    <div className="space-y-6">
      <div className="pb-5 border-b border-slate-200 dark:border-slate-800">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
          Data Master Akademik
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Kelola program studi, mata kuliah, dosen pengampu, serta direktori mahasiswa dan kelas.
        </p>
      </div>

      <div className="flex flex-wrap gap-1 p-1 bg-slate-200/70 dark:bg-slate-800/70 rounded-lg w-fit">
        {(
          [
            { id: 'mk', label: `Mata Kuliah (${courses.length})` },
            { id: 'prodi', label: `Program Studi (${studyPrograms.length})` },
            { id: 'pengguna', label: `Mahasiswa & Dosen (${profiles.length})` },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            onClick={() => setSubTab(t.id)}
            className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              subTab === t.id
                ? 'bg-white dark:bg-[#0F1A2E] text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {subTab === 'mk' && (
        <div className="space-y-6">
          <form
            onSubmit={handleAddCourse}
            className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-5 grid sm:grid-cols-2 lg:grid-cols-4 gap-3"
          >
            <input
              required
              value={courseCode}
              onChange={(e) => setCourseCode(e.target.value)}
              placeholder="Kode (cth: PAI-101)"
              className="px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-slate-900 dark:text-white"
            />
            <input
              required
              value={courseName}
              onChange={(e) => setCourseName(e.target.value)}
              placeholder="Nama Mata Kuliah"
              className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-slate-900 dark:text-white lg:col-span-2"
            />
            <input
              type="number"
              min={1}
              max={6}
              value={courseSks}
              onChange={(e) => setCourseSks(Number(e.target.value))}
              placeholder="SKS"
              className="px-3 py-2 text-sm tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-slate-900 dark:text-white"
            />
            <select
              value={courseProdi}
              onChange={(e) => setCourseProdi(e.target.value)}
              className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1A2E] text-slate-900 dark:text-white"
            >
              {DEFAULT_STUDY_PROGRAMS.map((sp) => (
                <option key={sp} value={sp}>{sp}</option>
              ))}
              {studyPrograms.map((sp) => (
                <option key={sp.id} value={sp.name}>{sp.name}</option>
              ))}
            </select>
            <input
              value={courseClass}
              onChange={(e) => setCourseClass(e.target.value)}
              placeholder="Kelas (cth: PAI-1A)"
              className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-slate-900 dark:text-white"
            />
            <input
              type="number"
              min={1}
              max={14}
              value={courseSemester}
              onChange={(e) => setCourseSemester(Number(e.target.value))}
              placeholder="Semester"
              className="px-3 py-2 text-sm tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-slate-900 dark:text-white"
            />
            <select
              value={lecturerUid}
              onChange={(e) => setLecturerUid(e.target.value)}
              className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1A2E] text-slate-900 dark:text-white"
            >
              {lecturerOptions.map((l) => (
                <option key={l.uid} value={l.uid}>{l.fullName}</option>
              ))}
            </select>
            <div className="sm:col-span-2 lg:col-span-4 flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0F2342] hover:bg-[#16315A] text-white text-sm font-medium"
              >
                <Plus className="w-4 h-4" />
                Tambah Mata Kuliah
              </button>
            </div>
          </form>

          <div className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 text-left text-xs text-slate-500">
                    <th className="py-3 px-4 font-medium">Kode</th>
                    <th className="py-3 px-4 font-medium">Mata Kuliah</th>
                    <th className="py-3 px-4 font-medium">Kelas / Sem.</th>
                    <th className="py-3 px-4 font-medium">SKS</th>
                    <th className="py-3 px-4 font-medium">Dosen Pengampu</th>
                    <th className="py-3 px-4 font-medium text-right">Hapus</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {courses.map((c) => (
                    <tr key={c.id}>
                      <td className="py-3 px-4 font-mono text-xs text-blue-700 dark:text-blue-400">{c.code}</td>
                      <td className="py-3 px-4 font-medium text-slate-900 dark:text-white">{c.name}</td>
                      <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300">{c.className} · Sem. {c.semester}</td>
                      <td className="py-3 px-4 font-mono tabular-nums text-slate-700 dark:text-slate-300">{c.sks}</td>
                      <td className="py-3 px-4 text-xs text-slate-700 dark:text-slate-300">{c.lecturerName}</td>
                      <td className="py-3 px-4 text-right">
                        <button
                          onClick={() => handleDeleteCourse(c.id)}
                          className="text-red-600 hover:text-red-800 p-1"
                          aria-label="Hapus mata kuliah"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {courses.length === 0 && (
              <p className="p-8 text-center text-sm text-slate-500">Belum ada mata kuliah ditambahkan.</p>
            )}
          </div>
        </div>
      )}

      {subTab === 'prodi' && (
        <div className="space-y-6">
          <form
            onSubmit={handleAddProdi}
            className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col sm:flex-row gap-3"
          >
            <input
              required
              value={prodiCode}
              onChange={(e) => setProdiCode(e.target.value)}
              placeholder="Kode (cth: PAI)"
              className="sm:w-32 px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-slate-900 dark:text-white"
            />
            <input
              required
              value={prodiName}
              onChange={(e) => setProdiName(e.target.value)}
              placeholder="Nama Program Studi"
              className="flex-1 px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-slate-900 dark:text-white"
            />
            <select
              value={prodiDegree}
              onChange={(e) => setProdiDegree(e.target.value)}
              className="sm:w-24 px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1A2E] text-slate-900 dark:text-white"
            >
              <option value="S1">S1</option>
              <option value="S2">S2</option>
              <option value="D3">D3</option>
            </select>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-lg bg-[#0F2342] text-white text-sm font-medium whitespace-nowrap"
            >
              Tambah Prodi
            </button>
          </form>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {studyPrograms.map((sp) => (
              <div key={sp.id} className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                <p className="text-xs font-mono text-[#9F7C1F] dark:text-[#D4B04C]">{sp.code} · {sp.degree}</p>
                <p className="text-base font-bold text-slate-900 dark:text-white mt-1">{sp.name}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {subTab === 'pengguna' && (
        <div className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 text-left text-xs text-slate-500">
                  <th className="py-3 px-4 font-medium">Nama</th>
                  <th className="py-3 px-4 font-medium">NIM / NIDN</th>
                  <th className="py-3 px-4 font-medium">Email</th>
                  <th className="py-3 px-4 font-medium">Peran</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {profiles.map((p) => (
                  <tr key={p.uid}>
                    <td className="py-3 px-4 font-medium text-slate-900 dark:text-white">{p.fullName}</td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                      {p.nim || p.nidn || '-'}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-600 dark:text-slate-300">{p.email}</td>
                    <td className="py-3 px-4 text-xs text-slate-700 dark:text-slate-300">
                      {roleLabelId(p.role, p.adminType)}
                    </td>
                    <td className="py-3 px-4 text-xs font-medium text-slate-700 dark:text-slate-200">
                      {statusLabelId(p.status)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
