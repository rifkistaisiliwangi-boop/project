import React, { useEffect, useMemo, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  Archive,
  BadgeCheck,
  Ban,
  CircleDashed,
  Clock,
  Eye,
  Flag,
  Image as ImageIcon,
  MessageSquare,
  Plus,
  Trash2,
  Type,
  Video,
  VolumeX,
  X,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import {
  OFFICIAL_STATUS_CATEGORIES,
  type StatusPreferenceItem,
  type StatusReplyContext,
  type UserProfile,
  type UserRole,
  type UserStatusItem,
} from '../../types/campus';
import { formatTimestampId, getInitials, sanitizeUrl } from '../../lib/format';

interface CampusStatusViewProps {
  profile: UserProfile;
  effectiveRole: UserRole;
  profiles: UserProfile[];
  knownContacts: { uid: string; name: string; role?: string }[];
  statusPref: StatusPreferenceItem | null;
  onReplyToChat: (ctx: StatusReplyContext) => void;
  onReload: () => void;
}

const BG_SWATCHES = [
  '#0F2342',
  '#1E3A5F',
  '#065F46',
  '#14532D',
  '#7C2D12',
  '#4C1D95',
  '#9F7C1F',
  '#1F2937',
];

const EMOJI_CHOICES = ['📚', '🎓', '✨', '🤲', '📢', '🕌', '🔥', '👏', '❤️', '😊'];
const REACTION_CHOICES = ['👍', '❤️', '👏', '😂', '🙏'];

function formatExpiryLeft(expiresAtMs: number, nowMs: number): string {
  const diff = expiresAtMs - nowMs;
  if (diff <= 0) return 'Kedaluwarsa';
  const hrs = Math.floor(diff / (1000 * 60 * 60));
  const mins = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
  if (hrs > 0) return `${hrs}j ${mins}m tersisa`;
  return `${mins}m tersisa`;
}

export const CampusStatusView: React.FC<CampusStatusViewProps> = ({
  profile,
  effectiveRole,
  profiles,
  knownContacts,
  statusPref,
  onReplyToChat,
  onReload,
}) => {
  const isAdmin = effectiveRole === 'SUPER_ADMIN' || effectiveRole === 'ADMIN';
  const [subTab, setSubTab] = useState<'feed' | 'official' | 'archive'>('feed');
  const [statuses, setStatuses] = useState<UserStatusItem[]>([]);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [notice, setNotice] = useState('');

  // Create modal
  const [showCreate, setShowCreate] = useState(false);
  const [sType, setSType] = useState<'text' | 'image' | 'video'>('text');
  const [sText, setSText] = useState('');
  const [sCaption, setSCaption] = useState('');
  const [sBgColor, setSBgColor] = useState(BG_SWATCHES[0]);
  const [sEmoji, setSEmoji] = useState('📚');
  const [sMediaUrl, setSMediaUrl] = useState('');
  const [sPrivacy, setSPrivacy] = useState<'semua' | 'dipilih' | 'kecuali'>('semua');
  const [sAllowedUids, setSAllowedUids] = useState<string[]>([]);
  const [sExcludedUids, setSExcludedUids] = useState<string[]>([]);
  const [sIsOfficial, setSIsOfficial] = useState(false);
  const [sOfficialCat, setSOfficialCat] = useState(OFFICIAL_STATUS_CATEGORIES[0]);
  const [creating, setCreating] = useState(false);

  // Viewer modal
  const [viewingStatus, setViewingStatus] = useState<UserStatusItem | null>(null);
  const [showReportModal, setShowReportModal] = useState<UserStatusItem | null>(null);
  const [reportReason, setReportReason] = useState('');

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 60000);
    return () => window.clearInterval(timer);
  }, []);

  // Realtime subscription to user_statuses
  useEffect(() => {
    const q = query(collection(db, 'user_statuses'), limit(80));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const rows = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<UserStatusItem, 'id'>) }))
          .sort((a, b) => b.expiresAtMs - a.expiresAtMs);
        setStatuses(rows);
        // Keep viewer synced if open
        setViewingStatus((curr) =>
          curr ? rows.find((r) => r.id === curr.id) ?? null : null
        );
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'user_statuses');
      }
    );
    return () => unsub();
  }, []);

  const contactMap = useMemo(() => {
    const map = new Map<string, { uid: string; name: string; role?: string }>();
    for (const p of profiles) {
      map.set(p.uid, { uid: p.uid, name: p.fullName, role: p.role });
    }
    for (const c of knownContacts) {
      if (!map.has(c.uid)) map.set(c.uid, c);
    }
    for (const s of statuses) {
      if (!map.has(s.ownerUid)) {
        map.set(s.ownerUid, { uid: s.ownerUid, name: s.ownerName, role: s.ownerRole });
      }
    }
    return map;
  }, [profiles, knownContacts, statuses]);

  const contactList = useMemo(
    () => Array.from(contactMap.values()).filter((c) => c.uid !== profile.uid),
    [contactMap, profile.uid]
  );

  const mutedUids = statusPref?.mutedUids ?? [];
  const blockedUids = statusPref?.blockedUids ?? [];

  const isVisibleToMe = (s: UserStatusItem): boolean => {
    if (s.ownerUid === profile.uid) return true;
    if (blockedUids.includes(s.ownerUid)) return false;
    if (s.privacy === 'dipilih') {
      return (s.allowedUids ?? []).includes(profile.uid);
    }
    if (s.privacy === 'kecuali') {
      return !(s.excludedUids ?? []).includes(profile.uid);
    }
    return true;
  };

  const activeFeedStatuses = useMemo(
    () =>
      statuses.filter(
        (s) =>
          !s.isArchived &&
          s.expiresAtMs > nowMs &&
          !s.isOfficial &&
          isVisibleToMe(s) &&
          (s.ownerUid === profile.uid || !mutedUids.includes(s.ownerUid))
      ),
    [statuses, nowMs, mutedUids, blockedUids, profile.uid]
  );

  const mutedStatuses = useMemo(
    () =>
      statuses.filter(
        (s) =>
          !s.isArchived &&
          s.expiresAtMs > nowMs &&
          !s.isOfficial &&
          isVisibleToMe(s) &&
          s.ownerUid !== profile.uid &&
          mutedUids.includes(s.ownerUid)
      ),
    [statuses, nowMs, mutedUids, blockedUids, profile.uid]
  );

  const officialStatuses = useMemo(
    () => statuses.filter((s) => s.isOfficial && !s.isArchived && s.expiresAtMs > nowMs),
    [statuses, nowMs]
  );

  const myArchivedStatuses = useMemo(
    () => statuses.filter((s) => s.ownerUid === profile.uid),
    [statuses, profile.uid]
  );

  const unviewedFeed = activeFeedStatuses.filter(
    (s) => s.ownerUid !== profile.uid && !(s.viewerUids ?? []).includes(profile.uid)
  );
  const viewedFeed = activeFeedStatuses.filter(
    (s) => s.ownerUid === profile.uid || (s.viewerUids ?? []).includes(profile.uid)
  );

  const handleOpenStatus = async (s: UserStatusItem) => {
    setViewingStatus(s);
    if (s.ownerUid !== profile.uid && !(s.viewerUids ?? []).includes(profile.uid)) {
      try {
        await updateDoc(doc(db, 'user_statuses', s.id), {
          viewerUids: Array.from(new Set([...(s.viewerUids ?? []), profile.uid])).slice(0, 200),
          updatedAt: serverTimestamp(),
        });
      } catch {
        // non-blocking view tracking
      }
    }
  };

  const handleCreateStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sType === 'text' && !sText.trim()) return;
    const safeUrl = sanitizeUrl(sMediaUrl);
    if ((sType === 'image' || sType === 'video') && !safeUrl) {
      setNotice('Masukkan URL media HTTPS yang valid untuk status foto/video.');
      return;
    }

    setCreating(true);
    setNotice('');
    try {
      const now = serverTimestamp();
      const expiresAtMs = Date.now() + 24 * 60 * 60 * 1000;
      const officialFlag = isAdmin && sIsOfficial;
      await addDoc(collection(db, 'user_statuses'), {
        ownerUid: profile.uid,
        ownerName: profile.fullName,
        ownerRole: effectiveRole,
        ...(profile.photoUrl ? { ownerPhotoUrl: profile.photoUrl } : {}),
        isOfficial: officialFlag,
        ...(officialFlag ? { officialCategory: sOfficialCat } : {}),
        type: sType,
        text: sText.trim().slice(0, 680),
        caption: sCaption.trim().slice(0, 480),
        bgColor: sBgColor,
        emoji: sEmoji,
        ...(safeUrl ? { mediaUrl: safeUrl } : {}),
        privacy: officialFlag ? 'semua' : sPrivacy,
        allowedUids: sPrivacy === 'dipilih' ? sAllowedUids : [],
        excludedUids: sPrivacy === 'kecuali' ? sExcludedUids : [],
        viewerUids: [],
        reactions: {},
        isArchived: false,
        expiresAtMs,
        createdAt: now,
        updatedAt: now,
      });

      if (officialFlag) {
        await addDoc(collection(db, 'notifications'), {
          targetUid: 'all',
          title: `Status Resmi: ${sOfficialCat}`,
          message: (sText.trim() || sCaption.trim() || 'Pengumuman kampus terbaru').slice(0, 300),
          category: 'Status Resmi',
          isRead: false,
          linkTab: 'status',
          createdAt: now,
        }).catch(() => {});
      }

      setSText('');
      setSCaption('');
      setSMediaUrl('');
      setSIsOfficial(false);
      setShowCreate(false);
      setSubTab(officialFlag ? 'official' : 'feed');
      setNotice('Status berhasil dipublikasikan (berlaku 24 jam).');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'user_statuses');
    } finally {
      setCreating(false);
    }
  };

  const handleToggleReaction = async (s: UserStatusItem, emoji: string) => {
    const reactions: Record<string, string[]> = { ...(s.reactions ?? {}) };
    const list = reactions[emoji] ?? [];
    reactions[emoji] = list.includes(profile.uid)
      ? list.filter((u) => u !== profile.uid)
      : [...list, profile.uid];
    if (reactions[emoji].length === 0) delete reactions[emoji];
    try {
      await updateDoc(doc(db, 'user_statuses', s.id), {
        reactions,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `user_statuses/${s.id}`);
    }
  };

  const handleToggleArchive = async (s: UserStatusItem) => {
    try {
      await updateDoc(doc(db, 'user_statuses', s.id), {
        isArchived: !s.isArchived,
        updatedAt: serverTimestamp(),
      });
      setNotice(s.isArchived ? 'Status dikembalikan ke daftar aktif.' : 'Status dipindahkan ke arsip.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `user_statuses/${s.id}`);
    }
  };

  const handleDeleteStatus = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'user_statuses', id));
      setViewingStatus(null);
      setNotice('Status berhasil dihapus.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `user_statuses/${id}`);
    }
  };

  const handleToggleMute = async (targetUid: string) => {
    const nextMuted = mutedUids.includes(targetUid)
      ? mutedUids.filter((u) => u !== targetUid)
      : [...mutedUids, targetUid];
    try {
      await setDoc(doc(db, 'status_mutes', profile.uid), {
        uid: profile.uid,
        mutedUids: nextMuted,
        blockedUids,
        updatedAt: serverTimestamp(),
      });
      setViewingStatus(null);
      setNotice(
        mutedUids.includes(targetUid)
          ? 'Status pengguna dibunyikan kembali.'
          : 'Status pengguna dibisukan.'
      );
      onReload();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `status_mutes/${profile.uid}`);
    }
  };

  const handleToggleBlock = async (targetUid: string) => {
    const nextBlocked = blockedUids.includes(targetUid)
      ? blockedUids.filter((u) => u !== targetUid)
      : [...blockedUids, targetUid];
    try {
      await setDoc(doc(db, 'status_mutes', profile.uid), {
        uid: profile.uid,
        mutedUids,
        blockedUids: nextBlocked,
        updatedAt: serverTimestamp(),
      });
      setViewingStatus(null);
      setNotice(
        blockedUids.includes(targetUid)
          ? 'Blokir pengguna dicabut.'
          : 'Pengguna berhasil diblokir dari tampilan status Anda.'
      );
      onReload();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `status_mutes/${profile.uid}`);
    }
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!showReportModal || !reportReason.trim()) return;
    try {
      await addDoc(collection(db, 'status_reports'), {
        reporterUid: profile.uid,
        reporterName: profile.fullName,
        targetType: 'status',
        targetId: showReportModal.id,
        targetOwnerUid: showReportModal.ownerUid,
        reason: reportReason.trim().slice(0, 480),
        status: 'menunggu',
        createdAt: serverTimestamp(),
      });
      setShowReportModal(null);
      setReportReason('');
      setNotice('Laporan status telah dikirim ke Admin untuk ditinjau.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'status_reports');
    }
  };

  const renderStatusCard = (s: UserStatusItem, unviewedRing = false) => {
    const safeMedia = sanitizeUrl(s.mediaUrl);
    return (
      <button
        key={s.id}
        onClick={() => void handleOpenStatus(s)}
        className="w-full text-left bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-4 hover:border-[#0F2342] dark:hover:border-[#D4B04C] transition-colors flex items-center gap-3.5"
      >
        <div
          className={`w-14 h-14 rounded-full p-0.5 shrink-0 ${
            unviewedRing
              ? 'bg-gradient-to-tr from-emerald-500 to-[#D4B04C]'
              : 'bg-slate-300 dark:bg-slate-700'
          }`}
        >
          <div
            className="w-full h-full rounded-full flex items-center justify-center text-white text-sm font-bold overflow-hidden border-2 border-white dark:border-[#0F1A2E]"
            style={{ backgroundColor: s.type === 'text' ? s.bgColor || '#0F2342' : '#0F2342' }}
          >
            {s.type === 'image' && safeMedia ? (
              <img src={safeMedia} alt={s.ownerName} className="w-full h-full object-cover" />
            ) : (
              <span>{s.emoji || getInitials(s.ownerName)}</span>
            )}
          </div>
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
              {s.ownerUid === profile.uid ? `${s.ownerName} (Anda)` : s.ownerName}
            </p>
            {s.isOfficial && <BadgeCheck className="w-4 h-4 text-[#B8922E] shrink-0" />}
          </div>
          {s.isOfficial && s.officialCategory && (
            <p className="text-[11px] font-medium text-[#9F7C1F] dark:text-[#D4B04C]">
              {s.officialCategory}
            </p>
          )}
          <p className="text-xs text-slate-600 dark:text-slate-300 truncate mt-0.5">
            {s.text || s.caption || (s.type === 'image' ? 'Foto status' : 'Video status')}
          </p>
          <p className="text-[10px] text-slate-400 mt-1 flex items-center gap-1">
            <Clock className="w-3 h-3" />
            {formatExpiryLeft(s.expiresAtMs, nowMs)}
            {s.ownerUid === profile.uid && ` · ${(s.viewerUids ?? []).length} penonton`}
          </p>
        </div>
      </button>
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            Campus Status
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
            Bagikan aktivitas perkuliahan & dokumentasi 24 jam, serta pantau status resmi kampus.
          </p>
        </div>
        <button
          onClick={() => setShowCreate(true)}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#0F2342] hover:bg-[#16315A] text-white text-sm font-semibold whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          Buat Status
        </button>
      </div>

      {notice && (
        <div className="p-3 rounded-lg bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900 text-xs text-blue-800 dark:text-blue-200 flex items-center justify-between gap-2">
          <span>{notice}</span>
          <button onClick={() => setNotice('')}><X className="w-3.5 h-3.5" /></button>
        </div>
      )}

      {/* Sub-tabs */}
      <div className="flex gap-1 p-1 bg-slate-200/70 dark:bg-slate-800/80 rounded-lg w-fit">
        {(
          [
            { id: 'feed', label: `Terbaru (${activeFeedStatuses.length})` },
            { id: 'official', label: `Resmi Kampus (${officialStatuses.length})` },
            { id: 'archive', label: `Arsip Saya (${myArchivedStatuses.length})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            onClick={() => setSubTab(tab.id)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
              subTab === tab.id
                ? 'bg-white dark:bg-[#0F1A2E] text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* FEED */}
      {subTab === 'feed' && (
        <div className="space-y-5">
          {unviewedFeed.length > 0 && (
            <div className="space-y-2.5">
              <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                Pembaruan Baru
              </p>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {unviewedFeed.map((s) => renderStatusCard(s, true))}
              </div>
            </div>
          )}

          {viewedFeed.length > 0 && (
            <div className="space-y-2.5">
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Sudah Dilihat & Status Saya
              </p>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {viewedFeed.map((s) => renderStatusCard(s, false))}
              </div>
            </div>
          )}

          {mutedStatuses.length > 0 && (
            <div className="space-y-2.5">
              <p className="text-xs font-semibold text-slate-400">Dibisukan</p>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 opacity-70">
                {mutedStatuses.map((s) => renderStatusCard(s, false))}
              </div>
            </div>
          )}

          {activeFeedStatuses.length === 0 && mutedStatuses.length === 0 && (
            <div className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center text-sm text-slate-500 dark:text-slate-400">
              <CircleDashed className="w-8 h-8 mx-auto mb-2 opacity-50" />
              Belum ada status aktif 24 jam saat ini. Jadilah yang pertama membagikan pembaruan!
            </div>
          )}
        </div>
      )}

      {/* OFFICIAL */}
      {subTab === 'official' && (
        <div className="space-y-3">
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {officialStatuses.map((s) => renderStatusCard(s, true))}
          </div>
          {officialStatuses.length === 0 && (
            <div className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center text-sm text-slate-500 dark:text-slate-400">
              <BadgeCheck className="w-8 h-8 mx-auto mb-2 opacity-50 text-[#B8922E]" />
              Belum ada status resmi kampus aktif dalam 24 jam terakhir.
            </div>
          )}
        </div>
      )}

      {/* ARCHIVE */}
      {subTab === 'archive' && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {myArchivedStatuses.map((s) => (
            <div
              key={s.id}
              className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-slate-900 dark:text-white">
                    {s.isOfficial ? `Resmi · ${s.officialCategory}` : s.type.toUpperCase()}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {formatTimestampId(s.createdAt)} ·{' '}
                    {s.expiresAtMs <= nowMs ? 'Kedaluwarsa' : formatExpiryLeft(s.expiresAtMs, nowMs)}
                  </p>
                </div>
                <span className="text-[11px] text-slate-500 font-mono tabular-nums flex items-center gap-1">
                  <Eye className="w-3.5 h-3.5" /> {(s.viewerUids ?? []).length}
                </span>
              </div>
              <p className="text-xs text-slate-700 dark:text-slate-300 line-clamp-2">
                {s.text || s.caption || 'Media status'}
              </p>
              <div className="flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  onClick={() => void handleOpenStatus(s)}
                  className="flex-1 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200"
                >
                  Lihat & Penonton
                </button>
                <button
                  onClick={() => void handleToggleArchive(s)}
                  className="p-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                  title={s.isArchived ? 'Tampilkan kembali' : 'Arsipkan'}
                >
                  <Archive className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => void handleDeleteStatus(s.id)}
                  className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                  title="Hapus permanen"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
          {myArchivedStatuses.length === 0 && (
            <div className="sm:col-span-2 lg:col-span-3 bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center text-sm text-slate-500">
              Arsip status pribadi Anda masih kosong.
            </div>
          )}
        </div>
      )}

      {/* MODAL: Create Status */}
      {showCreate && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
          onClick={() => setShowCreate(false)}
        >
          <form
            onSubmit={(e) => void handleCreateStatus(e)}
            className="w-full max-w-2xl max-h-[88vh] overflow-y-auto bg-white dark:bg-[#0F1A2E] rounded-2xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">Buat Status Baru</h3>
              <button type="button" onClick={() => setShowCreate(false)}>
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid md:grid-cols-2 gap-4">
              {/* Editor */}
              <div className="space-y-3">
                <div className="flex gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-lg">
                  {(
                    [
                      { id: 'text', label: 'Teks', icon: Type },
                      { id: 'image', label: 'Foto', icon: ImageIcon },
                      { id: 'video', label: 'Video', icon: Video },
                    ] as const
                  ).map((t) => {
                    const Icon = t.icon;
                    return (
                      <button
                        type="button"
                        key={t.id}
                        onClick={() => setSType(t.id)}
                        className={`flex-1 inline-flex items-center justify-center gap-1 py-1.5 text-xs font-medium rounded-md ${
                          sType === t.id
                            ? 'bg-white dark:bg-[#0F1A2E] text-slate-900 dark:text-white shadow-sm'
                            : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        {t.label}
                      </button>
                    );
                  })}
                </div>

                {sType === 'text' ? (
                  <textarea
                    required
                    rows={4}
                    value={sText}
                    onChange={(e) => setSText(e.target.value)}
                    placeholder="Tulis kabar kegiatan, info kuliah, atau catatan hari ini..."
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent"
                  />
                ) : (
                  <>
                    <input
                      required
                      value={sMediaUrl}
                      onChange={(e) => setSMediaUrl(e.target.value)}
                      placeholder={
                        sType === 'image'
                          ? 'URL Foto HTTPS (https://...)'
                          : 'URL Video MP4 HTTPS (https://...)'
                      }
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent"
                    />
                    <input
                      value={sCaption}
                      onChange={(e) => setSCaption(e.target.value)}
                      placeholder="Caption / keterangan foto atau video..."
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent"
                    />
                  </>
                )}

                <div>
                  <p className="text-[11px] font-medium text-slate-500 mb-1.5">Emoji</p>
                  <div className="flex flex-wrap gap-1.5">
                    {EMOJI_CHOICES.map((em) => (
                      <button
                        type="button"
                        key={em}
                        onClick={() => setSEmoji(em)}
                        className={`w-8 h-8 rounded-lg border text-sm ${
                          sEmoji === em
                            ? 'border-[#0F2342] bg-slate-100 dark:border-[#D4B04C] dark:bg-slate-800'
                            : 'border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {em}
                      </button>
                    ))}
                  </div>
                </div>

                {sType === 'text' && (
                  <div>
                    <p className="text-[11px] font-medium text-slate-500 mb-1.5">Warna Latar</p>
                    <div className="flex flex-wrap gap-2">
                      {BG_SWATCHES.map((col) => (
                        <button
                          type="button"
                          key={col}
                          onClick={() => setSBgColor(col)}
                          className={`w-7 h-7 rounded-full border-2 ${
                            sBgColor === col ? 'border-[#D4B04C] scale-110' : 'border-white dark:border-slate-700'
                          }`}
                          style={{ backgroundColor: col }}
                          aria-label={`Warna ${col}`}
                        />
                      ))}
                    </div>
                  </div>
                )}

                {isAdmin && (
                  <div className="p-3 rounded-lg bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 space-y-2">
                    <label className="flex items-center gap-2 text-xs font-semibold text-amber-900 dark:text-amber-200">
                      <input
                        type="checkbox"
                        checked={sIsOfficial}
                        onChange={(e) => setSIsOfficial(e.target.checked)}
                      />
                      Publikasikan sebagai Status Resmi Kampus
                    </label>
                    {sIsOfficial && (
                      <select
                        value={sOfficialCat}
                        onChange={(e) => setSOfficialCat(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-amber-300 dark:border-amber-800 bg-white dark:bg-[#0F1A2E]"
                      >
                        {OFFICIAL_STATUS_CATEGORIES.map((cat) => (
                          <option key={cat} value={cat}>{cat}</option>
                        ))}
                      </select>
                    )}
                  </div>
                )}

                {!sIsOfficial && (
                  <div className="space-y-2">
                    <label className="block text-[11px] font-medium text-slate-500">
                      Privasi Status
                    </label>
                    <select
                      value={sPrivacy}
                      onChange={(e) =>
                        setSPrivacy(e.target.value as 'semua' | 'dipilih' | 'kecuali')
                      }
                      className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1A2E]"
                    >
                      <option value="semua">Semua Kontak Kampus</option>
                      <option value="dipilih">Hanya Pengguna Tertentu</option>
                      <option value="kecuali">Sembunyikan dari Akun Tertentu</option>
                    </select>
                    {(sPrivacy === 'dipilih' || sPrivacy === 'kecuali') && (
                      <div className="max-h-28 overflow-y-auto border border-slate-200 dark:border-slate-700 rounded-lg p-2 space-y-1">
                        {contactList.map((c) => {
                          const targetArr = sPrivacy === 'dipilih' ? sAllowedUids : sExcludedUids;
                          const setTargetArr =
                            sPrivacy === 'dipilih' ? setSAllowedUids : setSExcludedUids;
                          return (
                            <label key={c.uid} className="flex items-center gap-2 text-xs">
                              <input
                                type="checkbox"
                                checked={targetArr.includes(c.uid)}
                                onChange={(e) =>
                                  setTargetArr((prev) =>
                                    e.target.checked
                                      ? [...prev, c.uid]
                                      : prev.filter((u) => u !== c.uid)
                                  )
                                }
                              />
                              <span className="truncate">{c.name}</span>
                            </label>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Live Preview */}
              <div className="flex flex-col">
                <p className="text-[11px] font-medium text-slate-500 mb-1.5">Pratinjau Status</p>
                <div
                  className="flex-1 min-h-[260px] rounded-xl p-6 flex flex-col items-center justify-center text-center text-white relative overflow-hidden"
                  style={{ backgroundColor: sBgColor }}
                >
                  {sIsOfficial && (
                    <span className="absolute top-3 left-3 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/20 text-[10px] font-semibold">
                      <BadgeCheck className="w-3 h-3 text-[#D4B04C]" /> {sOfficialCat}
                    </span>
                  )}
                  {sType === 'image' && sanitizeUrl(sMediaUrl) ? (
                    <img
                      src={sanitizeUrl(sMediaUrl)}
                      alt="Pratinjau"
                      className="max-h-52 rounded-lg object-contain mb-2"
                    />
                  ) : sType === 'video' && sanitizeUrl(sMediaUrl) ? (
                    <video
                      src={sanitizeUrl(sMediaUrl)}
                      controls
                      className="max-h-52 rounded-lg mb-2 bg-black"
                    />
                  ) : (
                    <>
                      <span className="text-4xl mb-3">{sEmoji}</span>
                      <p className="text-lg font-bold leading-snug whitespace-pre-wrap">
                        {sText || 'Teks status Anda akan tampil di sini...'}
                      </p>
                    </>
                  )}
                  {sType !== 'text' && sCaption && (
                    <p className="text-xs text-white/90 mt-2">{sCaption}</p>
                  )}
                  <span className="absolute bottom-3 text-[10px] text-white/75">
                    Berlaku otomatis 24 jam
                  </span>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={creating}
                className="px-5 py-2 rounded-lg bg-[#0F2342] text-white text-xs font-semibold disabled:opacity-60"
              >
                {creating ? 'Mempublikasikan...' : 'Publikasikan Status'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: Status Viewer */}
      {viewingStatus && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/85 flex items-center justify-center p-4"
          onClick={() => setViewingStatus(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl overflow-hidden bg-slate-900 border border-slate-700 shadow-2xl flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Top Bar */}
            <div className="px-4 py-3 flex items-center justify-between gap-2 bg-slate-950/60 text-white">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-full bg-[#0F2342] text-[#D4B04C] flex items-center justify-center text-xs font-bold shrink-0">
                  {getInitials(viewingStatus.ownerName)}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1">
                    <p className="text-sm font-bold truncate">{viewingStatus.ownerName}</p>
                    {viewingStatus.isOfficial && <BadgeCheck className="w-4 h-4 text-[#D4B04C] shrink-0" />}
                  </div>
                  <p className="text-[10px] text-slate-300">
                    {formatTimestampId(viewingStatus.createdAt)} ·{' '}
                    {formatExpiryLeft(viewingStatus.expiresAtMs, nowMs)}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setViewingStatus(null)}
                className="p-1.5 rounded-lg hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div
              className="min-h-[300px] p-6 flex flex-col items-center justify-center text-center text-white"
              style={{
                backgroundColor:
                  viewingStatus.type === 'text'
                    ? viewingStatus.bgColor || '#0F2342'
                    : '#0B1220',
              }}
            >
              {viewingStatus.isOfficial && viewingStatus.officialCategory && (
                <p className="text-xs font-semibold text-[#D4B04C] mb-3">
                  STATUS RESMI · {viewingStatus.officialCategory}
                </p>
              )}
              {viewingStatus.type === 'image' && sanitizeUrl(viewingStatus.mediaUrl) ? (
                <img
                  src={sanitizeUrl(viewingStatus.mediaUrl)}
                  alt="Status"
                  className="max-h-72 w-auto rounded-lg object-contain mb-3"
                />
              ) : viewingStatus.type === 'video' && sanitizeUrl(viewingStatus.mediaUrl) ? (
                <video
                  src={sanitizeUrl(viewingStatus.mediaUrl)}
                  controls
                  autoPlay
                  className="max-h-72 w-full rounded-lg mb-3 bg-black"
                />
              ) : (
                <>
                  <span className="text-5xl mb-4">{viewingStatus.emoji || '📢'}</span>
                  <p className="text-xl font-bold leading-snug whitespace-pre-wrap">
                    {viewingStatus.text}
                  </p>
                </>
              )}
              {viewingStatus.caption && (
                <p className="text-sm text-white/90 mt-2">{viewingStatus.caption}</p>
              )}
            </div>

            {/* Footer Actions */}
            <div className="p-4 bg-slate-950/90 text-white space-y-3">
              {/* Reactions */}
              <div className="flex items-center justify-between gap-1">
                {REACTION_CHOICES.map((em) => {
                  const count = viewingStatus.reactions?.[em]?.length ?? 0;
                  const mine = viewingStatus.reactions?.[em]?.includes(profile.uid);
                  return (
                    <button
                      key={em}
                      onClick={() => void handleToggleReaction(viewingStatus, em)}
                      className={`px-2.5 py-1.5 rounded-full text-xs flex items-center gap-1 border ${
                        mine
                          ? 'bg-[#D4B04C]/20 border-[#D4B04C]'
                          : 'bg-white/5 border-white/15 hover:bg-white/10'
                      }`}
                    >
                      <span>{em}</span>
                      {count > 0 && <span className="font-mono text-[10px]">{count}</span>}
                    </button>
                  );
                })}
              </div>

              {viewingStatus.ownerUid === profile.uid ? (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs text-slate-300">
                    <span className="flex items-center gap-1.5 font-semibold">
                      <Eye className="w-4 h-4 text-[#D4B04C]" />
                      Dilihat oleh {(viewingStatus.viewerUids ?? []).length} orang
                    </span>
                    <div className="flex gap-2">
                      <button
                        onClick={() => void handleToggleArchive(viewingStatus)}
                        className="text-slate-300 hover:text-white inline-flex items-center gap-1"
                      >
                        <Archive className="w-3.5 h-3.5" />
                        {viewingStatus.isArchived ? 'Pulihkan' : 'Arsip'}
                      </button>
                      <button
                        onClick={() => void handleDeleteStatus(viewingStatus.id)}
                        className="text-red-400 hover:text-red-300 inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Hapus
                      </button>
                    </div>
                  </div>
                  {(viewingStatus.viewerUids ?? []).length > 0 && (
                    <div className="max-h-24 overflow-y-auto text-[11px] text-slate-300 bg-white/5 rounded-lg p-2 space-y-1">
                      {(viewingStatus.viewerUids ?? []).map((uid) => (
                        <p key={uid}>{contactMap.get(uid)?.name || `Pengguna ${uid.slice(0, 8)}`}</p>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => {
                      const ctx: StatusReplyContext = {
                        statusId: viewingStatus.id,
                        ownerUid: viewingStatus.ownerUid,
                        ownerName: viewingStatus.ownerName,
                        preview:
                          viewingStatus.text ||
                          viewingStatus.caption ||
                          `${viewingStatus.type} status`,
                      };
                      setViewingStatus(null);
                      onReplyToChat(ctx);
                    }}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-lg bg-[#0F2342] border border-white/20 text-xs font-semibold hover:bg-[#16315A]"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    Balas via Chat
                  </button>
                  <button
                    onClick={() => void handleToggleMute(viewingStatus.ownerUid)}
                    className="p-2 rounded-lg bg-white/10 hover:bg-white/20"
                    title="Bisukan status pengguna ini"
                  >
                    <VolumeX className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => void handleToggleBlock(viewingStatus.ownerUid)}
                    className="p-2 rounded-lg bg-white/10 hover:bg-white/20"
                    title="Blokir pengguna ini"
                  >
                    <Ban className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => setShowReportModal(viewingStatus)}
                    className="p-2 rounded-lg bg-red-600/80 hover:bg-red-600"
                    title="Laporkan status"
                  >
                    <Flag className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Report Status */}
      {showReportModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/65 flex items-center justify-center p-4"
          onClick={() => setShowReportModal(null)}
        >
          <form
            onSubmit={(e) => void handleSubmitReport(e)}
            className="w-full max-w-sm bg-white dark:bg-[#0F1A2E] rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Laporkan Status {showReportModal.ownerName}
            </h3>
            <textarea
              required
              rows={3}
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              placeholder="Jelaskan alasan pelaporan status ini..."
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-slate-900 dark:text-white"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowReportModal(null)}
                className="px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-3 py-1.5 text-xs rounded-lg bg-red-600 text-white font-semibold"
              >
                Kirim Laporan
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
