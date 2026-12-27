import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { Bell, LogOut, Menu, Moon, PanelBottom, PanelLeft, Sun, UserCircle2 } from 'lucide-react';
import { auth, db, logOut } from './lib/firebase';
import {
  CAMPUS_ASSETS,
  SUPER_ADMIN_EMAIL,
  type ActivityLogItem,
  type AdminAssignment,
  type AnnouncementItem,
  type AssignmentItem,
  type AttendanceRecord,
  type CashConfig,
  type CashInvoice,
  type CashPayment,
  type CashTransactionItem,
  type ClassOrganizationData,
  type Course,
  type FaceEnrollment,
  type GradeItem,
  type MaterialItem,
  type MusicPlaylistItem,
  type NavTab,
  type NotificationItem,
  type PaymentAuditLogItem,
  type PresentationItem,
  type ScheduleItem,
  type StatusPreferenceItem,
  type StatusReplyContext,
  type StudentGroupItem,
  type StudentRegistration,
  type StudyProgram,
  type SubmissionItem,
  type UserProfile,
  type UserRole,
} from './types/campus';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthGate } from './components/AuthGate';
import { BottomNav } from './components/BottomNav';
import { Sidebar } from './components/Sidebar';
import { InstallAppModal, OfflineIndicator } from './components/InstallAppModal';
import { BandungClock } from './components/BandungClock';
import { DashboardView } from './components/modules/DashboardView';
import { CampusConnectView } from './components/modules/CampusConnectView';
import { CampusStatusView } from './components/modules/CampusStatusView';
import { AdminManagementView } from './components/modules/AdminManagementView';
import { AcademicMasterView } from './components/modules/AcademicMasterView';
import { ScheduleView } from './components/modules/ScheduleView';
import { KalenderView } from './components/modules/KalenderView';
import { AttendanceView } from './components/modules/AttendanceView';
import { MaterialsView } from './components/modules/MaterialsView';
import { AssignmentsView } from './components/modules/AssignmentsView';
import { GradesView } from './components/modules/GradesView';
import { CashModuleView } from './components/modules/CashModuleView';
import { AnnouncementsView } from './components/modules/AnnouncementsView';
import { ClassOrganizationView } from './components/modules/ClassOrganizationView';
import { MusicView, type ActivePlaybackState } from './components/modules/MusicView';
import { MiniGamesView } from './components/modules/MiniGamesView';
import { NowPlayingDock } from './components/NowPlayingDock';
import { NotificationsView } from './components/modules/NotificationsView';
import { ProfileSettingsView } from './components/modules/ProfileSettingsView';
import { DEFAULT_CLASS_ORG_ID } from './lib/classOrgDefaults';
import { roleLabelId } from './lib/format';

const DEFAULT_CASH_CONFIG: CashConfig = {
  monthlyAmount: 8000,
  dueDay: 10,
  bankName: 'Bank Syariah Indonesia (BSI)',
  bankAccount: '',
  accountHolder: 'Kas Mahasiswa STAI Siliwangi',
  qrisEnabled: false,
  qrisNote: 'Payment gateway QRIS resmi belum dihubungkan. Gunakan Transfer Bank atau pembayaran Tunai melalui Bendahara.',
  updatedBy: '',
};

