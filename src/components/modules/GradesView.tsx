import React, { useState } from 'react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { Award, FileSpreadsheet } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import type { Course, GradeItem, UserProfile, UserRole } from '../../types/campus';
import { computeFinalScore, computeLetterGrade } from '../../lib/format';
import { exportGradesExcel } from '../../lib/exports';

interface GradesViewProps {
  profile: UserProfile;
  effectiveRole: UserRole;
  profiles: UserProfile[];
  courses: Course[];
  grades: GradeItem[];
  onReload: () => void;
}

export const GradesView: React.FC<GradesViewProps> = ({
  profile,
  effectiveRole,
  profiles,
  courses,
  grades,
  onReload,
}) => {
  const isStaff =
    effectiveRole === 'SUPER_ADMIN' || effectiveRole === 'ADMIN' || effectiveRole === 'DOSEN';
  const students = profiles.filter((p) => p.role === 'MAHASISWA');
  const candidateStudents = students.length > 0 ? students : profiles;

  const [courseId, setCourseId] = useState(courses[0]?.id ?? '');
  const [studentUid, setStudentUid] = useState(candidateStudents[0]?.uid ?? '');
  const [taskScore, setTaskScore] = useState(80);
  const [utsScore, setUtsScore] = useState(80);
  const [uasScore, setUasScore] = useState(80);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const visibleGrades = isStaff ? grades : grades.filter((g) => g.studentUid === profile.uid);

  const handleSaveGrade = async (e: React.FormEvent) => {
    e.preventDefault();
    const c = courses.find((item) => item.id === courseId) ?? courses[0];
    const st = candidateStudents.find((item) => item.uid === studentUid) ?? candidateStudents[0];
    if (!c || !st) return;
    setSaving(true);
    try {
      const finalScore = computeFinalScore(Number(taskScore), Number(utsScore), Number(uasScore));
      const letterGrade = computeLetterGrade(finalScore);
      const id = `${c.id}_${st.uid}`.replace(/[^a-zA-Z0-9_-]/g, '');
      const existing = grades.find((g) => g.id === id);
      const now = serverTimestamp();

      await setDoc(doc(db, 'grades', id), {
        courseId: c.id,
        courseCode: c.code,
        courseName: c.name,
        studentUid: st.uid,
        studentName: st.fullName,
        nim: st.nim || '-',
        className: st.className || c.className,
        semester: c.semester,
        taskScore: Number(taskScore),
        utsScore: Number(utsScore),
        uasScore: Number(uasScore),
        finalScore,
        letterGrade,
        notes: notes.trim(),
        lecturerUid: profile.uid,
        createdAt: existing ? now : now,
        updatedAt: now,
      });
      setNotes('');
      onReload();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'grades');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            Nilai Akademik Mahasiswa
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Perhitungan otomatis nilai akhir (30% Tugas, 30% UTS, 40% UAS) beserta huruf mutu.
          </p>
        </div>
        <button
          onClick={() => exportGradesExcel(visibleGrades)}
          disabled={visibleGrades.length === 0}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 disabled:opacity-50"
        >
          <FileSpreadsheet className="w-4 h-4" /> Ekspor Excel
        </button>
      </div>

      {isStaff && courses.length > 0 && candidateStudents.length > 0 && (
        <form
          onSubmit={handleSaveGrade}
          className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-5 grid sm:grid-cols-2 lg:grid-cols-6 gap-3"
        >
          <select
            value={courseId}
            onChange={(e) => setCourseId(e.target.value)}
            className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1A2E] lg:col-span-2"
          >
            {courses.map((c) => (
              <option key={c.id} value={c.id}>{c.code} · {c.name}</option>
            ))}
          </select>
          <select
            value={studentUid}
            onChange={(e) => setStudentUid(e.target.value)}
            className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1A2E] lg:col-span-2"
          >
            {candidateStudents.map((s) => (
              <option key={s.uid} value={s.uid}>{s.fullName} ({s.nim || '-'})</option>
            ))}
          </select>
          <input
            type="number"
            min={0}
            max={100}
            value={taskScore}
            onChange={(e) => setTaskScore(Number(e.target.value))}
            placeholder="Tugas"
            className="px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent"
          />
          <input
            type="number"
            min={0}
            max={100}
            value={utsScore}
            onChange={(e) => setUtsScore(Number(e.target.value))}
            placeholder="UTS"
            className="px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent"
          />
          <input
            type="number"
            min={0}
            max={100}
            value={uasScore}
            onChange={(e) => setUasScore(Number(e.target.value))}
            placeholder="UAS"
            className="px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent"
          />
          <input
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Catatan penilaian (opsional)"
            className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent lg:col-span-4"
          />
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 rounded-lg bg-[#0F2342] text-white text-sm font-medium"
          >
            {saving ? 'Menyimpan...' : 'Simpan Nilai'}
          </button>
        </form>
      )}

      <div className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 text-left text-xs text-slate-500">
                <th className="py-3 px-4 font-medium">Mata Kuliah</th>
                <th className="py-3 px-4 font-medium">Mahasiswa</th>
                <th className="py-3 px-3 text-right font-medium">Tugas</th>
                <th className="py-3 px-3 text-right font-medium">UTS</th>
                <th className="py-3 px-3 text-right font-medium">UAS</th>
                <th className="py-3 px-3 text-right font-medium">Akhir</th>
                <th className="py-3 px-4 text-center font-medium">Huruf</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {visibleGrades.map((g) => (
                <tr key={g.id}>
                  <td className="py-3 px-4">
                    <p className="font-medium text-slate-900 dark:text-white">{g.courseName}</p>
                    <p className="text-xs font-mono text-slate-500">{g.courseCode || '-'} · Sem. {g.semester || 1}</p>
                  </td>
                  <td className="py-3 px-4">
                    <p className="font-medium text-slate-900 dark:text-white">{g.studentName}</p>
                    <p className="text-xs font-mono text-slate-500">{g.nim}</p>
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums">{g.taskScore}</td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums">{g.utsScore}</td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums">{g.uasScore}</td>
                  <td className="py-3 px-3 text-right font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                    {g.finalScore}
                  </td>
                  <td className="py-3 px-4 text-center font-mono font-bold text-[#0F2342] dark:text-[#D4B04C]">
                    {g.letterGrade}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {visibleGrades.length === 0 && (
          <div className="p-10 text-center text-sm text-slate-500">
            <Award className="w-6 h-6 mx-auto mb-2 opacity-60" />
            Belum ada data nilai tersimpan.
          </div>
        )}
      </div>
    </div>
  );
};
