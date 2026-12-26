import React, { useState } from 'react';
import { addDoc, collection, doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { Bell, CheckCheck, Send } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import type { NotificationItem, UserProfile, UserRole } from '../../types/campus';
import { formatTimestampId } from '../../lib/format';

interface NotificationsViewProps {
  profile: UserProfile;
  effectiveRole: UserRole;
  notifications: NotificationItem[];
  onReload: () => void;
}

export const NotificationsView: React.FC<NotificationsViewProps> = ({
  profile,
  effectiveRole,
  notifications,
  onReload,
}) => {
  const isStaff =
    effectiveRole === 'SUPER_ADMIN' || effectiveRole === 'ADMIN' || effectiveRole === 'DOSEN';
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [category, setCategory] = useState('Pengumuman');
  const [sending, setSending] = useState(false);

  const myNotifs = notifications.filter(
    (n) => n.targetUid === profile.uid || n.targetUid === 'all' || isStaff
  );

  const handleMarkRead = async (n: NotificationItem) => {
    if (n.targetUid !== profile.uid || n.isRead) return;
    try {
      await updateDoc(doc(db, 'notifications', n.id), { isRead: true });
      onReload();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `notifications/${n.id}`);
    }
  };

  const handleBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !message.trim()) return;
    setSending(true);
    try {
      await addDoc(collection(db, 'notifications'), {
        targetUid: 'all',
        title: title.trim(),
        message: message.trim(),
        category,
        isRead: false,
        linkTab: 'info',
        createdAt: serverTimestamp(),
      });
      setTitle('');
      setMessage('');
      onReload();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'notifications');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="pb-5 border-b border-slate-200 dark:border-slate-800">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
          Pusat Notifikasi
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Pemberitahuan perubahan jadwal, tugas baru, materi, informasi kampus, dan verifikasi pembayaran.
        </p>
      </div>

      {isStaff && (
        <form
          onSubmit={handleBroadcast}
          className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-5 grid sm:grid-cols-3 gap-3"
        >
          <input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Judul notifikasi siaran..."
            className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent sm:col-span-2"
          />
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1A2E]"
          >
            <option>Pengumuman</option>
            <option>Jadwal Kuliah</option>
            <option>Tugas</option>
            <option>Uang Kas</option>
            <option>Ujian</option>
          </select>
          <input
            required
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Pesan singkat untuk seluruh pengguna..."
            className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent sm:col-span-2"
          />
          <button
            type="submit"
            disabled={sending}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#0F2342] text-white text-sm font-medium"
          >
            <Send className="w-4 h-4" /> Kirim Notifikasi
          </button>
        </form>
      )}

      <div className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
        {myNotifs.map((n) => (
          <div
            key={n.id}
            className={`p-5 flex items-start justify-between gap-4 ${
              !n.isRead && n.targetUid === profile.uid ? 'bg-blue-50/40 dark:bg-blue-950/20' : ''
            }`}
          >
            <div>
              <p className="text-xs text-[#9F7C1F] dark:text-[#D4B04C] font-medium">
                {n.category} · {formatTimestampId(n.createdAt)}
              </p>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">{n.title}</h3>
              <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">{n.message}</p>
            </div>
            {n.targetUid === profile.uid && !n.isRead && (
              <button
                onClick={() => handleMarkRead(n)}
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 dark:text-blue-400 whitespace-nowrap"
              >
                <CheckCheck className="w-4 h-4" /> Tandai dibaca
              </button>
            )}
          </div>
        ))}
        {myNotifs.length === 0 && (
          <div className="p-10 text-center text-sm text-slate-500">
            <Bell className="w-6 h-6 mx-auto mb-2 opacity-60" />
            Belum ada notifikasi baru.
          </div>
        )}
      </div>
    </div>
  );
};
