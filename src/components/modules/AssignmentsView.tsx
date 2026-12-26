import React, { useState } from 'react';
import { addDoc, collection, deleteDoc, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { ExternalLink, FileText, Plus, Trash2 } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import type {
  AssignmentItem,
  Course,
  SubmissionItem,
  UserProfile,
  UserRole,
} from '../../types/campus';
import { formatDateId, sanitizeUrl, statusLabelId, todayIso } from '../../lib/format';

interface AssignmentsViewProps {
  profile: UserProfile;
  effectiveRole: UserRole;
  courses: Course[];
  assignments: AssignmentItem[];
  submissions: SubmissionItem[];
  onReload: () => void;
}

export const AssignmentsView: React.FC<AssignmentsViewProps> = ({
  profile,
  effectiveRole,
  courses,
  assignments,
  submissions,
  onReload,
}) => {
  const isStaff =
    effectiveRole === 'SUPER_ADMIN' || effectiveRole === 'ADMIN' || effectiveRole === 'DOSEN';
  const [showCreate, setShowCreate] = useState(false);
  const [courseId, setCourseId] = useState(courses[0]?.id ?? '');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [allowedFormats, setAllowedFormats] = useState('PDF / DOCX');
  const [dueDate, setDueDate] = useState('2027-01-20');
  const [saving, setSaving] = useState(false);

  // Student submit modal
  const [activeAssignment, setActiveAssignment] = useState<AssignmentItem | null>(null);
  const [answerText, setAnswerText] = useState('');
  const [fileName, setFileName] = useState('');
  const [fileUrl, setFileUrl] = useState('');

  // Grading state
  const [gradeInputs, setGradeInputs] = useState<Record<string, { score: string; feedback: string }>>({});
  const [feedbackBanner, setFeedbackBanner] = useState('');

  const handleCreateAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !description.trim()) return;
    const c = courses.find((item) => item.id === courseId) ?? courses[0];
    setSaving(true);
    try {
      await addDoc(collection(db, 'assignments'), {
        courseId: c?.id ?? 'umum',
        courseName: c?.name ?? 'Umum',
        className: c?.className ?? 'Semua Kelas',
        title: title.trim(),
        description: description.trim(),
        allowedFormats: allowedFormats.trim(),
        givenDate: todayIso(),
        dueDate,
        lecturerUid: profile.uid,
        lecturerName: profile.fullName,
        createdAt: serverTimestamp(),
      });
      setTitle('');
      setDescription('');
      setShowCreate(false);
      setFeedbackBanner('Tugas baru berhasil diterbitkan.');
      onReload();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'assignments');
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeAssignment) return;
    setSaving(true);
    try {
      const existing = submissions.find(
        (s) => s.assignmentId === activeAssignment.id && s.studentUid === profile.uid
      );
      const isLate = todayIso() > activeAssignment.dueDate;
      const docId = `${activeAssignment.id}_${profile.uid}`.replace(/[^a-zA-Z0-9_-]/g, '');
      const now = serverTimestamp();

      await setDoc(doc(db, 'submissions', docId), {
        assignmentId: activeAssignment.id,
        courseId: activeAssignment.courseId,
        studentUid: profile.uid,
        studentName: profile.fullName,
        nim: profile.nim || '-',
        answerText: answerText.trim(),
        fileName: fileName.trim(),
        fileUrl: sanitizeUrl(fileUrl) ?? '',
        status: isLate ? 'terlambat' : 'sudah_dikumpulkan',
        version: existing ? existing.version + 1 : 1,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      });
      setActiveAssignment(null);
      setAnswerText('');
      setFileName('');
      setFileUrl('');
      setFeedbackBanner('Tugas berhasil dikirim ke dosen pengampu.');
      onReload();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'submissions');
    } finally {
      setSaving(false);
    }
  };

  const handleGradeSubmission = async (
    sub: SubmissionItem,
    nextStatus: 'sudah_dinilai' | 'perlu_revisi'
  ) => {
    const input = gradeInputs[sub.id] ?? {
      score: String(sub.score ?? ''),
      feedback: sub.feedback ?? '',
    };
    const numericScore = Number(input.score);
    if (nextStatus === 'sudah_dinilai' && (Number.isNaN(numericScore) || numericScore < 0 || numericScore > 100)) {
      setFeedbackBanner('Nilai harus berupa angka antara 0 dan 100.');
      return;
    }
    try {
      await updateDoc(doc(db, 'submissions', sub.id), {
        status: nextStatus,
        ...(nextStatus === 'sudah_dinilai' ? { score: numericScore } : {}),
        feedback: input.feedback.trim(),
        updatedAt: serverTimestamp(),
      });
      setFeedbackBanner(`Pengumpulan ${sub.studentName} diperbarui menjadi ${statusLabelId(nextStatus)}.`);
      onReload();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `submissions/${sub.id}`);
    }
  };

  const handleDeleteAssignment = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'assignments', id));
      onReload();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `assignments/${id}`);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            Tugas & Pengumpulan
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Instruksi tugas kuliah, pengumpulan berriwayat versi, komentar dosen, revisi, dan penilaian.
          </p>
        </div>
        {isStaff && (
          <button
            onClick={() => setShowCreate((v) => !v)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#0F2342] text-white text-sm font-medium whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            {showCreate ? 'Tutup Form' : 'Buat Tugas Baru'}
          </button>
        )}
      </div>

      {feedbackBanner && (
        <div className="p-3 rounded-lg bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900 text-sm text-blue-800 dark:text-blue-200">
          {feedbackBanner}
        </div>
      )}

      {showCreate && isStaff && (
        <form
          onSubmit={handleCreateAssignment}
          className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-5 grid sm:grid-cols-2 lg:grid-cols-3 gap-3"
        >
          <select
            value={courseId}
            onChange={(e) => setCourseId(e.target.value)}
            className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1A2E] text-slate-900 dark:text-white"
          >
            {courses.map((c) => (
              <option key={c.id} value={c.id}>{c.name} ({c.className})</option>
            ))}
            {courses.length === 0 && <option value="umum">Umum</option>}
          </select>
          <input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Judul Tugas"
            className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-slate-900 dark:text-white sm:col-span-2"
          />
          <input
            type="date"
            required
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            className="px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-slate-900 dark:text-white"
          />
          <input
            value={allowedFormats}
            onChange={(e) => setAllowedFormats(e.target.value)}
            placeholder="Format (cth: PDF / DOCX)"
            className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-slate-900 dark:text-white sm:col-span-2"
          />
          <textarea
            required
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Instruksi dan kriteria tugas..."
            className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-slate-900 dark:text-white sm:col-span-2 lg:col-span-3"
          />
          <div className="sm:col-span-2 lg:col-span-3 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-lg bg-[#0F2342] text-white text-sm font-medium"
            >
              {saving ? 'Menyimpan...' : 'Terbitkan Tugas'}
            </button>
          </div>
        </form>
      )}

      {/* List Assignments */}
      <div className="space-y-4">
        {assignments.map((asg) => {
          const mySub = submissions.find(
            (s) => s.assignmentId === asg.id && s.studentUid === profile.uid
          );
          const relatedSubs = submissions.filter((s) => s.assignmentId === asg.id);

          return (
            <div
              key={asg.id}
              className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div>
                  <p className="text-xs text-[#9F7C1F] dark:text-[#D4B04C] font-medium">
                    {asg.courseName} · Kelas {asg.className} · Tenggat {formatDateId(asg.dueDate)}
                  </p>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white mt-1">
                    {asg.title}
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-300 mt-2 leading-relaxed">
                    {asg.description}
                  </p>
                  <p className="text-xs text-slate-500 mt-2">
                    Format: {asg.allowedFormats || 'Bebas'} · Dosen: {asg.lecturerName}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {!isStaff && mySub?.status !== 'sudah_dinilai' && (
                    <button
                      onClick={() => {
                        setActiveAssignment(asg);
                        setAnswerText(mySub?.answerText ?? '');
                        setFileName(mySub?.fileName ?? '');
                        setFileUrl(mySub?.fileUrl ?? '');
                      }}
                      className="px-4 py-2 rounded-lg bg-[#0F2342] text-white text-xs font-medium whitespace-nowrap"
                    >
                      {mySub ? 'Perbarui Jawaban' : 'Kumpulkan Tugas'}
                    </button>
                  )}
                  {isStaff && (
                    <button
                      onClick={() => handleDeleteAssignment(asg.id)}
                      className="p-2 text-red-600 hover:text-red-800"
                      aria-label="Hapus tugas"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              {/* Student status strip */}
              {!isStaff && (
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 text-xs flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    Status Anda: {mySub ? statusLabelId(mySub.status) : 'Belum Dikerjakan'}
                    {mySub ? ` (Versi ${mySub.version})` : ''}
                  </span>
                  {mySub?.score !== undefined && (
                    <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
                      Nilai: {mySub.score}/100
                    </span>
                  )}
                  {mySub?.feedback && (
                    <p className="w-full text-slate-600 dark:text-slate-400 mt-1">
                      Komentar Dosen: {mySub.feedback}
                    </p>
                  )}
                </div>
              )}

              {/* Lecturer grading view */}
              {isStaff && relatedSubs.length > 0 && (
                <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Pengumpulan Masuk ({relatedSubs.length})
                  </p>
                  {relatedSubs.map((sub) => {
                    const gInput = gradeInputs[sub.id] ?? {
                      score: String(sub.score ?? ''),
                      feedback: sub.feedback ?? '',
                    };
                    const safeUrl = sanitizeUrl(sub.fileUrl);
                    return (
                      <div
                        key={sub.id}
                        className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                      >
                        <div className="space-y-1 text-xs">
                          <p className="font-semibold text-slate-900 dark:text-white">
                            {sub.studentName} · <span className="font-mono text-slate-500">{sub.nim}</span> · {statusLabelId(sub.status)}
                          </p>
                          {sub.answerText && (
                            <p className="text-slate-600 dark:text-slate-300">{sub.answerText}</p>
                          )}
                          {safeUrl && (
                            <a
                              href={safeUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-blue-700 dark:text-blue-400 hover:underline"
                            >
                              {sub.fileName || 'Lihat Lampiran'} <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <input
                            type="number"
                            min={0}
                            max={100}
                            placeholder="Nilai"
                            value={gInput.score}
                            onChange={(e) =>
                              setGradeInputs((prev) => ({
                                ...prev,
                                [sub.id]: { ...gInput, score: e.target.value },
                              }))
                            }
                            className="w-20 px-2.5 py-1.5 text-xs font-mono rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1A2E]"
                          />
                          <input
                            placeholder="Komentar..."
                            value={gInput.feedback}
                            onChange={(e) =>
                              setGradeInputs((prev) => ({
                                ...prev,
                                [sub.id]: { ...gInput, feedback: e.target.value },
                              }))
                            }
                            className="w-40 px-2.5 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1A2E]"
                          />
                          <button
                            onClick={() => handleGradeSubmission(sub, 'sudah_dinilai')}
                            className="px-3 py-1.5 rounded bg-emerald-700 text-white text-xs font-medium"
                          >
                            Nilai
                          </button>
                          <button
                            onClick={() => handleGradeSubmission(sub, 'perlu_revisi')}
                            className="px-3 py-1.5 rounded border border-amber-300 text-amber-800 dark:text-amber-300 text-xs font-medium"
                          >
                            Revisi
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
        {assignments.length === 0 && (
          <div className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center text-sm text-slate-500">
            <FileText className="w-6 h-6 mx-auto mb-2 opacity-60" />
            Belum ada tugas aktif.
          </div>
        )}
      </div>

      {/* Submission modal */}
      {activeAssignment && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitAssignment}
            className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl max-w-lg w-full p-6 space-y-4"
          >
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              Kumpulkan: {activeAssignment.title}
            </h2>
            <textarea
              required
              rows={4}
              value={answerText}
              onChange={(e) => setAnswerText(e.target.value)}
              placeholder="Tuliskan jawaban atau ringkasan pengumpulan Anda..."
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-slate-900 dark:text-white"
            />
            <input
              value={fileName}
              onChange={(e) => setFileName(e.target.value)}
              placeholder="Nama dokumen (cth: Tugas1-NIM.pdf)"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-slate-900 dark:text-white"
            />
            <input
              value={fileUrl}
              onChange={(e) => setFileUrl(e.target.value)}
              placeholder="Tautan file tugas (Google Drive / https://...)"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-slate-900 dark:text-white"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setActiveAssignment(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm text-slate-700 dark:text-slate-300"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-lg bg-[#0F2342] text-white text-sm font-medium"
              >
                {saving ? 'Mengirim...' : 'Kirim Jawaban'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
