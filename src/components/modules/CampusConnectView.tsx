import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  Archive,
  Award,
  CalendarDays,
  Check,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Edit3,
  FileText,
  Flag,
  Forward,
  Image as ImageIcon,
  Layers,
  MessageSquare,
  Mic,
  Paperclip,
  Pin,
  Plus,
  Reply,
  Search,
  Send,
  Settings2,
  Square,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import {
  GROUP_CATEGORIES,
  MONTH_NAMES_ID,
  type ChatMessageItem,
  type ConversationItem,
  type Course,
  type PresentationGradeHistoryEntry,
  type PresentationItem,
  type StatusReplyContext,
  type StudentGroupItem,
  type UserProfile,
  type UserRole,
} from '../../types/campus';
import {
  formatDateId,
  formatTimestampId,
  getDayNameId,
  getInitials,
  sanitizeUrl,
  statusLabelId,
} from '../../lib/format';
import {
  getIndonesiaHoliday,
  getIndonesiaHolidaysForMonth,
  isSundayIso,
} from '../../lib/indonesiaHolidays';

interface CampusConnectViewProps {
  profile: UserProfile;
  effectiveRole: UserRole;
  profiles: UserProfile[];
  courses: Course[];
  studentGroups: StudentGroupItem[];
  presentations: PresentationItem[];
  knownContacts: { uid: string; name: string; role?: string }[];
  statusReplyContext?: StatusReplyContext | null;
  onClearStatusReply?: () => void;
  onReload: () => void;
}

const REACTION_EMOJIS = ['👍', '❤️', '😂', '👏', '🙏'];

function buildDirectConvId(uidA: string, uidB: string): string {
  const sorted = [uidA, uidB].sort();
  return `dm_${sorted[0].slice(0, 24)}_${sorted[1].slice(0, 24)}`;
}

