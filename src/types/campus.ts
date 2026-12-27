export const SUPER_ADMIN_EMAIL = 'rifkistaisiliwangi@gmail.com';

export const CAMPUS_ASSETS = {
  heroLogin: '/src/assets/images/campus_hero_login_1798312408812.jpg',
  emblem: '/assets/aistudio/WhatsApp_Image_2026-12-27_at_02.28.28_9eebe912.jpeg',
  schedulePhoto: '/assets/aistudio/WhatsApp_Image_2026-12-27_at_02.28.28__1__f321e636.jpeg',
  infoSeminar: '/src/assets/images/info_seminar_poster_1798312411307.jpg',
  infoLibrary: '/src/assets/images/info_library_study_1798312411639.jpg',
};

export type UserRole = 'SUPER_ADMIN' | 'ADMIN' | 'DOSEN' | 'MAHASISWA';

export type AdminType =
  | 'Semua Akses'
  | 'Admin Akademik'
  | 'Admin Mahasiswa'
  | 'Admin Dosen'
  | 'Admin Absensi'
  | 'Admin Keuangan / Bendahara'
  | 'Admin Informasi'
  | 'Admin Tugas dan Materi';

export const ADMIN_TYPES: AdminType[] = [
  'Admin Akademik',
  'Admin Mahasiswa',
  'Admin Dosen',
  'Admin Absensi',
  'Admin Keuangan / Bendahara',
  'Admin Informasi',
  'Admin Tugas dan Materi',
  'Semua Akses',
];

export const ANNOUNCEMENT_CATEGORIES = [
  'Pengumuman Kampus',
  'Informasi Akademik',
  'Jadwal UTS',
  'Jadwal UAS',
  'Perubahan Jadwal Kuliah',
  'Informasi Pembayaran',
  'Kegiatan Mahasiswa',
  'Seminar',
  'Workshop',
  'Informasi Beasiswa',
  'Informasi Organisasi Mahasiswa',
  'Informasi Libur Kuliah',
  'Informasi Pendaftaran Mahasiswa',
  'Pengumuman Penting Lainnya',
];

export const GROUP_CATEGORIES = [
  'Grup Kelas',
  'Grup Mata Kuliah',
  'Grup Organisasi Mahasiswa',
  'Grup Tugas',
  'Grup Dosen dan Mahasiswa',
  'Grup Informasi Kampus',
];

export const OFFICIAL_STATUS_CATEGORIES = [
  'Pengumuman Akademik',
  'Informasi Ujian',
  'Perubahan Jadwal',
  'Kegiatan Kampus',
  'Beasiswa',
  'Informasi Pembayaran',
  'Seminar & Workshop',
];

export const DEFAULT_STUDY_PROGRAMS = [
  'Pendidikan Agama Islam (PAI)',
  'Hukum Ekonomi Syariah (HES)',
  'Ekonomi Syariah (ES)',
  'Pendidikan Islam Anak Usia Dini (PIAUD)',
  'Komunikasi dan Penyiaran Islam (KPI)',
  'Manajemen Pendidikan Islam (MPI)',
];

export const MONTH_NAMES_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

export type NavTab =
  | 'dashboard'
  | 'connect'
  | 'status'
  | 'manajemen_admin'
  | 'akademik_master'
  | 'jadwal'
  | 'kalender'
  | 'absensi'
  | 'materi'
  | 'tugas'
  | 'nilai'
  | 'uang_kas'
  | 'info'
  | 'organisasi'
  | 'musik'
  | 'minigame'
  | 'notifikasi'
  | 'profil';

