import React, { useMemo, useState } from 'react';
import { addDoc, collection, deleteDoc, doc, serverTimestamp } from 'firebase/firestore';
import { Megaphone, Pin, Plus, Trash2 } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import {
  ANNOUNCEMENT_CATEGORIES,
  type AnnouncementItem,
  type UserProfile,
  type UserRole,
} from '../../types/campus';
import { formatDateId, roleLabelId, sanitizeUrl, todayIso } from '../../lib/format';

interface AnnouncementsViewProps {
  profile: UserProfile;
  effectiveRole: UserRole;
  announcements: AnnouncementItem[];
  onReload: () => void;
}

export const AnnouncementsView: React.FC<AnnouncementsViewProps> = ({
  profile,
  effectiveRole,
  announcements,
  onReload,
}) => {
  const isStaff =
    effectiveRole === 'SUPER_ADMIN' || effectiveRole === 'ADMIN' || effectiveRole === 'DOSEN';
  const [showForm, setShowForm] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState('Semua');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [category, setCategory] = useState(ANNOUNCEMENT_CATEGORIES[0]);
  const [imageUrl, setImageUrl] = useState('');
  const [targetScope, setTargetScope] = useState<'kampus' | 'kelas'>(
    effectiveRole === 'DOSEN' ? 'kelas' : 'kampus'
  );
  const [targetClass, setTargetClass] = useState('');
  const [isPinned, setIsPinned] = useState(false);
  const [expiryDate, setExpiryDate] = useState('');
  const [saving, setSaving] = useState(false);

  const displayed = useMemo(() => {
    return announcements
      .filter((a) => (categoryFilter === 'Semua' ? true : a.category === categoryFilter))
      .sort((a, b) => Number(b.isPinned) - Number(a.isPinned) || b.publishDate.localeCompare(a.publishDate));
  }, [announcements, categoryFilter]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !body.trim()) return;
    setSaving(true);
    try {
      await addDoc(collection(db, 'announcements'), {
        title: title.trim(),
        body: body.trim(),
        category,
        imageUrl: sanitizeUrl(imageUrl) ?? '',
        publisherUid: profile.uid,
        publisherName: profile.fullName,
        publisherRole: roleLabelId(profile.role, profile.adminType),
        targetScope,
        targetClass: targetScope === 'kelas' ? targetClass.trim() : '',
        isPinned,
        publishDate: todayIso(),
        expiryDate: expiryDate || '',
        status: 'aktif',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setTitle('');
      setBody('');
      setImageUrl('');
      setIsPinned(false);
      setShowForm(false);
      onReload();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'announcements');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'announcements', id));
      onReload();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `announcements/${id}`);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            Info Terbaru Kampus
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Pusat pengumuman resmi, informasi akademik, jadwal UTS/UAS, beasiswa, seminar, dan kegiatan STAI Siliwangi Bandung.
          </p>
        </div>
        {isStaff && (
          <button
            onClick={() => setShowForm((v) => !v)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#0F2342] text-white text-sm font-medium whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            {showForm ? 'Tutup Form' : 'Terbitkan Informasi'}
          </button>
        )}
      </div>

      {showForm && isStaff && (
        <form
          onSubmit={handleCreate}
          className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-5 grid sm:grid-cols-2 gap-3"
        >
          <input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Judul Pengumuman"
            className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent sm:col-span-2"
          />
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1A2E]"
          >
            {ANNOUNCEMENT_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>{cat}</option>
            ))}
          </select>
          <div className="flex gap-2">
            <select
              value={targetScope}
              onChange={(e) => setTargetScope(e.target.value as 'kampus' | 'kelas')}
              className="flex-1 px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1A2E]"
            >
              <option value="kampus">Seluruh Kampus</option>
              <option value="kelas">Khusus Kelas</option>
            </select>
            {targetScope === 'kelas' && (
              <input
                value={targetClass}
                onChange={(e) => setTargetClass(e.target.value)}
                placeholder="Kelas"
                className="w-28 px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent"
              />
            )}
          </div>
          <input
            value={imageUrl}
            onChange={(e) => setImageUrl(e.target.value)}
            placeholder="URL Poster / Gambar (opsional, https://...)"
            className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent"
          />
          <input
            type="date"
            value={expiryDate}
            onChange={(e) => setExpiryDate(e.target.value)}
            className="px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent"
          />
          <textarea
            required
            rows={4}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Isi pengumuman resmi..."
            className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent sm:col-span-2"
          />
          <div className="sm:col-span-2 flex items-center justify-between">
            <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
              <input
                type="checkbox"
                checked={isPinned}
                onChange={(e) => setIsPinned(e.target.checked)}
              />
              Sematkan di bagian atas
            </label>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-lg bg-[#0F2342] text-white text-sm font-medium"
            >
              {saving ? 'Menerbitkan...' : 'Publikasikan'}
            </button>
          </div>
        </form>
      )}

      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1A2E]"
        >
          <option value="Semua">Semua Kategori ({announcements.length})</option>
          {ANNOUNCEMENT_CATEGORIES.map((cat) => (
            <option key={cat} value={cat}>{cat}</option>
          ))}
        </select>
      </div>

      <div className="grid md:grid-cols-2 gap-6">
        {displayed.map((item) => {
          const safeImg = sanitizeUrl(item.imageUrl);
          return (
            <article
              key={item.id}
              className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col"
            >
              {safeImg && (
                <div className="aspect-[16/9] bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <img
                    src={safeImg}
                    alt={item.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
              )}
              <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                <div>
                  <p className="text-xs text-[#9F7C1F] dark:text-[#D4B04C] font-medium flex items-center gap-1.5">
                    {item.isPinned && <Pin className="w-3.5 h-3.5" />}
                    {item.category} · {formatDateId(item.publishDate)}
                  </p>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white mt-1.5">
                    {item.title}
                  </h2>
                  <p className="text-sm text-slate-600 dark:text-slate-300 mt-2 whitespace-pre-line leading-relaxed">
                    {item.body}
                  </p>
                </div>
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
                  <span>
                    Diterbitkan: <strong className="text-slate-700 dark:text-slate-300">{item.publisherName}</strong>
                    {item.targetScope === 'kelas' && item.targetClass ? ` · Kelas ${item.targetClass}` : ''}
                  </span>
                  {isStaff && (
                    <button
                      onClick={() => handleDelete(item.id)}
                      className="text-red-600 hover:text-red-800"
                      aria-label="Hapus pengumuman"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {displayed.length === 0 && (
        <div className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center text-sm text-slate-500">
          <Megaphone className="w-6 h-6 mx-auto mb-2 opacity-60" />
          Belum ada pengumuman pada kategori ini.
        </div>
      )}
    </div>
  );
};
