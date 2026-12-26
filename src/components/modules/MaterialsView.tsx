import React, { useState } from 'react';
import { addDoc, collection, deleteDoc, doc, serverTimestamp } from 'firebase/firestore';
import { BookOpen, ExternalLink, Plus, Trash2 } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import type { Course, MaterialItem, UserProfile, UserRole } from '../../types/campus';
import { sanitizeUrl } from '../../lib/format';

interface MaterialsViewProps {
  profile: UserProfile;
  effectiveRole: UserRole;
  courses: Course[];
  materials: MaterialItem[];
  onReload: () => void;
}

export const MaterialsView: React.FC<MaterialsViewProps> = ({
  profile,
  effectiveRole,
  courses,
  materials,
  onReload,
}) => {
  const isStaff =
    effectiveRole === 'SUPER_ADMIN' || effectiveRole === 'ADMIN' || effectiveRole === 'DOSEN';
  const [showForm, setShowForm] = useState(false);
  const [courseId, setCourseId] = useState(courses[0]?.id ?? '');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [meetingNumber, setMeetingNumber] = useState(1);
  const [fileName, setFileName] = useState('');
  const [fileType, setFileType] = useState('PDF');
  const [fileUrl, setFileUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [filterCourse, setFilterCourse] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !fileName.trim()) return;
    const selectedCourse = courses.find((c) => c.id === courseId) ?? courses[0];
    setSaving(true);
    try {
      await addDoc(collection(db, 'materials'), {
        courseId: selectedCourse?.id ?? 'umum',
        courseName: selectedCourse?.name ?? 'Umum',
        className: selectedCourse?.className ?? '',
        title: title.trim(),
        description: description.trim(),
        meetingNumber: Number(meetingNumber),
        fileName: fileName.trim(),
        fileType,
        fileUrl: sanitizeUrl(fileUrl) ?? '',
        lecturerUid: profile.uid,
        lecturerName: profile.fullName,
        createdAt: serverTimestamp(),
      });
      setTitle('');
      setDescription('');
      setFileName('');
      setFileUrl('');
      setShowForm(false);
      onReload();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'materials');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'materials', id));
      onReload();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `materials/${id}`);
    }
  };

  const displayed = materials
    .filter((m) => (filterCourse ? m.courseName === filterCourse : true))
    .sort((a, b) => a.meetingNumber - b.meetingNumber);

  const courseNames = Array.from(new Set(materials.map((m) => m.courseName)));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            Materi Kuliah
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Modul, slide, dokumen PDF/DOCX/PPTX, gambar, dan tautan video pembelajaran berdasarkan pertemuan.
          </p>
        </div>
        {isStaff && (
          <button
            onClick={() => setShowForm((v) => !v)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#0F2342] text-white text-sm font-medium whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            {showForm ? 'Tutup Form' : 'Unggah Materi'}
          </button>
        )}
      </div>

      {showForm && isStaff && (
        <form
          onSubmit={handleSubmit}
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
            placeholder="Judul Materi"
            className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-slate-900 dark:text-white sm:col-span-2"
          />
          <input
            type="number"
            min={1}
            max={32}
            value={meetingNumber}
            onChange={(e) => setMeetingNumber(Number(e.target.value))}
            placeholder="Pertemuan ke-"
            className="px-3 py-2 text-sm tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-slate-900 dark:text-white"
          />
          <input
            required
            value={fileName}
            onChange={(e) => setFileName(e.target.value)}
            placeholder="Nama File (cth: Modul-Bab-1.pdf)"
            className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-slate-900 dark:text-white"
          />
          <select
            value={fileType}
            onChange={(e) => setFileType(e.target.value)}
            className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1A2E] text-slate-900 dark:text-white"
          >
            {['PDF', 'DOCX', 'PPTX', 'XLSX', 'JPG/PNG', 'VIDEO'].map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
          <input
            value={fileUrl}
            onChange={(e) => setFileUrl(e.target.value)}
            placeholder="Tautan File / Google Drive / Video (https://...)"
            className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-slate-900 dark:text-white sm:col-span-2 lg:col-span-3"
          />
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Ringkasan materi pembelajaran..."
            className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-slate-900 dark:text-white sm:col-span-2 lg:col-span-3"
          />
          <div className="sm:col-span-2 lg:col-span-3 flex justify-end gap-2">
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-lg bg-[#0F2342] text-white text-sm font-medium"
            >
              {saving ? 'Menyimpan...' : 'Simpan Materi'}
            </button>
          </div>
        </form>
      )}

      <div className="flex justify-end">
        <select
          value={filterCourse}
          onChange={(e) => setFilterCourse(e.target.value)}
          className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1A2E] text-slate-900 dark:text-white"
        >
          <option value="">Semua Mata Kuliah</option>
          {courseNames.map((n) => (
            <option key={n} value={n}>{n}</option>
          ))}
        </select>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        {displayed.map((mat) => {
          const safeLink = sanitizeUrl(mat.fileUrl);
          return (
            <div
              key={mat.id}
              className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4"
            >
              <div>
                <p className="text-xs text-[#9F7C1F] dark:text-[#D4B04C] font-medium">
                  Pertemuan {mat.meetingNumber} · {mat.fileType} · {mat.courseName}
                </p>
                <h3 className="text-base font-bold text-slate-900 dark:text-white mt-1">
                  {mat.title}
                </h3>
                {mat.description && (
                  <p className="text-sm text-slate-600 dark:text-slate-400 mt-2">
                    {mat.description}
                  </p>
                )}
              </div>
              <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
                <span className="text-slate-500 truncate pr-2">
                  {mat.fileName} · {mat.lecturerName}
                </span>
                <div className="flex items-center gap-3 shrink-0">
                  {safeLink && (
                    <a
                      href={safeLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-blue-700 dark:text-blue-400 hover:underline"
                    >
                      Buka <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                  {isStaff && (
                    <button
                      onClick={() => handleDelete(mat.id)}
                      className="text-red-600 hover:text-red-800"
                      aria-label="Hapus materi"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
      {displayed.length === 0 && (
        <div className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center text-sm text-slate-500">
          <BookOpen className="w-6 h-6 mx-auto mb-2 opacity-60" />
          Belum ada materi kuliah diunggah.
        </div>
      )}
    </div>
  );
};