export const CampusConnectView: React.FC<CampusConnectViewProps> = ({
  profile,
  effectiveRole,
  profiles,
  courses,
  studentGroups,
  presentations,
  knownContacts,
  statusReplyContext,
  onClearStatusReply,
  onReload,
}) => {
  const isAdmin = effectiveRole === 'SUPER_ADMIN' || effectiveRole === 'ADMIN';
  const isStaff = isAdmin || effectiveRole === 'DOSEN';

  const [subTab, setSubTab] = useState<'chat' | 'groups' | 'presentations' | 'grading'>('chat');

  // Realtime conversations & active messages
  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [activeConvId, setActiveConvId] = useState<string>('');
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [chatFilter, setChatFilter] = useState<'aktif' | 'arsip'>('aktif');
  const [convSearch, setConvSearch] = useState('');
  const [msgSearch, setMsgSearch] = useState('');
  const [showMsgSearch, setShowMsgSearch] = useState(false);

  // Composer state
  const [draftText, setDraftText] = useState('');
  const [attachType, setAttachType] = useState<'text' | 'image' | 'video' | 'document' | 'voice'>('text');
  const [attachUrl, setAttachUrl] = useState('');
  const [attachName, setAttachName] = useState('');
  const [replyingTo, setReplyingTo] = useState<ChatMessageItem | null>(null);
  const [editingMsg, setEditingMsg] = useState<ChatMessageItem | null>(null);
  const [forwardingMsg, setForwardingMsg] = useState<ChatMessageItem | null>(null);
  const [sendingMsg, setSendingMsg] = useState(false);
  const [chatNotice, setChatNotice] = useState('');
  const [pendingStatusRef, setPendingStatusRef] = useState<StatusReplyContext | null>(null);

  // Voice note recorder (audio note ONLY, NOT voice call)
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [recordedAudioUrl, setRecordedAudioUrl] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordTimerRef = useRef<number | null>(null);
  const recordChunksRef = useRef<Blob[]>([]);
  const typingTimerRef = useRef<number | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  // Modals for chat
  const [showNewDirect, setShowNewDirect] = useState(false);
  const [showNewGroup, setShowNewGroup] = useState(false);
  const [showManageGroup, setShowManageGroup] = useState(false);
  const [showReportModal, setShowReportModal] = useState<{
    targetType: 'message' | 'user';
    targetId: string;
    targetOwnerUid?: string;
    label: string;
  } | null>(null);
  const [reportReason, setReportReason] = useState('');

  // New group chat form
  const [grpTitle, setGrpTitle] = useState('');
  const [grpCategory, setGrpCategory] = useState(GROUP_CATEGORIES[0]);
  const [grpPhotoUrl, setGrpPhotoUrl] = useState('');
  const [grpMembers, setGrpMembers] = useState<string[]>([]);

  // Manage existing group form
  const [editGrpTitle, setEditGrpTitle] = useState('');
  const [editGrpCategory, setEditGrpCategory] = useState(GROUP_CATEGORIES[0]);
  const [editGrpMembers, setEditGrpMembers] = useState<string[]>([]);

  // Task Group (Kelompok Tugas) state
  const [showTaskGroupForm, setShowTaskGroupForm] = useState(false);
  const [editingTaskGroup, setEditingTaskGroup] = useState<StudentGroupItem | null>(null);
  const [tgName, setTgName] = useState('');
  const [tgCourseId, setTgCourseId] = useState('');
  const [tgCourseName, setTgCourseName] = useState('');
  const [tgClassName, setTgClassName] = useState('Semester I Kelas B');
  const [tgDesc, setTgDesc] = useState('');
  const [tgLeaderUid, setTgLeaderUid] = useState(profile.uid);
  const [tgMembers, setTgMembers] = useState<string[]>([profile.uid]);
  const [tgProgress, setTgProgress] = useState(0);
  const [tgSubTitle, setTgSubTitle] = useState('');
  const [tgSubUrl, setTgSubUrl] = useState('');
  const [tgStatus, setTgStatus] = useState<StudentGroupItem['status']>('aktif');
  const [tgCreateChat, setTgCreateChat] = useState(true);

  // Presentation Schedule state
  const [presViewMode, setPresViewMode] = useState<'list' | 'week' | 'month'>('list');
  const [presCalYear, setPresCalYear] = useState(2027);
  const [presCalMonth, setPresCalMonth] = useState(0);
  const [showPresForm, setShowPresForm] = useState(false);
  const [editingPres, setEditingPres] = useState<PresentationItem | null>(null);
  const [pCourseId, setPCourseId] = useState('');
  const [pCourseName, setPCourseName] = useState('');
  const [pClassName, setPClassName] = useState('Semester I Kelas B');
  const [pGroupId, setPGroupId] = useState('');
  const [pGroupName, setPGroupName] = useState('');
  const [pTitle, setPTitle] = useState('');
  const [pDate, setPDate] = useState('2027-01-15');
  const [pStartTime, setPStartTime] = useState('13:00');
  const [pEndTime, setPEndTime] = useState('14:00');
  const [pRoom, setPRoom] = useState('A-4');
  const [pExaminerName, setPExaminerName] = useState('');
  const [pOrderNo, setPOrderNo] = useState(1);
  const [pNotes, setPNotes] = useState('');
  const [pStatus, setPStatus] = useState<PresentationItem['status']>('terjadwal');

  // Presentation Grading state
  const [selectedGradePresId, setSelectedGradePresId] = useState<string>('');
  const [gMastery, setGMastery] = useState(80);
  const [gExplanation, setGExplanation] = useState(80);
  const [gTeamwork, setGTeamwork] = useState(80);
  const [gQuality, setGQuality] = useState(80);
  const [gQa, setGQa] = useState(80);
  const [gComment, setGComment] = useState('');
  const [gIndividuals, setGIndividuals] = useState<Record<string, number>>({});
  const [savingGrade, setSavingGrade] = useState(false);

  // Merge contact directory from profiles + knownContacts + conversations
  const contactMap = useMemo(() => {
    const map = new Map<string, { uid: string; name: string; role?: string }>();
    for (const p of profiles) {
      map.set(p.uid, { uid: p.uid, name: p.fullName, role: p.role });
    }
    for (const c of knownContacts) {
      if (!map.has(c.uid)) {
        map.set(c.uid, { uid: c.uid, name: c.name, role: c.role });
      }
    }
    for (const conv of conversations) {
      if (conv.participantNames) {
        for (const [uid, name] of Object.entries(conv.participantNames)) {
          if (!map.has(uid)) {
            map.set(uid, { uid, name });
          }
        }
      }
    }
    return map;
  }, [profiles, knownContacts, conversations]);

  const contactList = useMemo(
    () => Array.from(contactMap.values()).filter((c) => c.uid !== profile.uid),
    [contactMap, profile.uid]
  );

  // Realtime subscription: Conversations
  useEffect(() => {
    const q = query(
      collection(db, 'conversations'),
      where('participantUids', 'array-contains', profile.uid),
      limit(50)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const rows = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<ConversationItem, 'id'>) }))
          .sort((a, b) => {
            const aPin = a.pinnedByUids?.includes(profile.uid) ? 1 : 0;
            const bPin = b.pinnedByUids?.includes(profile.uid) ? 1 : 0;
            if (aPin !== bPin) return bPin - aPin;
            const aTime = (a.updatedAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0;
            const bTime = (b.updatedAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0;
            return bTime - aTime;
          });
        setConversations(rows);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'conversations');
      }
    );
    return () => unsub();
  }, [profile.uid]);

  // Realtime subscription: Messages in active conversation
  useEffect(() => {
    if (!activeConvId) {
      setMessages([]);
      return;
    }
    const q = query(
      collection(db, 'conversations', activeConvId, 'messages'),
      orderBy('createdAt', 'asc'),
      limit(100)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const rows = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ChatMessageItem, 'id'>),
        }));
        setMessages(rows);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, `conversations/${activeConvId}/messages`);
      }
    );
    return () => unsub();
  }, [activeConvId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, activeConvId]);

  // Mark unread messages as read when opened
  useEffect(() => {
    if (!activeConvId || messages.length === 0) return;
    const unread = messages
      .filter(
        (m) =>
          m.senderUid !== profile.uid &&
          !(m.readByUids ?? []).includes(profile.uid)
      )
      .slice(-10);
    for (const m of unread) {
      void updateDoc(doc(db, 'conversations', activeConvId, 'messages', m.id), {
        readByUids: Array.from(new Set([...(m.readByUids ?? []), profile.uid])),
        updatedAt: serverTimestamp(),
      }).catch(() => {
        // non-blocking read receipt sync
      });
    }
  }, [activeConvId, messages, profile.uid]);

  // Handle incoming status reply from CampusStatusView
  useEffect(() => {
    if (!statusReplyContext) return;
    setSubTab('chat');
    setPendingStatusRef(statusReplyContext);
    const targetUid = statusReplyContext.ownerUid;
    if (targetUid === profile.uid) {
      setChatNotice('Anda tidak dapat membalas status milik sendiri melalui chat pribadi.');
      onClearStatusReply?.();
      return;
    }
    const convId = buildDirectConvId(profile.uid, targetUid);
    const openOrCreate = async () => {
      try {
        const existingConv = conversations.find((c) => c.id === convId);
        if (!existingConv) {
          const now = serverTimestamp();
          await setDoc(
            doc(db, 'conversations', convId),
            {
              type: 'direct',
              participantUids: [profile.uid, targetUid],
              participantNames: {
                [profile.uid]: profile.fullName,
                [targetUid]: statusReplyContext.ownerName,
              },
              adminUids: [profile.uid, targetUid],
              pinnedByUids: [],
              archivedByUids: [],
              typingUids: [],
              lastMessageText: '',
              createdBy: profile.uid,
              createdAt: now,
              updatedAt: now,
            },
            { merge: true }
          );
        }
        setActiveConvId(convId);
        setDraftText(`Membalas status: `);
      } catch (err) {
        setChatNotice(err instanceof Error ? err.message : 'Gagal membuka chat balasan status.');
      } finally {
        onClearStatusReply?.();
      }
    };
    void openOrCreate();
  }, [statusReplyContext, profile.uid, profile.fullName, conversations, onClearStatusReply]);

  // Load selected grading presentation into rubric sliders
  const selectedGradePres = useMemo(
    () => presentations.find((p) => p.id === selectedGradePresId) ?? null,
    [presentations, selectedGradePresId]
  );

  useEffect(() => {
    if (!selectedGradePres) return;
    setGMastery(selectedGradePres.masteryScore ?? 80);
    setGExplanation(selectedGradePres.explanationScore ?? 80);
    setGTeamwork(selectedGradePres.teamworkScore ?? 80);
    setGQuality(selectedGradePres.qualityScore ?? 80);
    setGQa(selectedGradePres.qaScore ?? 80);
    setGComment(selectedGradePres.comment ?? '');
    setGIndividuals(selectedGradePres.individualScores ?? {});
  }, [selectedGradePres]);

  const activeConv = useMemo(
    () => conversations.find((c) => c.id === activeConvId) ?? null,
    [conversations, activeConvId]
  );

  const getConvTitle = (c: ConversationItem): string => {
    if (c.type === 'group') return c.title || 'Grup Kampus';
    const otherUid = c.participantUids.find((u) => u !== profile.uid) ?? profile.uid;
    return (
      c.participantNames?.[otherUid] ||
      contactMap.get(otherUid)?.name ||
      'Kontak Kampus'
    );
  };

  const filteredConversations = useMemo(() => {
    const q = convSearch.trim().toLowerCase();
    return conversations.filter((c) => {
      const archived = (c.archivedByUids ?? []).includes(profile.uid);
      if (chatFilter === 'aktif' && archived) return false;
      if (chatFilter === 'arsip' && !archived) return false;
      if (!q) return true;
      return (
        getConvTitle(c).toLowerCase().includes(q) ||
        (c.lastMessageText ?? '').toLowerCase().includes(q) ||
        (c.category ?? '').toLowerCase().includes(q)
      );
    });
  }, [conversations, chatFilter, convSearch, profile.uid, contactMap]);

  const filteredMessages = useMemo(() => {
    const q = msgSearch.trim().toLowerCase();
    if (!q) return messages;
    return messages.filter(
      (m) =>
        (m.text ?? '').toLowerCase().includes(q) ||
        (m.fileName ?? '').toLowerCase().includes(q) ||
        m.senderName.toLowerCase().includes(q)
    );
  }, [messages, msgSearch]);

  const pinnedMessages = useMemo(
    () => messages.filter((m) => m.isPinned && !m.isDeleted),
    [messages]
  );

  const typingOthers = useMemo(() => {
    if (!activeConv) return [];
    return (activeConv.typingUids ?? [])
      .filter((uid) => uid !== profile.uid)
      .map((uid) => activeConv.participantNames?.[uid] || contactMap.get(uid)?.name || 'Seseorang');
  }, [activeConv, profile.uid, contactMap]);

  const handleOpenDirectChat = async (targetUid: string, targetName: string) => {
    if (targetUid === profile.uid) return;
    const convId = buildDirectConvId(profile.uid, targetUid);
    try {
      const exists = conversations.some((c) => c.id === convId);
      if (!exists) {
        const now = serverTimestamp();
        await setDoc(doc(db, 'conversations', convId), {
          type: 'direct',
          participantUids: [profile.uid, targetUid],
          participantNames: {
            [profile.uid]: profile.fullName,
            [targetUid]: targetName,
          },
          adminUids: [profile.uid, targetUid],
          pinnedByUids: [],
          archivedByUids: [],
          typingUids: [],
          lastMessageText: '',
          createdBy: profile.uid,
          createdAt: now,
          updatedAt: now,
        });
      }
      setActiveConvId(convId);
      setShowNewDirect(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'conversations');
    }
  };

  const handleCreateGroupChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!grpTitle.trim()) return;
    try {
      const participantUids = Array.from(new Set([profile.uid, ...grpMembers]));
      const participantNames: Record<string, string> = {
        [profile.uid]: profile.fullName,
      };
      for (const uid of participantUids) {
        if (uid !== profile.uid) {
          participantNames[uid] = contactMap.get(uid)?.name || 'Anggota';
        }
      }
      const safePhoto = sanitizeUrl(grpPhotoUrl);
      const now = serverTimestamp();
      const ref = await addDoc(collection(db, 'conversations'), {
        type: 'group',
        title: grpTitle.trim(),
        category: grpCategory,
        ...(safePhoto ? { photoUrl: safePhoto } : {}),
        participantUids,
        participantNames,
        adminUids: [profile.uid],
        pinnedByUids: [],
        archivedByUids: [],
        typingUids: [],
        lastMessageText: 'Grup dibuat',
        lastMessageSenderUid: profile.uid,
        createdBy: profile.uid,
        createdAt: now,
        updatedAt: now,
      });
      setActiveConvId(ref.id);
      setGrpTitle('');
      setGrpPhotoUrl('');
      setGrpMembers([]);
      setShowNewGroup(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'conversations');
    }
  };

  const handleOpenManageGroup = () => {
    if (!activeConv) return;
    setEditGrpTitle(activeConv.title ?? '');
    setEditGrpCategory(activeConv.category ?? GROUP_CATEGORIES[0]);
    setEditGrpMembers(activeConv.participantUids);
    setShowManageGroup(true);
  };

  const handleSaveManageGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConv || !editGrpTitle.trim()) return;
    try {
      const participantUids = Array.from(new Set([profile.uid, ...editGrpMembers]));
      const participantNames: Record<string, string> = { ...(activeConv.participantNames ?? {}) };
      for (const uid of participantUids) {
        if (!participantNames[uid]) {
          participantNames[uid] = contactMap.get(uid)?.name || 'Anggota';
        }
      }
      await updateDoc(doc(db, 'conversations', activeConv.id), {
        title: editGrpTitle.trim(),
        category: editGrpCategory,
        participantUids,
        participantNames,
        updatedAt: serverTimestamp(),
      });
      setShowManageGroup(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `conversations/${activeConv.id}`);
    }
  };

  const handleTogglePinConv = async (conv: ConversationItem) => {
    const pinned = conv.pinnedByUids ?? [];
    const next = pinned.includes(profile.uid)
      ? pinned.filter((u) => u !== profile.uid)
      : [...pinned, profile.uid];
    try {
      await updateDoc(doc(db, 'conversations', conv.id), {
        pinnedByUids: next,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `conversations/${conv.id}`);
    }
  };

  const handleToggleArchiveConv = async (conv: ConversationItem) => {
    const archived = conv.archivedByUids ?? [];
    const next = archived.includes(profile.uid)
      ? archived.filter((u) => u !== profile.uid)
      : [...archived, profile.uid];
    try {
      await updateDoc(doc(db, 'conversations', conv.id), {
        archivedByUids: next,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `conversations/${conv.id}`);
    }
  };

  const syncTyping = (isTyping: boolean) => {
    if (!activeConv) return;
    const current = activeConv.typingUids ?? [];
    const hasMe = current.includes(profile.uid);
    if (isTyping === hasMe) return;
    const next = isTyping
      ? Array.from(new Set([...current, profile.uid]))
      : current.filter((u) => u !== profile.uid);
    void updateDoc(doc(db, 'conversations', activeConv.id), {
      typingUids: next,
      updatedAt: serverTimestamp(),
    }).catch(() => {
      // ignore non-fatal typing sync
    });
  };

  const handleDraftChange = (val: string) => {
    setDraftText(val);
    if (!activeConv) return;
    syncTyping(val.trim().length > 0);
    if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
    typingTimerRef.current = window.setTimeout(() => {
      syncTyping(false);
    }, 2500);
  };

  const handleStartVoiceNote = async () => {
    setChatNotice('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      recordChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) recordChunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(recordChunksRef.current, { type: 'audio/webm' });
        if (recordedAudioUrl) URL.revokeObjectURL(recordedAudioUrl);
        setRecordedAudioUrl(URL.createObjectURL(blob));
        stream.getTracks().forEach((t) => t.stop());
      };
      recorder.start();
      mediaRecorderRef.current = recorder;
      setIsRecording(true);
      setRecordSeconds(0);
      recordTimerRef.current = window.setInterval(() => {
        setRecordSeconds((s) => s + 1);
      }, 1000);
    } catch {
      setChatNotice('Izin mikrofon tidak tersedia. Anda dapat melampirkan URL audio HTTPS sebagai pesan suara.');
    }
  };

  const handleStopVoiceNote = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    if (recordTimerRef.current) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    setIsRecording(false);
    setAttachType('voice');
    setAttachName(`Pesan suara (${recordSeconds} dtk)`);
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConv) return;
    const trimmed = draftText.trim();
    const safeMediaUrl = sanitizeUrl(attachUrl);

    if (editingMsg) {
      if (!trimmed) return;
      setSendingMsg(true);
      try {
        await updateDoc(doc(db, 'conversations', activeConv.id, 'messages', editingMsg.id), {
          text: trimmed,
          isEdited: true,
          updatedAt: serverTimestamp(),
        });
        setEditingMsg(null);
        setDraftText('');
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `conversations/${activeConv.id}/messages/${editingMsg.id}`);
      } finally {
        setSendingMsg(false);
      }
      return;
    }

    if (!trimmed && !safeMediaUrl && attachType !== 'voice') return;
    setSendingMsg(true);
    setChatNotice('');
    try {
      const msgType: ChatMessageItem['messageType'] = pendingStatusRef
        ? 'status_reply'
        : attachType;
      const now = serverTimestamp();
      const payload = {
        senderUid: profile.uid,
        senderName: profile.fullName,
        text: trimmed || (attachType === 'voice' ? `Pesan suara (${recordSeconds || 1} dtk)` : ''),
        messageType: msgType,
        ...(safeMediaUrl ? { mediaUrl: safeMediaUrl } : {}),
        ...(attachName.trim() ? { fileName: attachName.trim().slice(0, 180) } : {}),
        ...(replyingTo
          ? {
              replyToId: replyingTo.id,
              replyToPreview: (replyingTo.text || replyingTo.fileName || 'Lampiran').slice(0, 200),
            }
          : pendingStatusRef
          ? {
              statusRefId: pendingStatusRef.statusId,
              replyToPreview: `Status: ${pendingStatusRef.preview.slice(0, 180)}`,
            }
          : {}),
        isPinned: false,
        isEdited: false,
        isDeleted: false,
        reactions: {},
        readByUids: [profile.uid],
        createdAt: now,
        updatedAt: now,
      };
      await addDoc(collection(db, 'conversations', activeConv.id, 'messages'), payload);

      const preview = (
        payload.text ||
        (msgType === 'image'
          ? '[Foto]'
          : msgType === 'video'
          ? '[Video]'
          : msgType === 'document'
          ? `[Dokumen] ${attachName || ''}`
          : '[Pesan]')
      ).slice(0, 480);

      const typingCleared = (activeConv.typingUids ?? []).filter((u) => u !== profile.uid);
      await updateDoc(doc(db, 'conversations', activeConv.id), {
        lastMessageText: preview,
        lastMessageSenderUid: profile.uid,
        typingUids: typingCleared,
        updatedAt: now,
      });

      setDraftText('');
      setAttachType('text');
      setAttachUrl('');
      setAttachName('');
      setReplyingTo(null);
      setPendingStatusRef(null);
      if (recordedAudioUrl) {
        URL.revokeObjectURL(recordedAudioUrl);
        setRecordedAudioUrl(null);
      }
      setRecordSeconds(0);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `conversations/${activeConv.id}/messages`);
    } finally {
      setSendingMsg(false);
    }
  };

  const handleToggleReaction = async (msg: ChatMessageItem, emoji: string) => {
    if (!activeConv) return;
    const reactions: Record<string, string[]> = { ...(msg.reactions ?? {}) };
    const current = reactions[emoji] ?? [];
    reactions[emoji] = current.includes(profile.uid)
      ? current.filter((u) => u !== profile.uid)
      : [...current, profile.uid];
    if (reactions[emoji].length === 0) delete reactions[emoji];
    try {
      await updateDoc(doc(db, 'conversations', activeConv.id, 'messages', msg.id), {
        reactions,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `conversations/${activeConv.id}/messages/${msg.id}`);
    }
  };

  const handleTogglePinMessage = async (msg: ChatMessageItem) => {
    if (!activeConv) return;
    try {
      await updateDoc(doc(db, 'conversations', activeConv.id, 'messages', msg.id), {
        isPinned: !msg.isPinned,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `conversations/${activeConv.id}/messages/${msg.id}`);
    }
  };

  const handleSoftDeleteMessage = async (msg: ChatMessageItem) => {
    if (!activeConv) return;
    try {
      await updateDoc(doc(db, 'conversations', activeConv.id, 'messages', msg.id), {
        text: 'Pesan ini telah dihapus.',
        isDeleted: true,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `conversations/${activeConv.id}/messages/${msg.id}`);
    }
  };

  const handleForwardMessage = async (targetConv: ConversationItem) => {
    if (!forwardingMsg) return;
    try {
      const now = serverTimestamp();
      const safeMedia = sanitizeUrl(forwardingMsg.mediaUrl);
      await addDoc(collection(db, 'conversations', targetConv.id, 'messages'), {
        senderUid: profile.uid,
        senderName: profile.fullName,
        text: forwardingMsg.text || '',
        messageType: forwardingMsg.messageType === 'status_reply' ? 'text' : forwardingMsg.messageType,
        ...(safeMedia ? { mediaUrl: safeMedia } : {}),
        ...(forwardingMsg.fileName ? { fileName: forwardingMsg.fileName } : {}),
        forwardedFrom: forwardingMsg.senderName,
        isPinned: false,
        isEdited: false,
        isDeleted: false,
        reactions: {},
        readByUids: [profile.uid],
        createdAt: now,
        updatedAt: now,
      });
      await updateDoc(doc(db, 'conversations', targetConv.id), {
        lastMessageText: `Diteruskan: ${(forwardingMsg.text || forwardingMsg.fileName || 'Lampiran').slice(0, 120)}`,
        lastMessageSenderUid: profile.uid,
        updatedAt: now,
      });
      setForwardingMsg(null);
      setChatNotice(`Pesan berhasil diteruskan ke ${getConvTitle(targetConv)}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `conversations/${targetConv.id}/messages`);
    }
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!showReportModal || !reportReason.trim()) return;
    try {
      await addDoc(collection(db, 'status_reports'), {
        reporterUid: profile.uid,
        reporterName: profile.fullName,
        targetType: showReportModal.targetType,
        targetId: showReportModal.targetId,
        ...(showReportModal.targetOwnerUid ? { targetOwnerUid: showReportModal.targetOwnerUid } : {}),
        reason: reportReason.trim().slice(0, 480),
        status: 'menunggu',
        createdAt: serverTimestamp(),
      });
      setShowReportModal(null);
      setReportReason('');
      setChatNotice('Laporan berhasil dikirim ke Admin untuk ditinjau.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'status_reports');
    }
  };

  // --- Kelompok Tugas handlers ---
  const openCreateTaskGroup = () => {
    setEditingTaskGroup(null);
    setTgName('');
    setTgCourseId(courses[0]?.id ?? '');
    setTgCourseName(courses[0]?.name ?? '');
    setTgClassName(courses[0]?.className ?? 'Semester I Kelas B');
    setTgDesc('');
    setTgLeaderUid(profile.uid);
    setTgMembers([profile.uid]);
    setTgProgress(0);
    setTgSubTitle('');
    setTgSubUrl('');
    setTgStatus('aktif');
    setTgCreateChat(true);
    setShowTaskGroupForm(true);
  };

  const openEditTaskGroup = (g: StudentGroupItem) => {
    setEditingTaskGroup(g);
    setTgName(g.name);
    setTgCourseId(g.courseId ?? '');
    setTgCourseName(g.courseName);
    setTgClassName(g.className);
    setTgDesc(g.description ?? '');
    setTgLeaderUid(g.leaderUid);
    setTgMembers(g.memberUids);
    setTgProgress(g.progressPct);
    setTgSubTitle(g.submissionTitle ?? '');
    setTgSubUrl(g.submissionUrl ?? '');
    setTgStatus(g.status);
    setTgCreateChat(false);
    setShowTaskGroupForm(true);
  };

  const handleSaveTaskGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tgName.trim() || !tgCourseName.trim()) return;
    try {
      const members = Array.from(new Set([profile.uid, tgLeaderUid, ...tgMembers]));
      const leaderName = contactMap.get(tgLeaderUid)?.name || profile.fullName;
      const safeSubUrl = sanitizeUrl(tgSubUrl);
      const now = serverTimestamp();

      if (editingTaskGroup) {
        await updateDoc(doc(db, 'student_groups', editingTaskGroup.id), {
          name: tgName.trim(),
          description: tgDesc.trim(),
          leaderUid: tgLeaderUid,
          leaderName,
          memberUids: members,
          progressPct: Number(tgProgress),
          submissionTitle: tgSubTitle.trim(),
          ...(safeSubUrl ? { submissionUrl: safeSubUrl } : { submissionUrl: '' }),
          status: tgStatus,
          updatedAt: now,
        });
      } else {
        let convId: string | undefined;
        if (tgCreateChat) {
          const pNames: Record<string, string> = {};
          for (const uid of members) {
            pNames[uid] = uid === profile.uid ? profile.fullName : contactMap.get(uid)?.name || 'Anggota';
          }
          const cRef = await addDoc(collection(db, 'conversations'), {
            type: 'group',
            title: `Kelompok: ${tgName.trim()}`,
            category: 'Grup Tugas',
            participantUids: members,
            participantNames: pNames,
            adminUids: [profile.uid, tgLeaderUid],
            pinnedByUids: [],
            archivedByUids: [],
            typingUids: [],
            lastMessageText: `Chat kelompok ${tgName.trim()} dibuat`,
            lastMessageSenderUid: profile.uid,
            createdBy: profile.uid,
            createdAt: now,
            updatedAt: now,
          });
          convId = cRef.id;
        }

        await addDoc(collection(db, 'student_groups'), {
          ...(tgCourseId ? { courseId: tgCourseId } : {}),
          courseName: tgCourseName.trim(),
          className: tgClassName.trim() || 'Semester I Kelas B',
          name: tgName.trim(),
          description: tgDesc.trim(),
          leaderUid: tgLeaderUid,
          leaderName,
          memberUids: members,
          ...(convId ? { conversationId: convId } : {}),
          progressPct: Number(tgProgress),
          submissionTitle: tgSubTitle.trim(),
          ...(safeSubUrl ? { submissionUrl: safeSubUrl } : {}),
          status: tgStatus,
          createdBy: profile.uid,
          createdAt: now,
          updatedAt: now,
        });
      }
      setShowTaskGroupForm(false);
      onReload();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'student_groups');
    }
  };

  const handleDeleteTaskGroup = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'student_groups', id));
      onReload();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `student_groups/${id}`);
    }
  };

  // --- Jadwal Presentasi handlers ---
  const openCreatePres = () => {
    setEditingPres(null);
    setPCourseId(courses[0]?.id ?? '');
    setPCourseName(courses[0]?.name ?? '');
    setPClassName('Semester I Kelas B');
    setPGroupId(studentGroups[0]?.id ?? '');
    setPGroupName(studentGroups[0]?.name ?? '');
    setPTitle('');
    setPDate('2027-01-15');
    setPStartTime('13:00');
    setPEndTime('14:00');
    setPRoom('A-4');
    setPExaminerName(profile.fullName);
    setPOrderNo(presentations.length + 1);
    setPNotes('');
    setPStatus('terjadwal');
    setShowPresForm(true);
  };

  const openEditPres = (p: PresentationItem) => {
    setEditingPres(p);
    setPCourseId(p.courseId ?? '');
    setPCourseName(p.courseName);
    setPClassName(p.className);
    setPGroupId(p.groupId ?? '');
    setPGroupName(p.groupName);
    setPTitle(p.title);
    setPDate(p.date);
    setPStartTime(p.startTime);
    setPEndTime(p.endTime);
    setPRoom(p.room);
    setPExaminerName(p.examinerName ?? '');
    setPOrderNo(p.orderNo);
    setPNotes(p.notes ?? '');
    setPStatus(p.status);
    setShowPresForm(true);
  };

  const handleSavePresentation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pCourseName.trim() || !pGroupName.trim() || !pTitle.trim()) return;
    try {
      const now = serverTimestamp();
      const base = {
        ...(pCourseId ? { courseId: pCourseId } : {}),
        courseName: pCourseName.trim(),
        className: pClassName.trim(),
        ...(pGroupId ? { groupId: pGroupId } : {}),
        groupName: pGroupName.trim(),
        title: pTitle.trim(),
        date: pDate,
        startTime: pStartTime,
        endTime: pEndTime,
        room: pRoom.trim() || 'A-4',
        examinerUid: profile.uid,
        examinerName: pExaminerName.trim() || profile.fullName,
        orderNo: Number(pOrderNo) || 1,
        notes: pNotes.trim(),
        status: pStatus,
        updatedAt: now,
      };
      if (editingPres) {
        await updateDoc(doc(db, 'presentations', editingPres.id), base);
      } else {
        await addDoc(collection(db, 'presentations'), {
          ...base,
          createdAt: now,
        });
      }
      if (isStaff) {
        await addDoc(collection(db, 'notifications'), {
          targetUid: 'all',
          title: editingPres ? 'Perubahan Jadwal Presentasi' : 'Jadwal Presentasi Baru',
          message: `${pGroupName.trim()} · ${pCourseName.trim()} pada ${formatDateId(pDate)} ${pStartTime}–${pEndTime} (${pRoom.trim() || 'A-4'}).`,
          category: 'Presentasi',
          isRead: false,
          linkTab: 'connect',
          createdAt: now,
        }).catch(() => {
          // non-blocking notification
        });
        await addDoc(collection(db, 'admin_activity_logs'), {
          actorUid: profile.uid,
          actorEmail: profile.email,
          actorName: profile.fullName,
          action: editingPres ? 'UPDATE_JADWAL_PRESENTASI' : 'CREATE_JADWAL_PRESENTASI',
          targetType: 'presentations',
          targetId: editingPres?.id || pGroupName.trim(),
          details: `${pTitle.trim()} — ${pGroupName.trim()} (${formatDateId(pDate)})`,
          createdAt: now,
        }).catch(() => {});
      }
      setShowPresForm(false);
      onReload();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'presentations');
    }
  };

  const handleSavePresentationGrade = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedGradePres || !isStaff) return;
    setSavingGrade(true);
    try {
      const groupScore =
        Math.round(((gMastery + gExplanation + gTeamwork + gQuality + gQa) / 5) * 10) / 10;
      const entry: PresentationGradeHistoryEntry = {
        at: new Date().toISOString(),
        byUid: profile.uid,
        byName: profile.fullName,
        groupScore,
        comment: gComment.trim(),
      };
      const nextHistory = [...(selectedGradePres.gradeHistory ?? []), entry].slice(-30);
      await updateDoc(doc(db, 'presentations', selectedGradePres.id), {
        masteryScore: Number(gMastery),
        explanationScore: Number(gExplanation),
        teamworkScore: Number(gTeamwork),
        qualityScore: Number(gQuality),
        qaScore: Number(gQa),
        groupScore,
        individualScores: gIndividuals,
        comment: gComment.trim(),
        gradeHistory: nextHistory,
        status: 'selesai',
        updatedAt: serverTimestamp(),
      });
      onReload();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `presentations/${selectedGradePres.id}`);
    } finally {
      setSavingGrade(false);
    }
  };

  const presMonthCells = useMemo(() => {
    const firstDay = new Date(presCalYear, presCalMonth, 1);
    const startWeekday = firstDay.getDay();
    const totalDays = new Date(presCalYear, presCalMonth + 1, 0).getDate();
    const cells: { day: number | null; iso: string | null }[] = [];
    for (let i = 0; i < startWeekday; i++) cells.push({ day: null, iso: null });
    for (let d = 1; d <= totalDays; d++) {
      cells.push({
        day: d,
        iso: `${presCalYear}-${String(presCalMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
      });
    }
    return cells;
  }, [presCalYear, presCalMonth]);

  const sortedPresentations = useMemo(
    () =>
      [...presentations].sort(
        (a, b) => a.date.localeCompare(b.date) || a.orderNo - b.orderNo
      ),
    [presentations]
  );

  const selectedGradeGroup = useMemo(() => {
    if (!selectedGradePres?.groupId) return null;
    return studentGroups.find((g) => g.id === selectedGradePres.groupId) ?? null;
  }, [selectedGradePres, studentGroups]);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            Campus Connect
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
            Komunikasi internal kampus, grup kelas, kelompok tugas, jadwal & penilaian presentasi.
          </p>
        </div>

        <div className="flex gap-1 p-1 bg-slate-200/70 dark:bg-slate-800/80 rounded-lg overflow-x-auto">
          {(
            [
              { id: 'chat', label: 'Chat & Grup', icon: MessageSquare },
              { id: 'groups', label: 'Kelompok Tugas', icon: Users },
              { id: 'presentations', label: 'Presentasi', icon: CalendarDays },
              { id: 'grading', label: 'Penilaian', icon: Award },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => setSubTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap transition-colors ${
                  subTab === tab.id
                    ? 'bg-white dark:bg-[#0F1A2E] text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {chatNotice && (
        <div className="p-3 rounded-lg bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900 text-xs text-blue-800 dark:text-blue-200 flex items-center justify-between gap-2">
          <span>{chatNotice}</span>
          <button onClick={() => setChatNotice('')} aria-label="Tutup pemberitahuan">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* SUBTAB 1: CHAT & GRUP */}
      {subTab === 'chat' && (
        <div className="grid lg:grid-cols-12 gap-4 min-h-[560px]">
          {/* Conversation list */}
          <div className="lg:col-span-4 bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl flex flex-col overflow-hidden">
            <div className="p-3.5 border-b border-slate-200 dark:border-slate-800 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-bold text-slate-900 dark:text-white">Percakapan</p>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => setShowNewDirect(true)}
                    className="px-2.5 py-1.5 rounded-lg bg-[#0F2342] text-white text-[11px] font-medium hover:bg-[#16315A]"
                  >
                    + Chat
                  </button>
                  <button
                    onClick={() => setShowNewGroup(true)}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    + Grup
                  </button>
                </div>
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={convSearch}
                  onChange={(e) => setConvSearch(e.target.value)}
                  placeholder="Cari chat atau grup..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/50 text-slate-900 dark:text-white"
                />
              </div>

              <div className="flex gap-1 text-xs">
                <button
                  onClick={() => setChatFilter('aktif')}
                  className={`flex-1 py-1 rounded-md font-medium ${
                    chatFilter === 'aktif'
                      ? 'bg-[#0F2342] text-white'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  Aktif
                </button>
                <button
                  onClick={() => setChatFilter('arsip')}
                  className={`flex-1 py-1 rounded-md font-medium ${
                    chatFilter === 'arsip'
                      ? 'bg-[#0F2342] text-white'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  Diarsipkan
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/70">
              {filteredConversations.map((c) => {
                const selected = c.id === activeConvId;
                const isPinned = (c.pinnedByUids ?? []).includes(profile.uid);
                const title = getConvTitle(c);
                return (
                  <button
                    key={c.id}
                    onClick={() => setActiveConvId(c.id)}
                    className={`w-full text-left p-3.5 flex items-start gap-3 transition-colors ${
                      selected
                        ? 'bg-slate-100 dark:bg-slate-800/80'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    {c.photoUrl && sanitizeUrl(c.photoUrl) ? (
                      <img
                        src={sanitizeUrl(c.photoUrl)}
                        alt={title}
                        className="w-10 h-10 rounded-full object-cover shrink-0 border border-slate-200 dark:border-slate-700"
                      />
                    ) : (
                      <div
                        className={`w-10 h-10 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                          c.type === 'group'
                            ? 'bg-emerald-700 text-white'
                            : 'bg-[#0F2342] text-[#D4B04C]'
                        }`}
                      >
                        {getInitials(title)}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {title}
                        </p>
                        {isPinned && <Pin className="w-3 h-3 text-[#B8922E] shrink-0" />}
                      </div>
                      {c.type === 'group' && c.category && (
                        <p className="text-[10px] text-[#9F7C1F] dark:text-[#D4B04C] truncate">
                          {c.category}
                        </p>
                      )}
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {c.lastMessageText || 'Belum ada pesan'}
                      </p>
                    </div>
                  </button>
                );
              })}

              {filteredConversations.length === 0 && (
                <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                  <MessageSquare className="w-6 h-6 mx-auto mb-2 opacity-50" />
                  Belum ada percakapan di daftar ini. Klik + Chat atau + Grup untuk memulai.
                </div>
              )}
            </div>
          </div>

          {/* Message Room */}
          <div className="lg:col-span-8 bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl flex flex-col overflow-hidden">
            {activeConv ? (
              <>
                {/* Room Header (NO voice/video call buttons) */}
                <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                      {getConvTitle(activeConv)}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {typingOthers.length > 0
                        ? `${typingOthers.join(', ')} sedang mengetik...`
                        : activeConv.type === 'group'
                        ? `${activeConv.category || 'Grup'} · ${activeConv.participantUids.length} anggota`
                        : 'Chat Pribadi'}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => setShowMsgSearch((v) => !v)}
                      className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                      title="Cari pesan"
                      aria-label="Cari pesan"
                    >
                      <Search className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => void handleTogglePinConv(activeConv)}
                      className={`p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 ${
                        (activeConv.pinnedByUids ?? []).includes(profile.uid)
                          ? 'text-[#B8922E]'
                          : 'text-slate-500'
                      }`}
                      title="Sematkan percakapan"
                      aria-label="Sematkan percakapan"
                    >
                      <Pin className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => void handleToggleArchiveConv(activeConv)}
                      className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                      title="Arsipkan percakapan"
                      aria-label="Arsipkan percakapan"
                    >
                      <Archive className="w-4 h-4" />
                    </button>
                    {activeConv.type === 'group' &&
                      ((activeConv.adminUids ?? []).includes(profile.uid) || isAdmin) && (
                        <button
                          onClick={handleOpenManageGroup}
                          className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                          title="Kelola grup"
                          aria-label="Kelola grup"
                        >
                          <Settings2 className="w-4 h-4" />
                        </button>
                      )}
                    <button
                      onClick={() =>
                        setShowReportModal({
                          targetType: 'user',
                          targetId: activeConv.id,
                          targetOwnerUid: activeConv.participantUids.find((u) => u !== profile.uid),
                          label: `percakapan ${getConvTitle(activeConv)}`,
                        })
                      }
                      className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                      title="Laporkan"
                      aria-label="Laporkan percakapan"
                    >
                      <Flag className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {showMsgSearch && (
                  <div className="px-4 py-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40">
                    <input
                      value={msgSearch}
                      onChange={(e) => setMsgSearch(e.target.value)}
                      placeholder="Cari isi pesan dalam percakapan ini..."
                      className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1A2E] text-slate-900 dark:text-white"
                    />
                  </div>
                )}

                {pinnedMessages.length > 0 && (
                  <div className="px-4 py-2 border-b border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 flex items-center gap-2 text-xs text-amber-900 dark:text-amber-200">
                    <Pin className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate font-medium">
                      Disematkan: {pinnedMessages[pinnedMessages.length - 1].text || 'Lampiran'}
                    </span>
                  </div>
                )}

                {/* Messages stream */}
                <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50/60 dark:bg-[#08101E]/60 max-h-[420px]">
                  {filteredMessages.map((m) => {
                    const isMe = m.senderUid === profile.uid;
                    const readOthers = (m.readByUids ?? []).filter((u) => u !== m.senderUid).length;
                    const safeMedia = sanitizeUrl(m.mediaUrl);
                    return (
                      <div
                        key={m.id}
                        className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}
                      >
                        <div
                          className={`group max-w-[85%] sm:max-w-[75%] rounded-2xl px-3.5 py-2.5 border ${
                            isMe
                              ? 'bg-[#0F2342] border-[#0F2342] text-white'
                              : 'bg-white dark:bg-[#0F1A2E] border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100'
                          }`}
                        >
                          {!isMe && activeConv.type === 'group' && (
                            <p className="text-[10px] font-bold text-[#9F7C1F] dark:text-[#D4B04C] mb-0.5">
                              {m.senderName}
                            </p>
                          )}

                          {m.forwardedFrom && (
                            <p className={`text-[10px] italic mb-1 ${isMe ? 'text-slate-300' : 'text-slate-500'}`}>
                              Diteruskan dari {m.forwardedFrom}
                            </p>
                          )}

                          {m.replyToPreview && (
                            <div
                              className={`text-[11px] px-2.5 py-1.5 rounded-lg mb-1.5 border ${
                                isMe
                                  ? 'bg-white/10 border-white/15 text-slate-200'
                                  : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              {m.replyToPreview}
                            </div>
                          )}

                          {m.messageType === 'image' && safeMedia && !m.isDeleted && (
                            <img
                              src={safeMedia}
                              alt={m.fileName || 'Foto kiriman'}
                              className="rounded-lg max-h-56 w-auto mb-1.5 object-cover"
                            />
                          )}

                          {m.messageType === 'video' && safeMedia && !m.isDeleted && (
                            <video
                              src={safeMedia}
                              controls
                              className="rounded-lg max-h-56 w-full mb-1.5 bg-black"
                            />
                          )}

                          {m.messageType === 'document' && safeMedia && !m.isDeleted && (
                            <a
                              href={safeMedia}
                              target="_blank"
                              rel="noopener noreferrer"
                              className={`flex items-center gap-2 text-xs underline mb-1.5 ${
                                isMe ? 'text-[#D4B04C]' : 'text-blue-700 dark:text-blue-400'
                              }`}
                            >
                              <FileText className="w-4 h-4 shrink-0" />
                              {m.fileName || 'Buka Dokumen / PDF'}
                            </a>
                          )}

                          {m.messageType === 'voice' && !m.isDeleted && (
                            <div className="flex items-center gap-2 mb-1">
                              <Mic className="w-4 h-4 shrink-0 text-[#D4B04C]" />
                              {safeMedia ? (
                                <audio src={safeMedia} controls className="h-8 max-w-[200px]" />
                              ) : (
                                <span className="text-xs">{m.fileName || 'Pesan suara'}</span>
                              )}
                            </div>
                          )}

                          {m.text && (
                            <p
                              className={`text-sm whitespace-pre-wrap break-words ${
                                m.isDeleted ? 'italic opacity-70' : ''
                              }`}
                            >
                              {m.text}
                            </p>
                          )}

                          <div
                            className={`flex items-center justify-end gap-1.5 mt-1 text-[10px] ${
                              isMe ? 'text-slate-300' : 'text-slate-400'
                            }`}
                          >
                            {m.isPinned && <Pin className="w-2.5 h-2.5 text-[#D4B04C]" />}
                            {m.isEdited && <span>diedit</span>}
                            <span className="tabular-nums">{formatTimestampId(m.createdAt)}</span>
                            {isMe &&
                              (readOthers > 0 ? (
                                <CheckCheck className="w-3.5 h-3.5 text-[#D4B04C]" />
                              ) : (
                                <Check className="w-3.5 h-3.5" />
                              ))}
                          </div>
                        </div>

                        {/* Emoji reactions */}
                        {m.reactions && Object.keys(m.reactions).length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-1">
                            {Object.entries(m.reactions).map(([em, users]) => (
                              <button
                                key={em}
                                onClick={() => void handleToggleReaction(m, em)}
                                className="px-1.5 py-0.5 rounded-full text-[11px] bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-700"
                              >
                                {em} {users.length}
                              </button>
                            ))}
                          </div>
                        )}

                        {/* Quick actions */}
                        {!m.isDeleted && (
                          <div className="flex items-center gap-1 mt-1 opacity-80 hover:opacity-100">
                            {REACTION_EMOJIS.slice(0, 3).map((em) => (
                              <button
                                key={em}
                                onClick={() => void handleToggleReaction(m, em)}
                                className="text-[11px] px-1 hover:scale-110 transition-transform"
                                title={`Reaksi ${em}`}
                              >
                                {em}
                              </button>
                            ))}
                            <button
                              onClick={() => setReplyingTo(m)}
                              className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                              title="Balas"
                            >
                              <Reply className="w-3 h-3" />
                            </button>
                            <button
                              onClick={() => setForwardingMsg(m)}
                              className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                              title="Teruskan"
                            >
                              <Forward className="w-3 h-3" />
                            </button>
                            <button
                              onClick={() => void handleTogglePinMessage(m)}
                              className="p-1 text-slate-400 hover:text-[#B8922E]"
                              title={m.isPinned ? 'Lepas sematan' : 'Sematkan'}
                            >
                              <Pin className="w-3 h-3" />
                            </button>
                            {isMe && m.messageType === 'text' && (
                              <button
                                onClick={() => {
                                  setEditingMsg(m);
                                  setDraftText(m.text ?? '');
                                }}
                                className="p-1 text-slate-400 hover:text-blue-600"
                                title="Edit pesan"
                              >
                                <Edit3 className="w-3 h-3" />
                              </button>
                            )}
                            {isMe && (
                              <button
                                onClick={() => void handleSoftDeleteMessage(m)}
                                className="p-1 text-slate-400 hover:text-red-600"
                                title="Hapus pesan"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                  <div ref={messagesEndRef} />
                </div>

                {/* Reply / Edit / Status reply preview bar */}
                {(replyingTo || editingMsg || pendingStatusRef) && (
                  <div className="px-4 py-2 border-t border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900/60 flex items-center justify-between gap-2 text-xs">
                    <span className="truncate text-slate-700 dark:text-slate-200">
                      {editingMsg
                        ? `Mengedit: ${editingMsg.text}`
                        : pendingStatusRef
                        ? `Membalas status ${pendingStatusRef.ownerName}: ${pendingStatusRef.preview}`
                        : `Membalas ${replyingTo?.senderName}: ${replyingTo?.text || 'Lampiran'}`}
                    </span>
                    <button
                      onClick={() => {
                        setReplyingTo(null);
                        setEditingMsg(null);
                        setPendingStatusRef(null);
                      }}
                      className="text-slate-500 hover:text-slate-900 dark:hover:text-white"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )}

                {/* Attachment URL bar */}
                {attachType !== 'text' && (
                  <div className="px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 space-y-2">
                    <div className="flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-300">
                      <span>
                        Lampiran:{' '}
                        {attachType === 'image'
                          ? 'Foto (URL HTTPS)'
                          : attachType === 'video'
                          ? 'Video (URL HTTPS)'
                          : attachType === 'document'
                          ? 'Dokumen / PDF (URL HTTPS)'
                          : 'Pesan Suara'}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setAttachType('text');
                          setAttachUrl('');
                          setAttachName('');
                        }}
                        className="text-slate-400 hover:text-slate-700"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    {attachType === 'voice' && recordedAudioUrl && (
                      <div className="space-y-1">
                        <audio src={recordedAudioUrl} controls className="w-full h-9" />
                        <p className="text-[10px] text-slate-500">
                          Rekaman lokal siap pratinjau. Untuk pengiriman lintas perangkat permanen, isi URL audio HTTPS di bawah bila tersedia.
                        </p>
                      </div>
                    )}
                    <div className="grid sm:grid-cols-2 gap-2">
                      <input
                        value={attachUrl}
                        onChange={(e) => setAttachUrl(e.target.value)}
                        placeholder="https://... (tautan media/dokumen)"
                        className="px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1A2E] text-slate-900 dark:text-white"
                      />
                      <input
                        value={attachName}
                        onChange={(e) => setAttachName(e.target.value)}
                        placeholder="Nama file / keterangan"
                        className="px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1A2E] text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>
                )}

                {/* Composer */}
                <form
                  onSubmit={(e) => void handleSendMessage(e)}
                  className="p-3 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2"
                >
                  <button
                    type="button"
                    onClick={() => setAttachType((t) => (t === 'image' ? 'text' : 'image'))}
                    className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                    title="Lampirkan foto"
                    aria-label="Lampirkan foto"
                  >
                    <ImageIcon className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setAttachType((t) => (t === 'document' ? 'text' : 'document'))}
                    className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                    title="Lampirkan dokumen atau video"
                    aria-label="Lampirkan dokumen"
                  >
                    <Paperclip className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={isRecording ? handleStopVoiceNote : () => void handleStartVoiceNote()}
                    className={`p-2 rounded-lg ${
                      isRecording
                        ? 'bg-red-600 text-white'
                        : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                    title={isRecording ? 'Hentikan rekaman suara' : 'Rekam pesan suara'}
                    aria-label="Pesan suara"
                  >
                    {isRecording ? <Square className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                  </button>
                  <input
                    value={draftText}
                    onChange={(e) => handleDraftChange(e.target.value)}
                    placeholder={
                      isRecording
                        ? `Merekam pesan suara... ${recordSeconds} dtk`
                        : 'Tulis pesan...'
                    }
                    className="flex-1 min-w-0 px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0F2342]"
                  />
                  <button
                    type="submit"
                    disabled={sendingMsg}
                    className="inline-flex items-center justify-center p-2.5 rounded-lg bg-[#0F2342] hover:bg-[#16315A] text-white disabled:opacity-60"
                    aria-label="Kirim pesan"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </form>
              </>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center p-10 text-center text-slate-500 dark:text-slate-400">
                <MessageSquare className="w-10 h-10 mb-3 opacity-40" />
                <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                  Pilih percakapan atau buat chat baru
                </p>
                <p className="text-xs mt-1 max-w-xs">
                  Kirim pesan teks, foto, video, dokumen PDF, dan pesan suara ke sesama mahasiswa maupun dosen.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUBTAB 2: KELOMPOK TUGAS */}
      {subTab === 'groups' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Kelompok Tugas Mahasiswa
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Kelola anggota, ketua kelompok, tautan dokumen, progres pengerjaan, dan chat khusus kelompok.
              </p>
            </div>
            <button
              onClick={openCreateTaskGroup}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0F2342] text-white text-xs font-semibold hover:bg-[#16315A] whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Buat Kelompok
            </button>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {studentGroups.map((g) => {
              const canEdit = isStaff || g.memberUids.includes(profile.uid);
              const safeSub = sanitizeUrl(g.submissionUrl);
              return (
                <div
                  key={g.id}
                  className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col gap-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs text-[#9F7C1F] dark:text-[#D4B04C] font-medium truncate">
                        {g.courseName} · {g.className}
                      </p>
                      <h3 className="text-base font-bold text-slate-900 dark:text-white truncate mt-0.5">
                        {g.name}
                      </h3>
                    </div>
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 shrink-0">
                      {statusLabelId(g.status)}
                    </span>
                  </div>

                  {g.description && (
                    <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                      {g.description}
                    </p>
                  )}

                  <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1">
                    <p>
                      Ketua: <strong className="text-slate-900 dark:text-white">{g.leaderName}</strong>
                    </p>
                    <p>Anggota: {g.memberUids.length} orang</p>
                  </div>

                  <div>
                    <div className="flex justify-between text-[11px] mb-1">
                      <span className="text-slate-500">Progres Tugas</span>
                      <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                        {g.progressPct}%
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-[#0F2342] dark:bg-[#D4B04C] transition-all"
                        style={{ width: `${g.progressPct}%` }}
                      />
                    </div>
                  </div>

                  {g.submissionTitle && (
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      Hasil:{' '}
                      {safeSub ? (
                        <a
                          href={safeSub}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-blue-700 dark:text-blue-400 underline"
                        >
                          {g.submissionTitle}
                        </a>
                      ) : (
                        g.submissionTitle
                      )}
                    </p>
                  )}

                  <div className="mt-auto pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2">
                    {g.conversationId && (
                      <button
                        onClick={() => {
                          setActiveConvId(g.conversationId!);
                          setSubTab('chat');
                        }}
                        className="flex-1 py-1.5 px-3 rounded-lg bg-[#0F2342] text-white text-xs font-medium"
                      >
                        Chat Kelompok
                      </button>
                    )}
                    {canEdit && (
                      <button
                        onClick={() => openEditTaskGroup(g)}
                        className="py-1.5 px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200"
                      >
                        Kelola
                      </button>
                    )}
                    {(isStaff || g.createdBy === profile.uid) && (
                      <button
                        onClick={() => void handleDeleteTaskGroup(g.id)}
                        className="p-1.5 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg"
                        aria-label="Hapus kelompok"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {studentGroups.length === 0 && (
            <div className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center text-sm text-slate-500 dark:text-slate-400">
              <Layers className="w-7 h-7 mx-auto mb-2 opacity-50" />
              Belum ada kelompok tugas. Klik Buat Kelompok untuk mulai berkolaborasi.
            </div>
          )}
        </div>
      )}

      {/* SUBTAB 3: JADWAL PRESENTASI */}
      {subTab === 'presentations' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex gap-1 p-1 bg-slate-200/70 dark:bg-slate-800/70 rounded-lg">
              {(
                [
                  { id: 'list', label: 'Daftar' },
                  { id: 'week', label: 'Mingguan' },
                  { id: 'month', label: 'Bulanan' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  onClick={() => setPresViewMode(m.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md ${
                    presViewMode === m.id
                      ? 'bg-white dark:bg-[#0F1A2E] text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
            {isStaff && (
              <button
                onClick={openCreatePres}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0F2342] text-white text-xs font-semibold hover:bg-[#16315A]"
              >
                <Plus className="w-4 h-4" />
                Jadwalkan Presentasi
              </button>
            )}
          </div>

          {presViewMode === 'list' && (
            <div className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-900/50 border-b border-slate-200 dark:border-slate-800 text-left text-xs text-slate-500">
                      <th className="py-3 px-4 font-medium">Urutan</th>
                      <th className="py-3 px-4 font-medium">Kelompok & Judul</th>
                      <th className="py-3 px-4 font-medium">Tanggal & Jam</th>
                      <th className="py-3 px-4 font-medium">Ruang & Penguji</th>
                      <th className="py-3 px-4 font-medium">Status</th>
                      {isStaff && <th className="py-3 px-4 font-medium text-right">Aksi</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {sortedPresentations.map((p) => (
                      <tr key={p.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                        <td className="py-3 px-4 font-mono tabular-nums font-bold text-[#0F2342] dark:text-[#D4B04C]">
                          #{p.orderNo}
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-semibold text-slate-900 dark:text-white">{p.title}</p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {p.groupName} · {p.courseName} · {p.className}
                          </p>
                        </td>
                        <td className="py-3 px-4 text-xs whitespace-nowrap">
                          <p className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                            {formatDateId(p.date)}
                          </p>
                          <p className="font-mono text-slate-500 tabular-nums">
                            {p.startTime} – {p.endTime}
                          </p>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-700 dark:text-slate-300">
                          <p className="font-semibold">{p.room}</p>
                          <p className="text-slate-500">{p.examinerName || '-'}</p>
                        </td>
                        <td className="py-3 px-4 text-xs font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap">
                          {statusLabelId(p.status)}
                          {typeof p.groupScore === 'number' && (
                            <span className="ml-2 font-mono font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                              {p.groupScore}
                            </span>
                          )}
                        </td>
                        {isStaff && (
                          <td className="py-3 px-4 text-right whitespace-nowrap space-x-2">
                            <button
                              onClick={() => openEditPres(p)}
                              className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline"
                            >
                              Ubah
                            </button>
                            <button
                              onClick={() => {
                                setSelectedGradePresId(p.id);
                                setSubTab('grading');
                              }}
                              className="text-xs font-medium text-[#9F7C1F] dark:text-[#D4B04C] hover:underline"
                            >
                              Nilai
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {sortedPresentations.length === 0 && (
                <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
                  Belum ada jadwal presentasi tercatat.
                </div>
              )}
            </div>
          )}

          {presViewMode === 'week' && (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'].map((day) => {
                const items = sortedPresentations.filter((p) => getDayNameId(p.date) === day);
                return (
                  <div
                    key={day}
                    className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-4"
                  >
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white pb-2 mb-3 border-b border-slate-100 dark:border-slate-800">
                      {day}
                    </h3>
                    {items.length === 0 ? (
                      <p className="text-xs text-slate-400">Tidak ada presentasi.</p>
                    ) : (
                      <div className="space-y-3">
                        {items.map((item) => (
                          <div key={item.id} className="text-xs space-y-0.5">
                            <p className="font-semibold text-slate-900 dark:text-white">
                              #{item.orderNo} {item.groupName}
                            </p>
                            <p className="text-slate-600 dark:text-slate-300">{item.title}</p>
                            <p className="font-mono text-slate-500 tabular-nums">
                              {formatDateId(item.date)} · {item.startTime}–{item.endTime} · {item.room}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {presViewMode === 'month' && (
            <div className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  {MONTH_NAMES_ID[presCalMonth]} {presCalYear}
                </h3>
                <div className="flex gap-1">
                  <button
                    onClick={() => {
                      if (presCalMonth === 0) {
                        setPresCalMonth(11);
                        setPresCalYear((y) => y - 1);
                      } else setPresCalMonth((m) => m - 1);
                    }}
                    className="p-2 rounded-lg border border-slate-200 dark:border-slate-700"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => {
                      if (presCalMonth === 11) {
                        setPresCalMonth(0);
                        setPresCalYear((y) => y + 1);
                      } else setPresCalMonth((m) => m + 1);
                    }}
                    className="p-2 rounded-lg border border-slate-200 dark:border-slate-700"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-600 dark:text-slate-400 mb-3 pb-2.5 border-b border-slate-100 dark:border-slate-800">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-red-600 inline-block" />
                  Libur Nasional / Minggu
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-amber-500 inline-block" />
                  Cuti Bersama
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-[#0F2342] inline-block" />
                  Presentasi
                </span>
              </div>
              <div className="grid grid-cols-7 gap-1 text-center text-xs mb-2">
                {['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'].map((d, i) => (
                  <div key={d} className={i === 0 ? 'text-red-600 dark:text-red-400 font-semibold' : 'text-slate-500'}>{d}</div>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-1">
                {presMonthCells.map((cell, idx) => {
                  const dayEvents = cell.iso
                    ? sortedPresentations.filter((p) => p.date === cell.iso)
                    : [];
                  const holiday = getIndonesiaHoliday(cell.iso);
                  const isSunday = isSundayIso(cell.iso);
                  const isNationalHoliday = holiday?.type === 'nasional';
                  const isCutiBersama = holiday?.type === 'cuti_bersama';
                  return (
                    <div
                      key={idx}
                      className={`min-h-[72px] p-1.5 rounded-lg border text-left ${
                        !cell.day
                          ? 'border-transparent'
                          : isNationalHoliday
                          ? 'border-red-200 dark:border-red-900/70 bg-red-50/70 dark:bg-red-950/25'
                          : isCutiBersama
                          ? 'border-amber-200 dark:border-amber-900/70 bg-amber-50/70 dark:bg-amber-950/25'
                          : 'border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/20'
                      }`}
                    >
                      {cell.day && (
                        <>
                          <p
                            className={`text-[11px] font-mono tabular-nums font-semibold mb-1 ${
                              isNationalHoliday || isSunday
                                ? 'text-red-600 dark:text-red-400'
                                : isCutiBersama
                                ? 'text-amber-700 dark:text-amber-300'
                                : 'text-slate-500'
                            }`}
                          >
                            {cell.day}
                          </p>
                          {holiday && (
                            <div
                              className={`text-[9px] font-semibold px-1.5 py-0.5 rounded truncate mb-0.5 ${
                                isNationalHoliday
                                  ? 'bg-red-600 text-white'
                                  : 'bg-amber-500 text-white'
                              }`}
                              title={holiday.name}
                            >
                              {holiday.shortName}
                            </div>
                          )}
                          {dayEvents.map((ev) => (
                            <div
                              key={ev.id}
                              className="text-[10px] px-1.5 py-0.5 rounded bg-[#0F2342] text-white truncate mb-0.5"
                            >
                              {ev.groupName}
                            </div>
                          ))}
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
              {(() => {
                const presHolidays = getIndonesiaHolidaysForMonth(presCalYear, presCalMonth);
                if (presHolidays.length === 0) return null;
                return (
                  <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {presHolidays.map((h) => (
                      <div
                        key={h.date}
                        className={`px-2.5 py-1.5 rounded-lg border text-[11px] ${
                          h.type === 'nasional'
                            ? 'bg-red-50/70 dark:bg-red-950/25 border-red-200 dark:border-red-900/60'
                            : 'bg-amber-50/70 dark:bg-amber-950/25 border-amber-200 dark:border-amber-900/60'
                        }`}
                      >
                        <p
                          className={`font-mono font-semibold tabular-nums ${
                            h.type === 'nasional'
                              ? 'text-red-700 dark:text-red-400'
                              : 'text-amber-800 dark:text-amber-300'
                          }`}
                        >
                          {formatDateId(h.date)} · {h.type === 'nasional' ? 'Libur Nasional' : 'Cuti Bersama'}
                        </p>
                        <p className="text-slate-700 dark:text-slate-200 truncate">{h.name}</p>
                      </div>
                    ))}
                  </div>
                );
              })()}
            </div>
          )}
        </div>
      )}

      {/* SUBTAB 4: PENILAIAN PRESENTASI */}
      {subTab === 'grading' && (
        <div className="grid lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white mb-2">
              Daftar Presentasi
            </h2>
            {sortedPresentations.map((p) => (
              <button
                key={p.id}
                onClick={() => setSelectedGradePresId(p.id)}
                className={`w-full text-left p-3 rounded-lg border transition-colors ${
                  selectedGradePresId === p.id
                    ? 'border-[#0F2342] bg-slate-100 dark:border-[#D4B04C] dark:bg-slate-800/70'
                    : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                    #{p.orderNo} · {p.groupName}
                  </p>
                  {typeof p.groupScore === 'number' && (
                    <span className="font-mono text-xs font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                      {p.groupScore}
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                  {p.title} · {p.courseName}
                </p>
              </button>
            ))}
            {sortedPresentations.length === 0 && (
              <p className="text-xs text-slate-500 py-8 text-center">
                Belum ada jadwal presentasi untuk dinilai.
              </p>
            )}
          </div>

          <div className="lg:col-span-7 bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            {selectedGradePres ? (
              <form onSubmit={(e) => void handleSavePresentationGrade(e)} className="space-y-4">
                <div className="pb-3 border-b border-slate-200 dark:border-slate-800">
                  <p className="text-xs text-[#9F7C1F] dark:text-[#D4B04C] font-medium">
                    {selectedGradePres.courseName} · {selectedGradePres.className}
                  </p>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                    {selectedGradePres.title} ({selectedGradePres.groupName})
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {formatDateId(selectedGradePres.date)} · {selectedGradePres.startTime}–{selectedGradePres.endTime} · Ruang {selectedGradePres.room}
                  </p>
                </div>

                <div className="grid sm:grid-cols-2 gap-3 text-xs">
                  {[
                    { label: 'Penguasaan Materi', val: gMastery, set: setGMastery },
                    { label: 'Kemampuan Menjelaskan', val: gExplanation, set: setGExplanation },
                    { label: 'Kerja Sama Kelompok', val: gTeamwork, set: setGTeamwork },
                    { label: 'Kualitas Presentasi', val: gQuality, set: setGQuality },
                    { label: 'Kemampuan Menjawab Pertanyaan', val: gQa, set: setGQa },
                  ].map((item) => (
                    <div key={item.label} className="space-y-1">
                      <div className="flex justify-between">
                        <span className="font-medium text-slate-700 dark:text-slate-300">
                          {item.label}
                        </span>
                        <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                          {item.val}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        disabled={!isStaff}
                        value={item.val}
                        onChange={(e) => item.set(Number(e.target.value))}
                        className="w-full accent-[#0F2342] dark:accent-[#D4B04C]"
                      />
                    </div>
                  ))}
                  <div className="rounded-lg bg-slate-100 dark:bg-slate-800/70 p-3 flex items-center justify-between">
                    <span className="font-semibold text-slate-700 dark:text-slate-200">
                      Nilai Kelompok
                    </span>
                    <span className="text-xl font-mono font-bold tabular-nums text-[#0F2342] dark:text-[#D4B04C]">
                      {Math.round(((gMastery + gExplanation + gTeamwork + gQuality + gQa) / 5) * 10) / 10}
                    </span>
                  </div>
                </div>

                {selectedGradeGroup && (
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Nilai Individu Anggota
                    </p>
                    <div className="grid sm:grid-cols-2 gap-2">
                      {selectedGradeGroup.memberUids.map((uid) => (
                        <div
                          key={uid}
                          className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs"
                        >
                          <span className="truncate text-slate-800 dark:text-slate-200">
                            {contactMap.get(uid)?.name || uid.slice(0, 10)}
                          </span>
                          <input
                            type="number"
                            min={0}
                            max={100}
                            disabled={!isStaff}
                            value={gIndividuals[uid] ?? ''}
                            onChange={(e) =>
                              setGIndividuals((prev) => ({
                                ...prev,
                                [uid]: Number(e.target.value),
                              }))
                            }
                            placeholder="0-100"
                            className="w-16 px-2 py-1 rounded border border-slate-300 dark:border-slate-600 bg-transparent font-mono tabular-nums text-right"
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Komentar Dosen / Penguji
                  </label>
                  <textarea
                    rows={3}
                    disabled={!isStaff}
                    value={gComment}
                    onChange={(e) => setGComment(e.target.value)}
                    placeholder="Masukan penyampaian, kedalaman materi, atau catatan revisi..."
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-slate-900 dark:text-white"
                  />
                </div>

                {isStaff && (
                  <button
                    type="submit"
                    disabled={savingGrade}
                    className="px-4 py-2 rounded-lg bg-[#0F2342] hover:bg-[#16315A] text-white text-xs font-semibold disabled:opacity-60"
                  >
                    {savingGrade ? 'Menyimpan...' : 'Simpan Penilaian Presentasi'}
                  </button>
                )}

                {(selectedGradePres.gradeHistory ?? []).length > 0 && (
                  <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                      Riwayat Perubahan Nilai
                    </p>
                    <div className="space-y-1.5 text-xs text-slate-600 dark:text-slate-400">
                      {(selectedGradePres.gradeHistory ?? []).map((h, i) => (
                        <p key={i}>
                          <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                            {h.groupScore}
                          </span>{' '}
                          · {h.byName} · {new Date(h.at).toLocaleDateString('id-ID')}
                          {h.comment ? ` — ${h.comment}` : ''}
                        </p>
                      ))}
                    </div>
                  </div>
                )}
              </form>
            ) : (
              <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                Pilih jadwal presentasi di sebelah kiri untuk melihat atau memberikan penilaian.
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL: New Direct Chat */}
      {showNewDirect && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/55 flex items-center justify-center p-4"
          onClick={() => setShowNewDirect(false)}
        >
          <div
            className="w-full max-w-md bg-white dark:bg-[#0F1A2E] rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">Mulai Chat Pribadi</h3>
              <button onClick={() => setShowNewDirect(false)}><X className="w-4 h-4" /></button>
            </div>
            <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
              {contactList.map((c) => (
                <button
                  key={c.uid}
                  onClick={() => void handleOpenDirectChat(c.uid, c.name)}
                  className="w-full py-2.5 px-2 flex items-center gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/60 rounded-lg text-left"
                >
                  <div className="w-9 h-9 rounded-full bg-[#0F2342] text-[#D4B04C] text-xs font-bold flex items-center justify-center">
                    {getInitials(c.name)}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">{c.name}</p>
                    <p className="text-[11px] text-slate-500">{c.role || 'Kontak Kampus'}</p>
                  </div>
                </button>
              ))}
              {contactList.length === 0 && (
                <p className="py-8 text-center text-xs text-slate-500">
                  Belum ada kontak lain tersedia. Kontak otomatis muncul saat ada status kampus, kelompok, atau admin/dosen terdaftar.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Create Group Chat */}
      {showNewGroup && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/55 flex items-center justify-center p-4"
          onClick={() => setShowNewGroup(false)}
        >
          <form
            onSubmit={(e) => void handleCreateGroupChat(e)}
            className="w-full max-w-md bg-white dark:bg-[#0F1A2E] rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">Buat Grup Chat</h3>
              <button type="button" onClick={() => setShowNewGroup(false)}><X className="w-4 h-4" /></button>
            </div>
            <input
              required
              value={grpTitle}
              onChange={(e) => setGrpTitle(e.target.value)}
              placeholder="Nama grup (cth: Kelas PAI Sem. I B)"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-slate-900 dark:text-white"
            />
            <select
              value={grpCategory}
              onChange={(e) => setGrpCategory(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1A2E] text-slate-900 dark:text-white"
            >
              {GROUP_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>
            <input
              value={grpPhotoUrl}
              onChange={(e) => setGrpPhotoUrl(e.target.value)}
              placeholder="URL Foto Grup HTTPS (opsional)"
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-slate-900 dark:text-white"
            />
            <div className="space-y-1 max-h-40 overflow-y-auto border border-slate-200 dark:border-slate-700 rounded-lg p-2">
              <p className="text-[11px] font-medium text-slate-500 mb-1">Pilih Anggota:</p>
              {contactList.map((c) => (
                <label key={c.uid} className="flex items-center gap-2 text-xs py-1">
                  <input
                    type="checkbox"
                    checked={grpMembers.includes(c.uid)}
                    onChange={(e) =>
                      setGrpMembers((prev) =>
                        e.target.checked ? [...prev, c.uid] : prev.filter((u) => u !== c.uid)
                      )
                    }
                  />
                  <span className="truncate">{c.name}</span>
                </label>
              ))}
              {contactList.length === 0 && (
                <p className="text-[11px] text-slate-400">Hanya Anda saat ini; anggota dapat ditambahkan nanti.</p>
              )}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowNewGroup(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#0F2342] text-white text-xs font-semibold"
              >
                Buat Grup
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: Manage Group */}
      {showManageGroup && activeConv && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/55 flex items-center justify-center p-4"
          onClick={() => setShowManageGroup(false)}
        >
          <form
            onSubmit={(e) => void handleSaveManageGroup(e)}
            className="w-full max-w-md bg-white dark:bg-[#0F1A2E] rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-bold text-slate-900 dark:text-white">Kelola Grup</h3>
            <input
              required
              value={editGrpTitle}
              onChange={(e) => setEditGrpTitle(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-slate-900 dark:text-white"
            />
            <select
              value={editGrpCategory}
              onChange={(e) => setEditGrpCategory(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1A2E] text-slate-900 dark:text-white"
            >
              {GROUP_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>
            <div className="max-h-40 overflow-y-auto border border-slate-200 dark:border-slate-700 rounded-lg p-2 space-y-1">
              {contactList.map((c) => (
                <label key={c.uid} className="flex items-center gap-2 text-xs py-1">
                  <input
                    type="checkbox"
                    checked={editGrpMembers.includes(c.uid)}
                    onChange={(e) =>
                      setEditGrpMembers((prev) =>
                        e.target.checked ? [...prev, c.uid] : prev.filter((u) => u !== c.uid)
                      )
                    }
                  />
                  <span>{c.name}</span>
                </label>
              ))}
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowManageGroup(false)}
                className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs rounded-lg bg-[#0F2342] text-white font-semibold"
              >
                Simpan Perubahan
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: Forward Message */}
      {forwardingMsg && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/55 flex items-center justify-center p-4"
          onClick={() => setForwardingMsg(null)}
        >
          <div
            className="w-full max-w-sm bg-white dark:bg-[#0F1A2E] rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Teruskan Pesan ke...</h3>
            <div className="max-h-60 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
              {conversations.map((c) => (
                <button
                  key={c.id}
                  onClick={() => void handleForwardMessage(c)}
                  className="w-full py-2.5 text-left text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 px-2 rounded-lg"
                >
                  {getConvTitle(c)}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Report */}
      {showReportModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/55 flex items-center justify-center p-4"
          onClick={() => setShowReportModal(null)}
        >
          <form
            onSubmit={(e) => void handleSubmitReport(e)}
            className="w-full max-w-sm bg-white dark:bg-[#0F1A2E] rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Laporkan {showReportModal.label}
            </h3>
            <textarea
              required
              rows={3}
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              placeholder="Jelaskan alasan pelaporan..."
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

      {/* MODAL: Task Group Form */}
      {showTaskGroupForm && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/55 flex items-center justify-center p-4"
          onClick={() => setShowTaskGroupForm(false)}
        >
          <form
            onSubmit={(e) => void handleSaveTaskGroup(e)}
            className="w-full max-w-lg max-h-[85vh] overflow-y-auto bg-white dark:bg-[#0F1A2E] rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              {editingTaskGroup ? 'Kelola Kelompok Tugas' : 'Buat Kelompok Tugas'}
            </h3>
            <input
              required
              value={tgName}
              onChange={(e) => setTgName(e.target.value)}
              placeholder="Nama Kelompok (cth: Kelompok 1 — Fiqh Ibadah)"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent"
            />
            <div className="grid sm:grid-cols-2 gap-2">
              <select
                value={tgCourseId}
                onChange={(e) => {
                  setTgCourseId(e.target.value);
                  const c = courses.find((item) => item.id === e.target.value);
                  if (c) {
                    setTgCourseName(c.name);
                    setTgClassName(c.className);
                  }
                }}
                className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1A2E]"
              >
                <option value="">-- Pilih Mata Kuliah --</option>
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
              <input
                required
                value={tgCourseName}
                onChange={(e) => setTgCourseName(e.target.value)}
                placeholder="Nama Mata Kuliah"
                className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent"
              />
            </div>
            <div className="grid sm:grid-cols-2 gap-2">
              <input
                value={tgClassName}
                onChange={(e) => setTgClassName(e.target.value)}
                placeholder="Kelas"
                className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent"
              />
              <select
                value={tgStatus}
                onChange={(e) => setTgStatus(e.target.value as StudentGroupItem['status'])}
                className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1A2E]"
              >
                <option value="aktif">Aktif</option>
                <option value="selesai">Selesai</option>
                <option value="perlu_revisi">Perlu Revisi</option>
              </select>
            </div>
            <textarea
              rows={2}
              value={tgDesc}
              onChange={(e) => setTgDesc(e.target.value)}
              placeholder="Deskripsi atau topik tugas kelompok..."
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent"
            />
            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <span>Progres Pengerjaan</span>
                <span className="font-mono font-bold tabular-nums">{tgProgress}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={tgProgress}
                onChange={(e) => setTgProgress(Number(e.target.value))}
                className="w-full accent-[#0F2342]"
              />
            </div>
            <div className="grid sm:grid-cols-2 gap-2">
              <input
                value={tgSubTitle}
                onChange={(e) => setTgSubTitle(e.target.value)}
                placeholder="Judul hasil pekerjaan"
                className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent"
              />
              <input
                value={tgSubUrl}
                onChange={(e) => setTgSubUrl(e.target.value)}
                placeholder="Tautan dokumen HTTPS"
                className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent"
              />
            </div>
            <div className="max-h-32 overflow-y-auto border border-slate-200 dark:border-slate-700 rounded-lg p-2 space-y-1">
              <p className="text-[11px] font-medium text-slate-500">Anggota Kelompok:</p>
              {contactList.map((c) => (
                <label key={c.uid} className="flex items-center gap-2 text-xs py-0.5">
                  <input
                    type="checkbox"
                    checked={tgMembers.includes(c.uid)}
                    onChange={(e) =>
                      setTgMembers((prev) =>
                        e.target.checked ? [...prev, c.uid] : prev.filter((u) => u !== c.uid)
                      )
                    }
                  />
                  <span>{c.name}</span>
                </label>
              ))}
            </div>
            {!editingTaskGroup && (
              <label className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={tgCreateChat}
                  onChange={(e) => setTgCreateChat(e.target.checked)}
                />
                Buat ruang chat khusus kelompok otomatis
              </label>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowTaskGroupForm(false)}
                className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs rounded-lg bg-[#0F2342] text-white font-semibold"
              >
                Simpan Kelompok
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: Presentation Schedule Form */}
      {showPresForm && isStaff && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/55 flex items-center justify-center p-4"
          onClick={() => setShowPresForm(false)}
        >
          <form
            onSubmit={(e) => void handleSavePresentation(e)}
            className="w-full max-w-lg max-h-[85vh] overflow-y-auto bg-white dark:bg-[#0F1A2E] rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              {editingPres ? 'Ubah Jadwal Presentasi' : 'Jadwalkan Presentasi'}
            </h3>
            <input
              required
              value={pTitle}
              onChange={(e) => setPTitle(e.target.value)}
              placeholder="Judul / Topik Presentasi"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent"
            />
            <div className="grid sm:grid-cols-2 gap-2">
              <select
                value={pCourseId}
                onChange={(e) => {
                  setPCourseId(e.target.value);
                  const c = courses.find((i) => i.id === e.target.value);
                  if (c) setPCourseName(c.name);
                }}
                className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1A2E]"
              >
                <option value="">-- Pilih Mata Kuliah --</option>
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
              <input
                required
                value={pCourseName}
                onChange={(e) => setPCourseName(e.target.value)}
                placeholder="Nama Mata Kuliah"
                className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent"
              />
              <select
                value={pGroupId}
                onChange={(e) => {
                  setPGroupId(e.target.value);
                  const g = studentGroups.find((i) => i.id === e.target.value);
                  if (g) setPGroupName(g.name);
                }}
                className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1A2E]"
              >
                <option value="">-- Pilih Kelompok --</option>
                {studentGroups.map((g) => (
                  <option key={g.id} value={g.id}>{g.name}</option>
                ))}
              </select>
              <input
                required
                value={pGroupName}
                onChange={(e) => setPGroupName(e.target.value)}
                placeholder="Nama Kelompok"
                className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent"
              />
              <input
                required
                type="date"
                value={pDate}
                onChange={(e) => setPDate(e.target.value)}
                className="px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent"
              />
              <input
                value={pRoom}
                onChange={(e) => setPRoom(e.target.value)}
                placeholder="Ruangan (cth: A-4)"
                className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent"
              />
              <input
                type="time"
                value={pStartTime}
                onChange={(e) => setPStartTime(e.target.value)}
                className="px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent"
              />
              <input
                type="time"
                value={pEndTime}
                onChange={(e) => setPEndTime(e.target.value)}
                className="px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent"
              />
              <input
                value={pClassName}
                onChange={(e) => setPClassName(e.target.value)}
                placeholder="Kelas"
                className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent"
              />
              <input
                type="number"
                min={1}
                max={100}
                value={pOrderNo}
                onChange={(e) => setPOrderNo(Number(e.target.value))}
                placeholder="Urutan ke-"
                className="px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent"
              />
              <input
                value={pExaminerName}
                onChange={(e) => setPExaminerName(e.target.value)}
                placeholder="Dosen Penguji / Pembimbing"
                className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent"
              />
              <select
                value={pStatus}
                onChange={(e) => setPStatus(e.target.value as PresentationItem['status'])}
                className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1A2E]"
              >
                <option value="terjadwal">Terjadwal</option>
                <option value="berlangsung">Berlangsung</option>
                <option value="selesai">Selesai</option>
                <option value="dijadwalkan_ulang">Dijadwalkan Ulang</option>
                <option value="dibatalkan">Dibatalkan</option>
              </select>
            </div>
            <textarea
              rows={2}
              value={pNotes}
              onChange={(e) => setPNotes(e.target.value)}
              placeholder="Catatan atau panduan presentasi..."
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowPresForm(false)}
                className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs rounded-lg bg-[#0F2342] text-white font-semibold"
              >
                Simpan Jadwal
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