export interface UserProfile {
  uid: string;
  email: string;
  username?: string;
  fullName: string;
  role: UserRole;
  adminType?: string;
  nim?: string;
  nidn?: string;
  phone?: string;
  studyProgram?: string;
  semester?: number;
  className?: string;
  entryYear?: number;
  status: 'active' | 'pending' | 'inactive';
  photoUrl?: string;
  isDemo?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AdminAssignment {
  uid: string;
  email: string;
  username?: string;
  fullName: string;
  role: 'SUPER_ADMIN' | 'ADMIN' | 'DOSEN';
  adminType?: string;
  permissions?: string[];
  active: boolean;
  assignedBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StudentRegistration {
  uid: string;
  fullName: string;
  nim: string;
  email: string;
  whatsapp: string;
  studyProgram: string;
  semester: number;
  className: string;
  entryYear: number;
  agreedTerms: boolean;
  status:
    | 'menunggu_verifikasi'
    | 'menunggu_persetujuan'
    | 'disetujui'
    | 'ditolak'
    | 'perlu_perbaikan';
  reviewNote?: string;
  reviewedBy?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StudyProgram {
  id: string;
  code: string;
  name: string;
  degree: string;
  isDemo?: boolean;
}

export interface Course {
  id: string;
  code: string;
  name: string;
  sks: number;
  studyProgram: string;
  semester: number;
  className: string;
  lecturerUid: string;
  lecturerName: string;
  isDemo?: boolean;
}

export interface ScheduleItem {
  id: string;
  courseId?: string;
  courseCode?: string;
  courseName: string;
  lecturerUid?: string;
  lecturerName?: string;
  className?: string;
  semester?: number;
  academicYear?: string;
  day?: string;
  date: string;
  startTime?: string;
  endTime?: string;
  room?: string;
  meetingNumber?: number;
  kind: 'kuliah' | 'uts' | 'uas' | 'libur' | 'kegiatan';
  status: 'terjadwal' | 'berlangsung' | 'selesai' | 'dibatalkan' | 'dijadwalkan_ulang';
  sessionOpen: boolean;
  sessionCloseAt?: string;
  notes?: string;
  isDemo?: boolean;
}

export interface AttendanceRecord {
  id: string;
  scheduleId: string;
  courseId?: string;
  courseName: string;
  studentUid: string;
  studentName: string;
  nim: string;
  className?: string;
  lecturerUid?: string;
  lecturerName?: string;
  date: string;
  status: 'HADIR' | 'IZIN' | 'SAKIT' | 'ALPA';
  method: 'checklist' | 'wajah' | 'alternatif';
  notes?: string;
  correctionReason?: string;
  isLocked: boolean;
  isDemo?: boolean;
}

export interface FaceEnrollment {
  uid: string;
  consentGiven: boolean;
  consentTextVersion: string;
  descriptorHash: string;
  livenessVerified: boolean;
  active: boolean;
  updatedAt?: unknown;
  createdAt?: unknown;
}

export interface MaterialItem {
  id: string;
  courseId: string;
  courseName: string;
  className?: string;
  title: string;
  description?: string;
  meetingNumber: number;
  fileName: string;
  fileType: string;
  fileUrl?: string;
  lecturerUid: string;
  lecturerName: string;
  isDemo?: boolean;
  createdAt?: unknown;
}

export interface AssignmentItem {
  id: string;
  courseId: string;
  courseName: string;
  className: string;
  title: string;
  description: string;
  allowedFormats?: string;
  givenDate: string;
  dueDate: string;
  attachmentUrl?: string;
  lecturerUid: string;
  lecturerName: string;
  isDemo?: boolean;
  createdAt?: unknown;
}

export interface SubmissionItem {
  id: string;
  assignmentId: string;
  courseId: string;
  studentUid: string;
  studentName: string;
  nim: string;
  answerText?: string;
  fileName?: string;
  fileUrl?: string;
  status:
    | 'belum_dikerjakan'
    | 'sedang_dikerjakan'
    | 'sudah_dikumpulkan'
    | 'terlambat'
    | 'sedang_diperiksa'
    | 'sudah_dinilai'
    | 'perlu_revisi';
  score?: number;
  feedback?: string;
  version: number;
  updatedAt?: unknown;
  createdAt?: unknown;
}

export interface GradeItem {
  id: string;
  courseId: string;
  courseCode?: string;
  courseName: string;
  studentUid: string;
  studentName: string;
  nim: string;
  className?: string;
  semester?: number;
  taskScore: number;
  utsScore: number;
  uasScore: number;
  finalScore: number;
  letterGrade: string;
  notes?: string;
  lecturerUid: string;
  isDemo?: boolean;
}

export interface CashConfig {
  monthlyAmount: number;
  dueDay: number;
  bankName?: string;
  bankAccount?: string;
  accountHolder?: string;
  qrisEnabled?: boolean;
  qrisNote?: string;
  updatedBy: string;
}

export interface CashInvoice {
  id: string;
  studentUid: string;
  studentName: string;
  nim: string;
  className?: string;
  periodKey: string;
  periodLabel: string;
  amount: number;
  dueDate: string;
  status: 'belum_bayar' | 'menunggu_verifikasi' | 'lunas' | 'ditolak' | 'terlambat';
  receiptNo?: string;
  paymentMethod?: string;
  notes?: string;
  isDemo?: boolean;
}

export interface CashPayment {
  id: string;
  studentUid: string;
  studentName: string;
  nim: string;
  className?: string;
  periodKeys: string[];
  periodLabels: string[];
  unitAmount: number;
  totalAmount: number;
  method: 'transfer' | 'qris' | 'tunai';
  proofUrl?: string;
  proofFileName?: string;
  referenceCode?: string;
  status: 'menunggu_verifikasi' | 'lunas' | 'ditolak';
  rejectionReason?: string;
  verifiedBy?: string;
  verifiedByName?: string;
  receiptNo?: string;
  notes?: string;
  isDemo?: boolean;
  createdAt?: unknown;
}

export interface AnnouncementItem {
  id: string;
  title: string;
  body: string;
  category: string;
  imageUrl?: string;
  attachmentUrl?: string;
  attachmentName?: string;
  publisherUid: string;
  publisherName: string;
  publisherRole?: string;
  targetScope: 'kampus' | 'kelas';
  targetClass?: string;
  isPinned: boolean;
  publishDate: string;
  expiryDate?: string;
  status: 'aktif' | 'arsip';
  isDemo?: boolean;
}

export interface NotificationItem {
  id: string;
  targetUid: string;
  title: string;
  message: string;
  category: string;
  isRead: boolean;
  linkTab?: string;
  createdAt?: unknown;
}

export interface ActivityLogItem {
  id: string;
  actorUid: string;
  actorEmail: string;
  actorName: string;
  action: string;
  targetType: string;
  targetId?: string;
  details: string;
  createdAt?: unknown;
}

export interface PaymentAuditLogItem {
  id: string;
  actorUid: string;
  actorEmail: string;
  action: string;
  paymentId: string;
  studentUid: string;
  details: string;
  createdAt?: unknown;
}

export interface ConversationItem {
  id: string;
  type: 'direct' | 'group';
  title?: string;
  category?: string;
  photoUrl?: string;
  participantUids: string[];
  participantNames?: Record<string, string>;
  adminUids?: string[];
  pinnedByUids?: string[];
  archivedByUids?: string[];
  typingUids?: string[];
  lastMessageText?: string;
  lastMessageSenderUid?: string;
  lastMessageAt?: unknown;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ChatMessageItem {
  id: string;
  senderUid: string;
  senderName: string;
  text?: string;
  messageType: 'text' | 'image' | 'video' | 'document' | 'voice' | 'status_reply';
  mediaUrl?: string;
  fileName?: string;
  replyToId?: string;
  replyToPreview?: string;
  forwardedFrom?: string;
  statusRefId?: string;
  isPinned: boolean;
  isEdited: boolean;
  isDeleted: boolean;
  reactions?: Record<string, string[]>;
  readByUids?: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StudentGroupItem {
  id: string;
  courseId?: string;
  courseName: string;
  className: string;
  name: string;
  description?: string;
  leaderUid: string;
  leaderName: string;
  memberUids: string[];
  conversationId?: string;
  progressPct: number;
  submissionTitle?: string;
  submissionUrl?: string;
  status: 'aktif' | 'selesai' | 'perlu_revisi';
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PresentationGradeHistoryEntry {
  at: string;
  byUid: string;
  byName: string;
  groupScore: number;
  comment?: string;
}

export interface PresentationItem {
  id: string;
  courseId?: string;
  courseName: string;
  className: string;
  groupId?: string;
  groupName: string;
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  room: string;
  examinerUid?: string;
  examinerName?: string;
  orderNo: number;
  notes?: string;
  status: 'terjadwal' | 'berlangsung' | 'selesai' | 'dibatalkan' | 'dijadwalkan_ulang';
  masteryScore?: number;
  explanationScore?: number;
  teamworkScore?: number;
  qualityScore?: number;
  qaScore?: number;
  groupScore?: number;
  individualScores?: Record<string, number>;
  comment?: string;
  gradeHistory?: PresentationGradeHistoryEntry[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserStatusItem {
  id: string;
  ownerUid: string;
  ownerName: string;
  ownerRole?: string;
  ownerPhotoUrl?: string;
  isOfficial: boolean;
  officialCategory?: string;
  type: 'text' | 'image' | 'video';
  text?: string;
  caption?: string;
  bgColor?: string;
  emoji?: string;
  mediaUrl?: string;
  privacy: 'semua' | 'dipilih' | 'kecuali';
  allowedUids?: string[];
  excludedUids?: string[];
  viewerUids?: string[];
  reactions?: Record<string, string[]>;
  isArchived: boolean;
  expiresAtMs: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StatusPreferenceItem {
  uid: string;
  mutedUids: string[];
  blockedUids: string[];
  updatedAt?: unknown;
}

export interface StatusReportItem {
  id: string;
  reporterUid: string;
  reporterName: string;
  targetType: 'status' | 'user' | 'message';
  targetId: string;
  targetOwnerUid?: string;
  reason: string;
  status: 'menunggu' | 'ditinjau' | 'selesai';
  createdAt?: unknown;
}

export interface StatusReplyContext {
  statusId: string;
  ownerUid: string;
  ownerName: string;
  preview: string;
}

export interface OrgOfficerItem {
  id: string;
  role: string;
  name: string;
  phone: string;
}

export interface OrgPjMatkulItem {
  id: string;
  courseName: string;
  name: string;
  phone: string;
}

export interface ClassOrganizationData {
  id: string;
  title: string;
  className: string;
  officers: OrgOfficerItem[];
  pjMatkul: OrgPjMatkulItem[];
  updatedBy?: string;
  updatedByName?: string;
  updatedAt?: unknown;
}

export const CASH_TRANSACTION_CATEGORIES = [
  'Donasi / Sumbangan',
  'Sisa Kegiatan',
  'Print & Fotokopi',
  'Konsumsi',
  'ATK & Perlengkapan',
  'Kegiatan Kelas',
  'Sosial / Menjenguk',
  'Operasional Kelas',
  'Lainnya',
];

export interface CashTransactionItem {
  id: string;
  type: 'pemasukan' | 'pengeluaran';
  amount: number;
  date: string;
  category: string;
  purpose: string;
  referenceNo?: string;
  proofUrl?: string;
  recordedBy: string;
  recordedByName: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export const MUSIC_CATEGORIES = [
  'Belajar & Fokus',
  'Sholawat & Religi',
  'Nasyid & Akustik',
  'Pop Indonesia',
  'Lo-Fi & Instrumental',
  'Internasional',
  'Lainnya',
];

export const MUSIC_COVER_COLORS = [
  { id: '#0F2342', label: 'Navy Kampus' },
  { id: '#065F46', label: 'Hijau Zamrud' },
  { id: '#9F7C1F', label: 'Emas Siliwangi' },
  { id: '#312E81', label: 'Indigo Malam' },
  { id: '#881337', label: 'Merah Marun' },
  { id: '#1E293B', label: 'Slate Minimal' },
];

export interface MusicTrackItem {
  id: string;
  title: string;
  artist: string;
  sourceType?: 'youtube' | 'upload' | 'local_temp';
  youtubeId?: string;
  youtubeUrl?: string;
  audioUrl?: string;
  fileName?: string;
  fileSizeBytes?: number;
  addedByUid: string;
  addedByName: string;
  addedAtIso: string;
}

export interface MusicPlaylistItem {
  id: string;
  title: string;
  description?: string;
  coverColor: string;
  category: string;
  ownerUid: string;
  ownerName: string;
  ownerNim?: string;
  tracks: MusicTrackItem[];
  isCollaborative: boolean;
  likedByUids: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}