export default function App() {
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('stai_theme') === 'dark';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      localStorage.setItem('stai_theme', darkMode ? 'dark' : 'light');
    } catch {
      // ignore storage quota errors
    }
  }, [darkMode]);

  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [registration, setRegistration] = useState<StudentRegistration | null>(null);
  const [adminDoc, setAdminDoc] = useState<AdminAssignment | null>(null);
  const [previewRole, setPreviewRole] = useState<UserRole | null>(null);
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [logoError, setLogoError] = useState(false);
  const [loadingData, setLoadingData] = useState(false);
  const [dataError, setDataError] = useState('');
  const [statusReplyContext, setStatusReplyContext] = useState<StatusReplyContext | null>(null);
  const [attendanceInitialTab, setAttendanceInitialTab] = useState<
    'sesi' | 'checklist' | 'kalender' | 'wajah' | 'rekap' | undefined
  >(undefined);

  // Campus data stores
  const [officialSem1BSeeded, setOfficialSem1BSeeded] = useState(false);
  const [profiles, setProfiles] = useState<UserProfile[]>([]);
  const [admins, setAdmins] = useState<AdminAssignment[]>([]);
  const [registrations, setRegistrations] = useState<StudentRegistration[]>([]);
  const [studyPrograms, setStudyPrograms] = useState<StudyProgram[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [schedules, setSchedules] = useState<ScheduleItem[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [faceEnrollment, setFaceEnrollment] = useState<FaceEnrollment | null>(null);
  const [materials, setMaterials] = useState<MaterialItem[]>([]);
  const [assignments, setAssignments] = useState<AssignmentItem[]>([]);
  const [submissions, setSubmissions] = useState<SubmissionItem[]>([]);
  const [grades, setGrades] = useState<GradeItem[]>([]);
  const [cashConfig, setCashConfig] = useState<CashConfig>(DEFAULT_CASH_CONFIG);
  const [invoices, setInvoices] = useState<CashInvoice[]>([]);
  const [payments, setPayments] = useState<CashPayment[]>([]);
  const [cashTransactions, setCashTransactions] = useState<CashTransactionItem[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [activityLogs, setActivityLogs] = useState<ActivityLogItem[]>([]);
  const [paymentLogs, setPaymentLogs] = useState<PaymentAuditLogItem[]>([]);
  const [studentGroups, setStudentGroups] = useState<StudentGroupItem[]>([]);
  const [presentations, setPresentations] = useState<PresentationItem[]>([]);
  const [statusPref, setStatusPref] = useState<StatusPreferenceItem | null>(null);
  const [classOrg, setClassOrg] = useState<ClassOrganizationData | null>(null);
  const [musicPlaylists, setMusicPlaylists] = useState<MusicPlaylistItem[]>([]);
  const [activePlayback, setActivePlayback] = useState<ActivePlaybackState | null>(null);
  const [installModalOpen, setInstallModalOpen] = useState(false);
  const [navLayout, setNavLayout] = useState<'bottom' | 'sidebar'>(() => {
    try {
      return localStorage.getItem('stai_nav_layout') === 'sidebar' ? 'sidebar' : 'bottom';
    } catch {
      return 'bottom';
    }
  });
  const [sidebarMobileOpen, setSidebarMobileOpen] = useState(false);

  const toggleNavLayout = (next: 'bottom' | 'sidebar') => {
    setNavLayout(next);
    try {
      localStorage.setItem('stai_nav_layout', next);
    } catch {
      // ignore storage quota errors
    }
    if (next === 'bottom') setSidebarMobileOpen(false);
  };

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setFirebaseUser(u);
      setAuthReady(true);
      if (!u) {
        setProfile(null);
        setRegistration(null);
        setAdminDoc(null);
        setPreviewRole(null);
      }
    });
    return unsub;
  }, []);

  const isActualSuperAdmin =
    Boolean(firebaseUser?.emailVerified) && firebaseUser?.email === SUPER_ADMIN_EMAIL;

  const isActualAdmin =
    isActualSuperAdmin ||
    (Boolean(adminDoc?.active) &&
      (adminDoc?.role === 'ADMIN' || adminDoc?.role === 'SUPER_ADMIN'));

  const isActualFinanceAdmin =
    isActualSuperAdmin ||
    (isActualAdmin &&
      (adminDoc?.adminType === 'Admin Keuangan / Bendahara' ||
        adminDoc?.adminType === 'Semua Akses'));

  const isActualDosen =
    isActualSuperAdmin ||
    (Boolean(adminDoc?.active) && adminDoc?.role === 'DOSEN');

  const isActualStaff = isActualSuperAdmin || isActualAdmin || isActualDosen;

  const effectiveRole: UserRole =
    isActualSuperAdmin && previewRole ? previewRole : profile?.role ?? 'MAHASISWA';

  const loadWorkspaceData = useCallback(async () => {
    if (!firebaseUser) return;
    setLoadingData(true);
    setDataError('');

    try {
      const uid = firebaseUser.uid;
      const email = firebaseUser.email ?? '';
      const isSuper = Boolean(firebaseUser.emailVerified) && email === SUPER_ADMIN_EMAIL;

      // Load or provision current user profile & admin assignment
      const profRef = doc(db, 'profiles', uid);
      const profSnap = await getDoc(profRef);
      let loadedProfile: UserProfile | null = profSnap.exists()
        ? (profSnap.data() as UserProfile)
        : null;

      if (isSuper && !loadedProfile) {
        const now = serverTimestamp();
        const superProf = {
          uid,
          email,
          fullName: firebaseUser.displayName || 'Super Admin STAI Siliwangi',
          role: 'SUPER_ADMIN' as UserRole,
          adminType: 'Semua Akses',
          status: 'active' as const,
          ...(firebaseUser.photoURL ? { photoUrl: firebaseUser.photoURL } : {}),
          createdAt: now,
          updatedAt: now,
        };
        await setDoc(profRef, superProf);
        await setDoc(doc(db, 'admins', uid), {
          uid,
          email,
          fullName: superProf.fullName,
          role: 'SUPER_ADMIN',
          adminType: 'Semua Akses',
          permissions: ['ALL'],
          active: true,
          assignedBy: uid,
          createdAt: now,
          updatedAt: now,
        });
        loadedProfile = { ...superProf };
      }

      const [admSnap, regSnap, faceSnap, sem1bSnap, cfgSnap, prefSnap, orgSnap] = await Promise.all([
        getDoc(doc(db, 'admins', uid)).catch(() => null),
        getDoc(doc(db, 'student_registrations', uid)).catch(() => null),
        getDoc(doc(db, 'face_enrollments', uid)).catch(() => null),
        getDoc(doc(db, 'meta', 'official_sem1b_seed')).catch(() => null),
        getDoc(doc(db, 'settings', 'cash_config')).catch(() => null),
        getDoc(doc(db, 'status_mutes', uid)).catch(() => null),
        getDoc(doc(db, 'class_organization', DEFAULT_CLASS_ORG_ID)).catch(() => null),
      ]);

      const loadedAdmin = admSnap?.exists() ? (admSnap.data() as AdminAssignment) : null;
      const loadedReg = regSnap?.exists() ? (regSnap.data() as StudentRegistration) : null;

      setProfile(loadedProfile);
      setAdminDoc(loadedAdmin);
      setRegistration(loadedReg);
      setFaceEnrollment(faceSnap?.exists() ? (faceSnap.data() as FaceEnrollment) : null);
      setOfficialSem1BSeeded(Boolean(sem1bSnap?.exists() && sem1bSnap.data()?.seeded));
      setCashConfig(
        cfgSnap?.exists() ? (cfgSnap.data() as CashConfig) : DEFAULT_CASH_CONFIG
      );
      setStatusPref(prefSnap?.exists() ? (prefSnap.data() as StatusPreferenceItem) : null);
      setClassOrg(
        orgSnap?.exists()
          ? ({ id: orgSnap.id, ...(orgSnap.data() as Omit<ClassOrganizationData, 'id'>) })
          : null
      );

      // Gate dashboard collection reads until user is approved/active or Super Admin
      const canEnterDashboard =
        isSuper ||
        Boolean(loadedAdmin?.active) ||
        loadedProfile?.status === 'active' ||
        loadedReg?.status === 'disetujui';

      if (!canEnterDashboard) {
        setLoadingData(false);
        return;
      }

      const staffCheck =
        isSuper ||
        Boolean(loadedAdmin?.active && (loadedAdmin.role === 'ADMIN' || loadedAdmin.role === 'SUPER_ADMIN' || loadedAdmin.role === 'DOSEN'));
      const adminCheck =
        isSuper ||
        Boolean(loadedAdmin?.active && (loadedAdmin.role === 'ADMIN' || loadedAdmin.role === 'SUPER_ADMIN'));
      const financeCheck =
        isSuper ||
        (adminCheck &&
          (loadedAdmin?.adminType === 'Admin Keuangan / Bendahara' ||
            loadedAdmin?.adminType === 'Semua Akses'));

      // Shared academic & connect collections (bounded with limit)
      const [prodiS, courseS, schS, matS, asgS, annS, grpS, presS, txS, musicS] = await Promise.all([
        getDocs(query(collection(db, 'study_programs'), limit(50))),
        getDocs(query(collection(db, 'courses'), limit(100))),
        getDocs(query(collection(db, 'schedules'), limit(150))),
        getDocs(query(collection(db, 'materials'), limit(150))),
        getDocs(query(collection(db, 'assignments'), limit(150))),
        getDocs(query(collection(db, 'announcements'), limit(100))),
        getDocs(query(collection(db, 'student_groups'), limit(100))).catch(() => null),
        getDocs(query(collection(db, 'presentations'), limit(100))).catch(() => null),
        getDocs(query(collection(db, 'cash_transactions'), limit(200))).catch(() => null),
        getDocs(query(collection(db, 'music_playlists'), limit(100))).catch(() => null),
      ]);

      setStudyPrograms(prodiS.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StudyProgram, 'id'>) })));
      setCourses(courseS.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Course, 'id'>) })));
      setSchedules(schS.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ScheduleItem, 'id'>) })));
      setMaterials(matS.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MaterialItem, 'id'>) })));
      setAssignments(asgS.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AssignmentItem, 'id'>) })));
      setAnnouncements(annS.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AnnouncementItem, 'id'>) })));
      if (grpS) {
        setStudentGroups(grpS.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StudentGroupItem, 'id'>) })));
      }
      if (presS) {
        setPresentations(presS.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PresentationItem, 'id'>) })));
      }
      if (txS) {
        setCashTransactions(txS.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CashTransactionItem, 'id'>) })));
      }
      if (musicS) {
        setMusicPlaylists(musicS.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MusicPlaylistItem, 'id'>) })));
      }

      // Scoped queries respecting Firestore security rules
      const attQ = staffCheck
        ? query(collection(db, 'attendance'), limit(200))
        : query(collection(db, 'attendance'), where('studentUid', '==', uid), limit(150));
      const subQ = staffCheck
        ? query(collection(db, 'submissions'), limit(200))
        : query(collection(db, 'submissions'), where('studentUid', '==', uid), limit(100));
      const gradeQ = staffCheck
        ? query(collection(db, 'grades'), limit(200))
        : query(collection(db, 'grades'), where('studentUid', '==', uid), limit(100));
      const invQ =
        financeCheck || adminCheck
          ? query(collection(db, 'cash_invoices'), limit(200))
          : query(collection(db, 'cash_invoices'), where('studentUid', '==', uid), limit(100));
      const payQ =
        financeCheck || adminCheck
          ? query(collection(db, 'cash_payments'), limit(200))
          : query(collection(db, 'cash_payments'), where('studentUid', '==', uid), limit(100));
      const notifQ = staffCheck
        ? query(collection(db, 'notifications'), limit(100))
        : query(collection(db, 'notifications'), where('targetUid', 'in', [uid, 'all']), limit(60));

      const [attS, subS, gradeS, invS, payS, notifS] = await Promise.all([
        getDocs(attQ),
        getDocs(subQ),
        getDocs(gradeQ),
        getDocs(invQ),
        getDocs(payQ),
        getDocs(notifQ),
      ]);

      setAttendance(attS.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AttendanceRecord, 'id'>) })));
      setSubmissions(subS.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SubmissionItem, 'id'>) })));
      setGrades(gradeS.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<GradeItem, 'id'>) })));
      setInvoices(invS.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CashInvoice, 'id'>) })));
      setPayments(payS.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CashPayment, 'id'>) })));
      setNotifications(notifS.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<NotificationItem, 'id'>) })));

      if (staffCheck) {
        const profList = await getDocs(query(collection(db, 'profiles'), limit(200)));
        setProfiles(profList.docs.map((d) => d.data() as UserProfile));
      } else if (loadedProfile) {
        setProfiles([loadedProfile]);
      }

      if (adminCheck) {
        const [admList, regList, logList] = await Promise.all([
          getDocs(query(collection(db, 'admins'), limit(100))),
          getDocs(query(collection(db, 'student_registrations'), limit(100))),
          getDocs(query(collection(db, 'admin_activity_logs'), limit(100))),
        ]);
        setAdmins(admList.docs.map((d) => d.data() as AdminAssignment));
        setRegistrations(regList.docs.map((d) => d.data() as StudentRegistration));
        setActivityLogs(logList.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ActivityLogItem, 'id'>) })));
      }

      if (financeCheck) {
        const pLogSnap = await getDocs(query(collection(db, 'payment_audit_logs'), limit(100)));
        setPaymentLogs(
          pLogSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PaymentAuditLogItem, 'id'>) }))
        );
      }
    } catch (err) {
      console.error('Load workspace error:', err);
      setDataError(
        err instanceof Error
          ? err.message.slice(0, 200)
          : 'Gagal memuat data kampus dari database.'
      );
    } finally {
      setLoadingData(false);
    }
  }, [firebaseUser]);

  useEffect(() => {
    if (authReady && firebaseUser) {
      void loadWorkspaceData();
    }
  }, [authReady, firebaseUser, loadWorkspaceData]);

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-[#08101E]">
        <div className="text-center space-y-2">
          <div className="w-8 h-8 border-2 border-[#0F2342] border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Menyiapkan STAI Siliwangi Digital Campus...
          </p>
        </div>
      </div>
    );
  }

  const canAccessDashboard =
    Boolean(firebaseUser) &&
    (isActualSuperAdmin ||
      isActualStaff ||
      profile?.status === 'active' ||
      registration?.status === 'disetujui');

  if (!firebaseUser || !canAccessDashboard || !profile) {
    return (
      <ErrorBoundary>
        <AuthGate
          firebaseUser={
            firebaseUser
              ? {
                  uid: firebaseUser.uid,
                  email: firebaseUser.email,
                  displayName: firebaseUser.displayName,
                  photoURL: firebaseUser.photoURL,
                  emailVerified: firebaseUser.emailVerified,
                }
              : null
          }
          profile={profile}
          registration={registration}
          darkMode={darkMode}
          onToggleTheme={() => setDarkMode((v) => !v)}
          onProfileReady={() => void loadWorkspaceData()}
          onOpenInstall={() => setInstallModalOpen(true)}
        />
        <InstallAppModal
          open={installModalOpen}
          onClose={() => setInstallModalOpen(false)}
        />
        <OfflineIndicator />
      </ErrorBoundary>
    );
  }

  const unreadCount = notifications.filter(
    (n) => (n.targetUid === profile.uid || n.targetUid === 'all') && !n.isRead
  ).length;

  // Merge known campus contacts across authorized collections so students can chat smoothly
  const knownContactsMap = new Map<string, { uid: string; name: string; role?: string }>();
  for (const p of profiles) {
    knownContactsMap.set(p.uid, { uid: p.uid, name: p.fullName, role: p.role });
  }
  for (const c of courses) {
    if (c.lecturerUid && c.lecturerName && !knownContactsMap.has(c.lecturerUid)) {
      knownContactsMap.set(c.lecturerUid, { uid: c.lecturerUid, name: c.lecturerName, role: 'DOSEN' });
    }
  }
  for (const a of announcements) {
    if (a.publisherUid && a.publisherName && !knownContactsMap.has(a.publisherUid)) {
      knownContactsMap.set(a.publisherUid, { uid: a.publisherUid, name: a.publisherName, role: a.publisherRole || 'ADMIN' });
    }
  }
  for (const g of studentGroups) {
    if (g.leaderUid && g.leaderName && !knownContactsMap.has(g.leaderUid)) {
      knownContactsMap.set(g.leaderUid, { uid: g.leaderUid, name: g.leaderName });
    }
  }
  for (const pr of presentations) {
    if (pr.examinerUid && pr.examinerName && !knownContactsMap.has(pr.examinerUid)) {
      knownContactsMap.set(pr.examinerUid, { uid: pr.examinerUid, name: pr.examinerName, role: 'DOSEN' });
    }
  }
  const knownContacts = Array.from(knownContactsMap.values());

  return (
    <ErrorBoundary>
      <div className="min-h-screen flex bg-slate-50 dark:bg-[#08101E] text-slate-900 dark:text-slate-100">
        {navLayout === 'sidebar' && (
          <Sidebar
            profile={profile}
            effectiveRole={effectiveRole}
            isActualSuperAdmin={isActualSuperAdmin}
            onChangePreviewRole={(val) => {
              setPreviewRole(val === 'SUPER_ADMIN' ? null : val);
              setActiveTab('dashboard');
            }}
            activeTab={activeTab}
            onSelectTab={(tab) => {
              setAttendanceInitialTab(undefined);
              setActiveTab(tab);
            }}
            unreadCount={unreadCount}
            darkMode={darkMode}
            onToggleTheme={() => setDarkMode((v) => !v)}
            mobileOpen={sidebarMobileOpen}
            onCloseMobile={() => setSidebarMobileOpen(false)}
            onSignOut={() => void logOut()}
            onOpenInstall={() => setInstallModalOpen(true)}
            onSwitchToBottom={() => toggleNavLayout('bottom')}
          />
        )}

        <div className="flex-1 min-w-0 flex flex-col">
        {/* Compact Persistent Top Header */}
        <header className="sticky top-0 z-30 h-16 px-3 sm:px-6 lg:px-8 flex items-center justify-between gap-2 sm:gap-3 bg-white/95 dark:bg-[#0F1A2E]/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            {/* Switch posisi menu (kiri atas) */}
            <div className="flex items-center gap-1 shrink-0">
              {navLayout === 'sidebar' && (
                <button
                  type="button"
                  onClick={() => setSidebarMobileOpen(true)}
                  aria-label="Buka menu samping"
                  title="Buka menu samping"
                  className="lg:hidden p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Menu className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => toggleNavLayout(navLayout === 'bottom' ? 'sidebar' : 'bottom')}
                aria-label={navLayout === 'bottom' ? 'Pindah menu ke samping kiri' : 'Pindah menu ke bawah'}
                title={navLayout === 'bottom' ? 'Pindah menu ke samping kiri' : 'Pindah menu ke bawah'}
                className="inline-flex items-center gap-1.5 px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 text-[11px] font-semibold text-[#0F2342] dark:text-[#D4B04C] hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
              >
                {navLayout === 'bottom' ? (
                  <>
                    <PanelLeft className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Menu Kiri</span>
                  </>
                ) : (
                  <>
                    <PanelBottom className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Menu Bawah</span>
                  </>
                )}
              </button>
            </div>

            <button
              onClick={() => setActiveTab('dashboard')}
              className="flex items-center gap-2.5 min-w-0 text-left"
            >
              {!logoError ? (
                <img
                  src={CAMPUS_ASSETS.emblem}
                  alt="Logo Resmi STAI Siliwangi Bandung"
                  onError={() => setLogoError(true)}
                  className="w-9 h-9 rounded-lg object-contain bg-white p-0.5 border border-slate-200 dark:border-slate-700 shrink-0"
                />
              ) : (
                <div className="w-9 h-9 rounded-lg bg-[#0F2342] text-[#D4B04C] flex items-center justify-center font-bold text-sm shrink-0">
                  SS
                </div>
              )}
              <div className="min-w-0">
                <p className="font-bold text-sm sm:text-base text-slate-900 dark:text-white leading-tight truncate">
                  STAI Siliwangi
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-tight truncate">
                  Digital Campus · {roleLabelId(effectiveRole, profile.adminType)}
                </p>
              </div>
            </button>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <div className="hidden md:block">
              <BandungClock schedules={schedules} compact />
            </div>
            {isActualSuperAdmin && (
              <select
                value={previewRole ?? 'SUPER_ADMIN'}
                onChange={(e) => {
                  const val = e.target.value as UserRole;
                  setPreviewRole(val === 'SUPER_ADMIN' ? null : val);
                  setActiveTab('dashboard');
                }}
                aria-label="Mode tinjau peran"
                className="hidden sm:block px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 text-slate-800 dark:text-slate-100"
              >
                <option value="SUPER_ADMIN">Super Admin</option>
                <option value="ADMIN">Tinjau Admin</option>
                <option value="DOSEN">Tinjau Dosen</option>
                <option value="MAHASISWA">Tinjau Mahasiswa</option>
              </select>
            )}

            <button
              onClick={() => setActiveTab('notifikasi')}
              className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 relative"
              aria-label="Notifikasi"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#B8922E]" />
              )}
            </button>

            <button
              onClick={() => setDarkMode((v) => !v)}
              className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Ubah tema"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              onClick={() => setActiveTab('profil')}
              className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Profil pengguna"
            >
              <UserCircle2 className="w-4 h-4" />
            </button>

            <button
              onClick={() => void logOut()}
              className="hidden sm:inline-flex p-2 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
              aria-label="Keluar akun"
              title="Keluar akun"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Main Workspace (padded at bottom when BottomNav is active) */}
        <main className={`flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-[1320px] w-full mx-auto ${navLayout === 'bottom' ? (activePlayback ? 'pb-40' : 'pb-24') : (activePlayback ? 'pb-28' : 'pb-8')}`}>
          {dataError && (
            <div className="mb-5 p-3.5 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
              {dataError}
            </div>
          )}

          {loadingData && courses.length === 0 && schedules.length === 0 ? (
            <div className="space-y-4 animate-pulse">
              <div className="h-8 w-64 bg-slate-200 dark:bg-slate-800 rounded-lg" />
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-24 bg-slate-200 dark:bg-slate-800 rounded-xl" />
                ))}
              </div>
              <div className="h-64 bg-slate-200 dark:bg-slate-800 rounded-xl" />
            </div>
          ) : (
            <>
              {activeTab === 'dashboard' && (
                <DashboardView
                  profile={profile}
                  effectiveRole={effectiveRole}
                  profiles={profiles}
                  courses={courses}
                  schedules={schedules}
                  attendance={attendance}
                  assignments={assignments}
                  submissions={submissions}
                  invoices={invoices}
                  payments={payments}
                  registrations={registrations}
                  announcements={announcements}
                  activityLogs={activityLogs}
                  monthlyFee={cashConfig.monthlyAmount}
                  onNavigate={(tab) => {
                    if (tab !== 'absensi') setAttendanceInitialTab(undefined);
                    setActiveTab(tab);
                  }}
                  onOpenAttendanceRecap={() => {
                    setAttendanceInitialTab('rekap');
                    setActiveTab('absensi');
                  }}
                />
              )}
              {activeTab === 'connect' && (
                <CampusConnectView
                  profile={profile}
                  effectiveRole={effectiveRole}
                  profiles={profiles}
                  courses={courses}
                  studentGroups={studentGroups}
                  presentations={presentations}
                  knownContacts={knownContacts}
                  statusReplyContext={statusReplyContext}
                  onClearStatusReply={() => setStatusReplyContext(null)}
                  onReload={() => void loadWorkspaceData()}
                />
              )}
              {activeTab === 'status' && (
                <CampusStatusView
                  profile={profile}
                  effectiveRole={effectiveRole}
                  profiles={profiles}
                  knownContacts={knownContacts}
                  statusPref={statusPref}
                  onReplyToChat={(ctx) => {
                    setStatusReplyContext(ctx);
                    setActiveTab('connect');
                  }}
                  onReload={() => void loadWorkspaceData()}
                />
              )}
              {activeTab === 'manajemen_admin' && (
                <AdminManagementView
                  currentUser={profile}
                  isActualSuperAdmin={isActualSuperAdmin}
                  profiles={profiles}
                  admins={admins}
                  registrations={registrations}
                  activityLogs={activityLogs}
                  onReload={() => void loadWorkspaceData()}
                />
              )}
              {activeTab === 'akademik_master' && (
                <AcademicMasterView
                  currentUser={profile}
                  profiles={profiles}
                  studyPrograms={studyPrograms}
                  courses={courses}
                  onReload={() => void loadWorkspaceData()}
                />
              )}
              {activeTab === 'jadwal' && (
                <ScheduleView
                  profile={profile}
                  effectiveRole={effectiveRole}
                  isActualSuperAdmin={isActualSuperAdmin}
                  officialSem1BSeeded={officialSem1BSeeded}
                  courses={courses}
                  schedules={schedules}
                  attendance={attendance}
                  onReload={() => void loadWorkspaceData()}
                />
              )}
              {activeTab === 'kalender' && (
                <KalenderView
                  schedules={schedules}
                  presentations={presentations}
                />
              )}
              {activeTab === 'absensi' && (
                <AttendanceView
                  profile={profile}
                  effectiveRole={effectiveRole}
                  profiles={profiles}
                  schedules={schedules}
                  attendance={attendance}
                  faceEnrollment={faceEnrollment}
                  initialSubTab={attendanceInitialTab}
                  onReload={() => void loadWorkspaceData()}
                />
              )}
              {activeTab === 'materi' && (
                <MaterialsView
                  profile={profile}
                  effectiveRole={effectiveRole}
                  courses={courses}
                  materials={materials}
                  onReload={() => void loadWorkspaceData()}
                />
              )}
              {activeTab === 'tugas' && (
                <AssignmentsView
                  profile={profile}
                  effectiveRole={effectiveRole}
                  courses={courses}
                  assignments={assignments}
                  submissions={submissions}
                  onReload={() => void loadWorkspaceData()}
                />
              )}
              {activeTab === 'nilai' && (
                <GradesView
                  profile={profile}
                  effectiveRole={effectiveRole}
                  profiles={profiles}
                  courses={courses}
                  grades={grades}
                  onReload={() => void loadWorkspaceData()}
                />
              )}
              {activeTab === 'uang_kas' && (
                <CashModuleView
                  profile={profile}
                  effectiveRole={effectiveRole}
                  isActualFinanceAdmin={isActualFinanceAdmin}
                  profiles={profiles}
                  cashConfig={cashConfig}
                  invoices={invoices}
                  payments={payments}
                  cashTransactions={cashTransactions}
                  paymentLogs={paymentLogs}
                  onReload={() => void loadWorkspaceData()}
                />
              )}
              {activeTab === 'info' && (
                <AnnouncementsView
                  profile={profile}
                  effectiveRole={effectiveRole}
                  announcements={announcements}
                  onReload={() => void loadWorkspaceData()}
                />
              )}
              {activeTab === 'organisasi' && (
                <ClassOrganizationView
                  profile={profile}
                  effectiveRole={effectiveRole}
                  classOrg={classOrg}
                  onReload={() => void loadWorkspaceData()}
                />
              )}
              {activeTab === 'musik' && (
                <MusicView
                  profile={profile}
                  effectiveRole={effectiveRole}
                  playlists={musicPlaylists}
                  playback={activePlayback}
                  onStartPlayback={(st) => setActivePlayback(st)}
                  onStopPlayback={() => setActivePlayback(null)}
                  onReload={() => void loadWorkspaceData()}
                />
              )}
              {activeTab === 'minigame' && <MiniGamesView />}
              {activeTab === 'notifikasi' && (
                <NotificationsView
                  profile={profile}
                  effectiveRole={effectiveRole}
                  notifications={notifications}
                  onReload={() => void loadWorkspaceData()}
                />
              )}
              {activeTab === 'profil' && (
                <ProfileSettingsView
                  profile={profile}
                  faceEnrollment={faceEnrollment}
                  darkMode={darkMode}
                  onToggleTheme={() => setDarkMode((v) => !v)}
                  onSignOut={() => void logOut()}
                  onReload={() => void loadWorkspaceData()}
                />
              )}
            </>
          )}
        </main>

        {/* Persistent YouTube Music Player Dock */}
        {activePlayback && (
          <NowPlayingDock
            playback={activePlayback}
            onChangeTrack={(nextIdx) =>
              setActivePlayback((prev) => (prev ? { ...prev, trackIndex: nextIdx } : null))
            }
            onToggleShuffle={() =>
              setActivePlayback((prev) => (prev ? { ...prev, shuffle: !prev.shuffle } : null))
            }
            onClose={() => setActivePlayback(null)}
          />
        )}

        {/* Persistent Bottom Navigation Bar (when user chooses bottom layout) */}
        {navLayout === 'bottom' && (
          <BottomNav
            profile={profile}
            effectiveRole={effectiveRole}
            activeTab={activeTab}
            unreadCount={unreadCount}
            darkMode={darkMode}
            onSelectTab={(tab) => {
              setAttendanceInitialTab(undefined);
              setActiveTab(tab);
            }}
            onToggleTheme={() => setDarkMode((v) => !v)}
            onSignOut={() => void logOut()}
            onOpenInstall={() => setInstallModalOpen(true)}
          />
        )}

        <InstallAppModal
          open={installModalOpen}
          onClose={() => setInstallModalOpen(false)}
        />
        <OfflineIndicator />
        </div>
      </div>
    </ErrorBoundary>
  );
}
