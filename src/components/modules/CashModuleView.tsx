import React, { useMemo, useState } from 'react';
import { deleteDoc, doc, serverTimestamp, setDoc, writeBatch } from 'firebase/firestore';
import {
  ArrowDownCircle,
  ArrowUpCircle,
  Check,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Plus,
  Printer,
  Settings,
  Trash2,
  X,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import {
  CASH_TRANSACTION_CATEGORIES,
  type CashConfig,
  type CashInvoice,
  type CashPayment,
  type CashTransactionItem,
  type PaymentAuditLogItem,
  type UserProfile,
  type UserRole,
} from '../../types/campus';
import {
  buildYearPeriods,
  formatDateId,
  formatRupiah,
  formatTimestampId,
  generateReceiptNo,
  getPeriodLabel,
  sanitizeUrl,
  statusLabelId,
  todayIso,
} from '../../lib/format';
import {
  exportCashExcel,
  exportCashPdf,
  exportPaymentReceiptPdf,
} from '../../lib/exports';

interface CashModuleViewProps {
  profile: UserProfile;
  effectiveRole: UserRole;
  isActualFinanceAdmin: boolean;
  profiles: UserProfile[];
  cashConfig: CashConfig;
  invoices: CashInvoice[];
  payments: CashPayment[];
  cashTransactions?: CashTransactionItem[];
  paymentLogs: PaymentAuditLogItem[];
  onReload: () => void;
}

export const CashModuleView: React.FC<CashModuleViewProps> = ({
  profile,
  effectiveRole,
  isActualFinanceAdmin,
  profiles,
  cashConfig,
  invoices,
  payments,
  cashTransactions = [],
  paymentLogs,
  onReload,
}) => {
  const isBendaharaView =
    (effectiveRole === 'SUPER_ADMIN' || effectiveRole === 'ADMIN') && isActualFinanceAdmin;
  const canManageLedger =
    effectiveRole === 'SUPER_ADMIN' || effectiveRole === 'ADMIN' || isActualFinanceAdmin;
  const [subTab, setSubTab] = useState<'mahasiswa' | 'verifikasi' | 'buku_kas' | 'riwayat' | 'pengaturan'>(
    isBendaharaView ? 'verifikasi' : 'mahasiswa'
  );
  const [txType, setTxType] = useState<'pemasukan' | 'pengeluaran'>('pengeluaran');
  const [txAmount, setTxAmount] = useState('');
  const [txDate, setTxDate] = useState(() => todayIso());
  const [txCategory, setTxCategory] = useState(CASH_TRANSACTION_CATEGORIES[2]);
  const [txPurpose, setTxPurpose] = useState('');
  const [txReference, setTxReference] = useState('');
  const [txProofUrl, setTxProofUrl] = useState('');
  const [txFilter, setTxFilter] = useState<'semua' | 'pemasukan' | 'pengeluaran'>('semua');
  const [txSearch, setTxSearch] = useState('');
  const [selectedYear, setSelectedYear] = useState(2027);
  const [selectedMonths, setSelectedMonths] = useState<string[]>([]);
  const [method, setMethod] = useState<'transfer' | 'qris' | 'tunai'>('transfer');
  const [referenceCode, setReferenceCode] = useState('');
  const [proofFileName, setProofFileName] = useState('');
  const [proofUrl, setProofUrl] = useState('');
  const [payNote, setPayNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [rejectReasonMap, setRejectReasonMap] = useState<Record<string, string>>({});

  // Settings form (Bendahara)
  const [cfgAmount, setCfgAmount] = useState(cashConfig.monthlyAmount);
  const [cfgDueDay, setCfgDueDay] = useState(cashConfig.dueDay);
  const [cfgBankName, setCfgBankName] = useState(cashConfig.bankName ?? 'Bank Syariah Indonesia (BSI)');
  const [cfgBankAccount, setCfgBankAccount] = useState(cashConfig.bankAccount ?? '');
  const [cfgAccountHolder, setCfgAccountHolder] = useState(cashConfig.accountHolder ?? '');

  // Generate invoice period state
  const [genPeriodKey, setGenPeriodKey] = useState('2027-01');

  // Direct approval (Bendahara submit disetujui langsung)
  const [directStudentUid, setDirectStudentUid] = useState('');
  const [directPeriodKey, setDirectPeriodKey] = useState('2027-01');
  const [directMethod, setDirectMethod] = useState<'tunai' | 'transfer'>('tunai');
  const [directNote, setDirectNote] = useState('');

  const monthlyRate = cashConfig.monthlyAmount || 8000;
  const myInvoices = useMemo(
    () =>
      invoices
        .filter((i) => i.studentUid === profile.uid)
        .sort((a, b) => a.periodKey.localeCompare(b.periodKey)),
    [invoices, profile.uid]
  );

  const yearPeriods = useMemo(() => buildYearPeriods(selectedYear), [selectedYear]);

  const myPayments = useMemo(
    () => payments.filter((p) => p.studentUid === profile.uid),
    [payments, profile.uid]
  );

  const getMyPeriodState = (periodKey: string) => {
    const inv = myInvoices.find((i) => i.periodKey === periodKey);
    const pendingPay = myPayments.find(
      (p) => p.status === 'menunggu_verifikasi' && p.periodKeys.includes(periodKey)
    );
    const approvedPay = myPayments.find(
      (p) => p.status === 'lunas' && p.periodKeys.includes(periodKey)
    );
    if (inv?.status === 'lunas' || approvedPay) {
      return {
        status: 'lunas' as const,
        amount: inv?.amount ?? monthlyRate,
        approvedBy: approvedPay?.verifiedByName || 'Bendahara',
        receiptNo: inv?.receiptNo || approvedPay?.receiptNo || '',
      };
    }
    if (inv?.status === 'menunggu_verifikasi' || pendingPay) {
      return {
        status: 'menunggu_verifikasi' as const,
        amount: inv?.amount ?? monthlyRate,
        approvedBy: '',
        receiptNo: '',
      };
    }
    return {
      status: inv?.status ?? ('belum_bayar' as const),
      amount: inv?.amount ?? monthlyRate,
      approvedBy: '',
      receiptNo: '',
    };
  };

  const myStats = useMemo(() => {
    const lunas = myInvoices
      .filter((i) => i.status === 'lunas')
      .reduce((acc, i) => acc + i.amount, 0);
    const tunggakan = myInvoices
      .filter((i) => i.status === 'belum_bayar' || i.status === 'terlambat' || i.status === 'ditolak')
      .reduce((acc, i) => acc + i.amount, 0);
    const menunggu = myPayments
      .filter((p) => p.status === 'menunggu_verifikasi')
      .reduce((acc, p) => acc + p.totalAmount, 0);
    return { lunas, tunggakan, menunggu };
  }, [myInvoices, myPayments]);

  const bendaharaStats = useMemo(() => {
    const totalLunas = payments
      .filter((p) => p.status === 'lunas')
      .reduce((acc, p) => acc + p.totalAmount, 0);
    const totalTunggakan = invoices
      .filter((i) => i.status === 'belum_bayar' || i.status === 'terlambat' || i.status === 'ditolak')
      .reduce((acc, i) => acc + i.amount, 0);
    const waitingCount = payments.filter((p) => p.status === 'menunggu_verifikasi').length;
    const rejectedCount = payments.filter((p) => p.status === 'ditolak').length;
    const paidStudentUids = new Set(
      invoices.filter((i) => i.status === 'lunas').map((i) => i.studentUid)
    );
    return {
      totalLunas,
      totalTunggakan,
      waitingCount,
      rejectedCount,
      paidStudents: paidStudentUids.size,
      totalStudents: new Set(invoices.map((i) => i.studentUid)).size,
    };
  }, [payments, invoices]);

  const ledgerStats = useMemo(() => {
    const pemasukanTambahan = cashTransactions
      .filter((t) => t.type === 'pemasukan')
      .reduce((acc, t) => acc + t.amount, 0);
    const totalPengeluaran = cashTransactions
      .filter((t) => t.type === 'pengeluaran')
      .reduce((acc, t) => acc + t.amount, 0);
    const iuranLunas = payments
      .filter((p) => p.status === 'lunas')
      .reduce((acc, p) => acc + p.totalAmount, 0);
    const saldoAkhir = iuranLunas + pemasukanTambahan - totalPengeluaran;
    return { pemasukanTambahan, totalPengeluaran, iuranLunas, saldoAkhir };
  }, [cashTransactions, payments]);

  const filteredTransactions = useMemo(() => {
    const q = txSearch.trim().toLowerCase();
    return [...cashTransactions]
      .filter((t) => (txFilter === 'semua' ? true : t.type === txFilter))
      .filter((t) =>
        q
          ? t.purpose.toLowerCase().includes(q) ||
            t.category.toLowerCase().includes(q) ||
            t.recordedByName.toLowerCase().includes(q)
          : true
      )
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [cashTransactions, txFilter, txSearch]);

  const handleAddTransaction = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = Number(txAmount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setFeedback('Nominal harus berupa angka lebih dari 0.');
      return;
    }
    if (!txPurpose.trim()) {
      setFeedback('Harap isi keterangan untuk apa uang kas diterima atau digunakan.');
      return;
    }
    setBusy(true);
    setFeedback('');
    try {
      const now = serverTimestamp();
      const txId = `tx_${txType}_${Date.now()}`;
      await setDoc(doc(db, 'cash_transactions', txId), {
        type: txType,
        amount: Math.round(numericAmount),
        date: txDate || todayIso(),
        category: txCategory.trim().slice(0, 80) || 'Lainnya',
        purpose: txPurpose.trim().slice(0, 500),
        referenceNo: txReference.trim().slice(0, 80),
        proofUrl: sanitizeUrl(txProofUrl) ?? '',
        recordedBy: profile.uid,
        recordedByName: profile.fullName,
        createdAt: now,
        updatedAt: now,
      });
      setTxAmount('');
      setTxPurpose('');
      setTxReference('');
      setTxProofUrl('');
      setFeedback(
        txType === 'pemasukan'
          ? `Pemasukan tambahan ${formatRupiah(Math.round(numericAmount))} berhasil dicatat.`
          : `Pengeluaran kas ${formatRupiah(Math.round(numericAmount))} berhasil dicatat.`
      );
      onReload();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'cash_transactions');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteTransaction = async (tx: CashTransactionItem) => {
    setBusy(true);
    try {
      await deleteDoc(doc(db, 'cash_transactions', tx.id));
      setFeedback(`Catatan "${tx.purpose}" telah dihapus dari buku kas.`);
      onReload();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `cash_transactions/${tx.id}`);
    } finally {
      setBusy(false);
    }
  };

  const toggleMonth = (periodKey: string) => {
    setSelectedMonths((prev) =>
      prev.includes(periodKey) ? prev.filter((k) => k !== periodKey) : [...prev, periodKey].sort()
    );
  };

  const selectPresetMonths = (count: number) => {
    const unpaidKeys = yearPeriods
      .filter((p) => {
        const inv = myInvoices.find((i) => i.periodKey === p.key);
        return !inv || inv.status === 'belum_bayar' || inv.status === 'ditolak' || inv.status === 'terlambat';
      })
      .map((p) => p.key)
      .slice(0, count);
    setSelectedMonths(unpaidKeys);
  };

  const handleSubmitPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedMonths.length === 0) {
      setFeedback('Pilih minimal 1 bulan tagihan yang akan dibayar.');
      return;
    }
    setBusy(true);
    setFeedback('');
    try {
      const now = serverTimestamp();
      const batch = writeBatch(db);
      const paymentId = `pay_${profile.uid.slice(0, 8)}_${Date.now()}`;
      const periodLabels = selectedMonths.map(getPeriodLabel);
      const totalAmount = monthlyRate * selectedMonths.length;

      // Always status menunggu_verifikasi — never auto-lunas from client upload!
      batch.set(doc(db, 'cash_payments', paymentId), {
        studentUid: profile.uid,
        studentName: profile.fullName,
        nim: profile.nim || '-',
        className: profile.className || '-',
        periodKeys: selectedMonths,
        periodLabels,
        unitAmount: monthlyRate,
        totalAmount,
        method,
        proofUrl: sanitizeUrl(proofUrl) ?? '',
        proofFileName: proofFileName.trim(),
        referenceCode: referenceCode.trim(),
        status: 'menunggu_verifikasi',
        notes: payNote.trim(),
        createdAt: now,
        updatedAt: now,
      });

      for (const pk of selectedMonths) {
        const existingInv = myInvoices.find((i) => i.periodKey === pk);
        const invId = existingInv?.id ?? `inv_${profile.uid.slice(0, 10)}_${pk}`.replace(/[^a-zA-Z0-9_-]/g, '');
        if (existingInv) {
          batch.update(doc(db, 'cash_invoices', invId), {
            status: 'menunggu_verifikasi',
            paymentMethod: method,
            updatedAt: now,
          });
        } else {
          batch.set(doc(db, 'cash_invoices', invId), {
            studentUid: profile.uid,
            studentName: profile.fullName,
            nim: profile.nim || '-',
            className: profile.className || '-',
            periodKey: pk,
            periodLabel: getPeriodLabel(pk),
            amount: monthlyRate,
            dueDate: `${pk}-${String(cashConfig.dueDay || 10).padStart(2, '0')}`,
            status: 'belum_bayar',
            paymentMethod: method,
            createdAt: now,
            updatedAt: now,
          });
        }
      }

      await batch.commit();
      setSelectedMonths([]);
      setReferenceCode('');
      setProofFileName('');
      setProofUrl('');
      setPayNote('');
      setFeedback(
        `Pengajuan pembayaran ${formatRupiah(totalAmount)} berhasil dikirim dan menunggu verifikasi Bendahara.`
      );
      onReload();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'cash_payments');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyPayment = async (
    payment: CashPayment,
    decision: 'lunas' | 'ditolak'
  ) => {
    const reason = (rejectReasonMap[payment.id] ?? '').trim();
    if (decision === 'ditolak' && !reason) {
      setFeedback('Harap isi alasan penolakan sebelum menolak pembayaran.');
      return;
    }
    setBusy(true);
    setFeedback('');
    try {
      const now = serverTimestamp();
      const batch = writeBatch(db);
      const receiptNo = decision === 'lunas' ? generateReceiptNo('KWT-STAI') : '';

      batch.update(doc(db, 'cash_payments', payment.id), {
        status: decision,
        verifiedBy: profile.uid,
        verifiedByName: profile.fullName,
        ...(decision === 'lunas'
          ? { receiptNo, rejectionReason: '' }
          : { rejectionReason: reason }),
        updatedAt: now,
      });

      for (const pk of payment.periodKeys) {
        const inv = invoices.find(
          (i) => i.studentUid === payment.studentUid && i.periodKey === pk
        );
        if (inv) {
          batch.update(doc(db, 'cash_invoices', inv.id), {
            status: decision === 'lunas' ? 'lunas' : 'ditolak',
            receiptNo: decision === 'lunas' ? receiptNo : '',
            paymentMethod: payment.method,
            notes:
              decision === 'ditolak'
                ? reason
                : `Disetujui lunas oleh ${profile.fullName}`,
            updatedAt: now,
          });
        } else {
          const invId = `inv_${payment.studentUid.slice(0, 10)}_${pk}`.replace(
            /[^a-zA-Z0-9_-]/g,
            ''
          );
          batch.set(doc(db, 'cash_invoices', invId), {
            studentUid: payment.studentUid,
            studentName: payment.studentName,
            nim: payment.nim || '-',
            className: payment.className || '-',
            periodKey: pk,
            periodLabel: getPeriodLabel(pk),
            amount: payment.unitAmount || monthlyRate,
            dueDate: `${pk}-${String(cashConfig.dueDay || 10).padStart(2, '0')}`,
            status: decision === 'lunas' ? 'lunas' : 'ditolak',
            receiptNo: decision === 'lunas' ? receiptNo : '',
            paymentMethod: payment.method,
            notes:
              decision === 'ditolak'
                ? reason
                : `Disetujui lunas oleh ${profile.fullName}`,
            createdAt: now,
            updatedAt: now,
          });
        }
      }

      batch.set(doc(db, 'payment_audit_logs', `plog_${Date.now()}`), {
        actorUid: profile.uid,
        actorEmail: profile.email,
        action: decision === 'lunas' ? 'SUBMIT_DISETUJUI_LUNAS' : 'TOLAK_PEMBAYARAN',
        paymentId: payment.id,
        studentUid: payment.studentUid,
        details: `${payment.studentName} (${payment.periodLabels.join(', ')}) sebesar ${formatRupiah(payment.totalAmount)} -> ${decision === 'lunas' ? 'Lunas (Disetujui)' : 'Ditolak'}${reason ? ` (Alasan: ${reason})` : ''}`,
        createdAt: now,
      });

      await batch.commit();
      setFeedback(
        decision === 'lunas'
          ? `Submit Disetujui berhasil: pembayaran ${payment.studentName} dinyatakan LUNAS (${receiptNo}).`
          : `Pembayaran ${payment.studentName} ditolak.`
      );
      onReload();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `cash_payments/${payment.id}`);
    } finally {
      setBusy(false);
    }
  };

  const handleDirectApprove = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = profiles.find((p) => p.uid === directStudentUid);
    if (!target || !directPeriodKey) {
      setFeedback('Pilih mahasiswa dan periode bulan terlebih dahulu.');
      return;
    }
    setBusy(true);
    setFeedback('');
    try {
      const now = serverTimestamp();
      const batch = writeBatch(db);
      const receiptNo = generateReceiptNo('KWT-STAI');
      const paymentId = `pay_${target.uid.slice(0, 8)}_${Date.now()}`;
      const periodLabel = getPeriodLabel(directPeriodKey);

      batch.set(doc(db, 'cash_payments', paymentId), {
        studentUid: target.uid,
        studentName: target.fullName,
        nim: target.nim || '-',
        className: target.className || '-',
        periodKeys: [directPeriodKey],
        periodLabels: [periodLabel],
        unitAmount: monthlyRate,
        totalAmount: monthlyRate,
        method: directMethod,
        referenceCode: receiptNo,
        status: 'lunas',
        verifiedBy: profile.uid,
        verifiedByName: profile.fullName,
        receiptNo,
        notes: directNote.trim() || `Disetujui langsung oleh ${profile.fullName}`,
        createdAt: now,
        updatedAt: now,
      });

      const existingInv = invoices.find(
        (i) => i.studentUid === target.uid && i.periodKey === directPeriodKey
      );
      const invId =
        existingInv?.id ??
        `inv_${target.uid.slice(0, 10)}_${directPeriodKey}`.replace(/[^a-zA-Z0-9_-]/g, '');

      if (existingInv) {
        batch.update(doc(db, 'cash_invoices', invId), {
          status: 'lunas',
          receiptNo,
          paymentMethod: directMethod,
          notes: `Disetujui lunas oleh ${profile.fullName}`,
          updatedAt: now,
        });
      } else {
        batch.set(doc(db, 'cash_invoices', invId), {
          studentUid: target.uid,
          studentName: target.fullName,
          nim: target.nim || '-',
          className: target.className || '-',
          periodKey: directPeriodKey,
          periodLabel,
          amount: monthlyRate,
          dueDate: `${directPeriodKey}-${String(cashConfig.dueDay || 10).padStart(2, '0')}`,
          status: 'lunas',
          receiptNo,
          paymentMethod: directMethod,
          notes: `Disetujui lunas oleh ${profile.fullName}`,
          createdAt: now,
          updatedAt: now,
        });
      }

      batch.set(doc(db, 'payment_audit_logs', `plog_${Date.now()}`), {
        actorUid: profile.uid,
        actorEmail: profile.email,
        action: 'SUBMIT_DISETUJUI_LANGSUNG',
        paymentId,
        studentUid: target.uid,
        details: `${target.fullName} (${periodLabel}) sebesar ${formatRupiah(monthlyRate)} -> Lunas (Disetujui langsung)`,
        createdAt: now,
      });

      await batch.commit();
      setDirectNote('');
      setFeedback(
        `Submit Disetujui berhasil: kas ${target.fullName} periode ${periodLabel} dinyatakan LUNAS (${receiptNo}).`
      );
      onReload();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'cash_payments');
    } finally {
      setBusy(false);
    }
  };

  const handleGenerateBulkInvoices = async () => {
    const targetStudents = profiles.filter((p) => p.role === 'MAHASISWA');
    if (targetStudents.length === 0) {
      setFeedback('Belum ada mahasiswa aktif terdaftar untuk dibuatkan tagihan.');
      return;
    }
    setBusy(true);
    try {
      const batch = writeBatch(db);
      const now = serverTimestamp();
      let created = 0;
      for (const st of targetStudents) {
        const already = invoices.find(
          (i) => i.studentUid === st.uid && i.periodKey === genPeriodKey
        );
        if (already) continue;
        const id = `inv_${st.uid.slice(0, 10)}_${genPeriodKey}`.replace(/[^a-zA-Z0-9_-]/g, '');
        batch.set(doc(db, 'cash_invoices', id), {
          studentUid: st.uid,
          studentName: st.fullName,
          nim: st.nim || '-',
          className: st.className || '-',
          periodKey: genPeriodKey,
          periodLabel: getPeriodLabel(genPeriodKey),
          amount: monthlyRate,
          dueDate: `${genPeriodKey}-${String(cashConfig.dueDay || 10).padStart(2, '0')}`,
          status: 'belum_bayar',
          createdAt: now,
          updatedAt: now,
        });
        created++;
      }
      if (created > 0) await batch.commit();
      setFeedback(
        created > 0
          ? `${created} tagihan periode ${getPeriodLabel(genPeriodKey)} (${formatRupiah(monthlyRate)}) berhasil diterbitkan.`
          : `Semua mahasiswa sudah memiliki tagihan periode ${getPeriodLabel(genPeriodKey)}.`
      );
      onReload();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'cash_invoices');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await setDoc(doc(db, 'settings', 'cash_config'), {
        monthlyAmount: Number(cfgAmount),
        dueDay: Number(cfgDueDay),
        bankName: cfgBankName.trim(),
        bankAccount: cfgBankAccount.trim(),
        accountHolder: cfgAccountHolder.trim(),
        qrisEnabled: false,
        qrisNote: 'Payment gateway QRIS resmi belum terhubung. Gunakan Transfer Bank atau Tunai.',
        updatedBy: profile.uid,
        updatedAt: serverTimestamp(),
      });
      setFeedback(`Pengaturan kas berhasil diperbarui (${formatRupiah(Number(cfgAmount))}/bulan).`);
      onReload();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'settings/cash_config');
    } finally {
      setBusy(false);
    }
  };

  const visiblePayments = isBendaharaView
    ? payments
    : payments.filter((p) => p.studentUid === profile.uid);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            Uang Kas Bulanan Mahasiswa
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Tarif aktif <strong className="font-mono text-slate-900 dark:text-white">{formatRupiah(monthlyRate)}</strong> per bulan dengan sistem tunggakan kumulatif dan verifikasi bendahara.
          </p>
        </div>
        {isBendaharaView && (
          <div className="flex gap-2">
            <button
              onClick={() => exportCashExcel(payments)}
              disabled={payments.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium disabled:opacity-50"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" /> Excel
            </button>
            <button
              onClick={() => exportCashPdf(payments)}
              disabled={payments.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0F2342] text-white text-xs font-medium disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" /> PDF
            </button>
          </div>
        )}
      </div>

      {/* KPI Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {isBendaharaView ? (
          <>
            <div className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <p className="text-xs text-slate-500">Total Pemasukan Lunas</p>
              <p className="text-xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-1">
                {formatRupiah(bendaharaStats.totalLunas)}
              </p>
            </div>
            <div className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <p className="text-xs text-slate-500">Total Tunggakan</p>
              <p className="text-xl font-bold font-mono tabular-nums text-amber-700 dark:text-amber-400 mt-1">
                {formatRupiah(bendaharaStats.totalTunggakan)}
              </p>
            </div>
            <div className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <p className="text-xs text-slate-500">Menunggu Verifikasi</p>
              <p className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
                {bendaharaStats.waitingCount} transaksi
              </p>
            </div>
            <div className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <p className="text-xs text-slate-500">Mahasiswa Lunas</p>
              <p className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
                {bendaharaStats.paidStudents} / {bendaharaStats.totalStudents}
              </p>
            </div>
          </>
        ) : (
          <>
            <div className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <p className="text-xs text-slate-500">Nominal Bulanan</p>
              <p className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
                {formatRupiah(monthlyRate)}
              </p>
            </div>
            <div className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <p className="text-xs text-slate-500">Sudah Dibayar Lunas</p>
              <p className="text-xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-1">
                {formatRupiah(myStats.lunas)}
              </p>
            </div>
            <div className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <p className="text-xs text-slate-500">Menunggu Verifikasi</p>
              <p className="text-xl font-bold font-mono tabular-nums text-blue-700 dark:text-blue-400 mt-1">
                {formatRupiah(myStats.menunggu)}
              </p>
            </div>
            <div className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <p className="text-xs text-slate-500">Total Tunggakan</p>
              <p className="text-xl font-bold font-mono tabular-nums text-amber-700 dark:text-amber-400 mt-1">
                {formatRupiah(myStats.tunggakan)}
              </p>
            </div>
          </>
        )}
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1 p-1 bg-slate-200/70 dark:bg-slate-800/70 rounded-lg w-fit">
        <button
          onClick={() => setSubTab('mahasiswa')}
          className={`px-3.5 py-2 text-xs font-medium rounded-md ${
            subTab === 'mahasiswa' ? 'bg-white dark:bg-[#0F1A2E] shadow-sm text-slate-900 dark:text-white' : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          Tagihan & Bayar
        </button>
        {isBendaharaView && (
          <button
            onClick={() => setSubTab('verifikasi')}
            className={`px-3.5 py-2 text-xs font-medium rounded-md ${
              subTab === 'verifikasi' ? 'bg-white dark:bg-[#0F1A2E] shadow-sm text-slate-900 dark:text-white' : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Verifikasi ({bendaharaStats.waitingCount})
          </button>
        )}
        <button
          onClick={() => setSubTab('buku_kas')}
          className={`px-3.5 py-2 text-xs font-medium rounded-md ${
            subTab === 'buku_kas' ? 'bg-white dark:bg-[#0F1A2E] shadow-sm text-slate-900 dark:text-white' : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          Buku Kas & Pengeluaran ({cashTransactions.length})
        </button>
        <button
          onClick={() => setSubTab('riwayat')}
          className={`px-3.5 py-2 text-xs font-medium rounded-md ${
            subTab === 'riwayat' ? 'bg-white dark:bg-[#0F1A2E] shadow-sm text-slate-900 dark:text-white' : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          Riwayat & Kuitansi
        </button>
        {isBendaharaView && (
          <button
            onClick={() => setSubTab('pengaturan')}
            className={`px-3.5 py-2 text-xs font-medium rounded-md inline-flex items-center gap-1 ${
              subTab === 'pengaturan' ? 'bg-white dark:bg-[#0F1A2E] shadow-sm text-slate-900 dark:text-white' : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Settings className="w-3.5 h-3.5" /> Pengaturan
          </button>
        )}
      </div>

      {feedback && (
        <div className="p-3 rounded-lg bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900 text-sm text-blue-800 dark:text-blue-200">
          {feedback}
        </div>
      )}

      {/* TAB: Tagihan & Bayar */}
      {subTab === 'mahasiswa' && (
        <div className="grid lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Pilih Bulan Tagihan ({selectedYear})
              </h2>
              <div className="flex items-center gap-1.5">
                {[2026, 2027, 2028].map((y) => (
                  <button
                    key={y}
                    type="button"
                    onClick={() => setSelectedYear(y)}
                    className={`px-2.5 py-1 text-xs font-mono rounded ${
                      selectedYear === y
                        ? 'bg-[#0F2342] text-white'
                        : 'border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {y}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap gap-2 text-xs">
              <span className="text-slate-500 self-center">Pilih cepat:</span>
              {[1, 3, 6, 12].map((cnt) => (
                <button
                  key={cnt}
                  type="button"
                  onClick={() => selectPresetMonths(cnt)}
                  className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 font-mono tabular-nums"
                >
                  {cnt} bln ({formatRupiah(cnt * monthlyRate)})
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {yearPeriods.map((p) => {
                const state = getMyPeriodState(p.key);
                const status = state.status;
                const disabled = status === 'lunas' || status === 'menunggu_verifikasi';
                const checked = selectedMonths.includes(p.key);
                const labelText =
                  status === 'lunas'
                    ? 'Lunas · Disetujui'
                    : status === 'menunggu_verifikasi'
                    ? 'Menunggu Persetujuan'
                    : statusLabelId(status);
                return (
                  <button
                    key={p.key}
                    type="button"
                    disabled={disabled}
                    onClick={() => toggleMonth(p.key)}
                    className={`p-3 rounded-lg border text-left transition-colors ${
                      checked
                        ? 'border-[#0F2342] bg-[#0F2342] text-white dark:bg-blue-700 dark:border-blue-600'
                        : status === 'lunas'
                        ? 'border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300 cursor-default'
                        : status === 'menunggu_verifikasi'
                        ? 'border-blue-200 dark:border-blue-900 bg-blue-50/60 dark:bg-blue-950/30 text-blue-800 dark:text-blue-300 cursor-default'
                        : 'border-slate-200 dark:border-slate-700 hover:border-slate-400'
                    }`}
                  >
                    <p className="text-xs font-semibold truncate">{p.label}</p>
                    <p className={`text-[11px] font-mono tabular-nums mt-0.5 ${checked ? 'text-slate-200' : 'text-slate-500 dark:text-slate-400'}`}>
                      {formatRupiah(state.amount)} · {labelText}
                    </p>
                    {status === 'lunas' && state.approvedBy && (
                      <p className="text-[10px] text-emerald-700 dark:text-emerald-400 mt-1 truncate">
                        Disetujui: {state.approvedBy}
                      </p>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <form
            onSubmit={handleSubmitPayment}
            className="lg:col-span-5 bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4 h-fit"
          >
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Konfirmasi Pembayaran
            </h2>
            <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 text-xs space-y-1">
              <p className="text-slate-500">Rekening Tujuan:</p>
              <p className="font-semibold text-slate-900 dark:text-white">
                {cashConfig.bankName || 'BSI'} · <span className="font-mono">{cashConfig.bankAccount || 'Belum diatur'}</span>
              </p>
              <p className="text-slate-600 dark:text-slate-300">{cashConfig.accountHolder || '-'}</p>
            </div>

            <div className="flex items-center justify-between text-sm py-2 border-y border-slate-200 dark:border-slate-800">
              <span className="text-slate-600 dark:text-slate-400">
                Total ({selectedMonths.length} bulan)
              </span>
              <span className="font-mono font-bold text-lg text-slate-900 dark:text-white tabular-nums">
                {formatRupiah(selectedMonths.length * monthlyRate)}
              </span>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Metode Pembayaran
                </label>
                <select
                  value={method}
                  onChange={(e) => setMethod(e.target.value as 'transfer' | 'qris' | 'tunai')}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1A2E]"
                >
                  <option value="transfer">Transfer Bank (Verifikasi Manual)</option>
                  <option value="tunai">Tunai via Bendahara</option>
                  <option value="qris">QRIS (Payment Gateway belum aktif)</option>
                </select>
                {method === 'qris' && (
                  <p className="text-[11px] text-amber-700 dark:text-amber-400 mt-1">
                    {cashConfig.qrisNote || 'Gateway QRIS resmi belum dihubungkan. Pembayaran akan diverifikasi manual oleh bendahara.'}
                  </p>
                )}
              </div>

              <input
                value={referenceCode}
                onChange={(e) => setReferenceCode(e.target.value)}
                placeholder="Nomor Referensi / Berita Transfer"
                className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent"
              />
              <input
                value={proofFileName}
                onChange={(e) => setProofFileName(e.target.value)}
                placeholder="Nama file bukti bayar (cth: struk-bsi-jan.jpg)"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent"
              />
              <input
                value={proofUrl}
                onChange={(e) => setProofUrl(e.target.value)}
                placeholder="Tautan bukti transfer (https://...)"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent"
              />
              <input
                value={payNote}
                onChange={(e) => setPayNote(e.target.value)}
                placeholder="Catatan tambahan (opsional)"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent"
              />
            </div>

            <button
              type="submit"
              disabled={busy || selectedMonths.length === 0}
              className="w-full py-2.5 rounded-lg bg-[#0F2342] hover:bg-[#16315A] text-white text-sm font-semibold disabled:opacity-50"
            >
              {busy ? 'Mengirim Pengajuan...' : 'Kirim Bukti Pembayaran'}
            </button>
            <p className="text-[11px] text-slate-500">
              Status tidak langsung menjadi lunas sampai diperiksa dan disetujui Bendahara.
            </p>
          </form>
        </div>
      )}

      {/* TAB: Verifikasi Bendahara */}
      {subTab === 'verifikasi' && isBendaharaView && (
        <div className="space-y-6">
          {/* Direct Approval Form (Submit Disetujui Langsung) */}
          <form
            onSubmit={handleDirectApprove}
            className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3"
          >
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Submit Disetujui Langsung (Pembayaran Tunai / Transfer)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Status Lunas hanya aktif setelah Bendahara / Admin menekan tombol <strong>Submit Disetujui</strong>.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <select
                value={directStudentUid}
                onChange={(e) => setDirectStudentUid(e.target.value)}
                required
                className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1A2E]"
              >
                <option value="">Pilih Mahasiswa...</option>
                {profiles.map((p) => (
                  <option key={p.uid} value={p.uid}>
                    {p.fullName} {p.nim ? `(${p.nim})` : ''}
                  </option>
                ))}
              </select>
              <input
                type="month"
                value={directPeriodKey}
                onChange={(e) => setDirectPeriodKey(e.target.value)}
                required
                className="px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent"
              />
              <select
                value={directMethod}
                onChange={(e) => setDirectMethod(e.target.value as 'tunai' | 'transfer')}
                className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1A2E]"
              >
                <option value="tunai">Tunai</option>
                <option value="transfer">Transfer</option>
              </select>
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold disabled:opacity-50"
              >
                <Check className="w-4 h-4" /> Submit Disetujui (Lunas)
              </button>
            </div>
            <input
              value={directNote}
              onChange={(e) => setDirectNote(e.target.value)}
              placeholder="Catatan persetujuan (opsional, mis. Diterima Bendahara 1)"
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent"
            />
          </form>

          {/* Pending Verification Queue */}
          <div className="space-y-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Menunggu Persetujuan ({bendaharaStats.waitingCount})
            </h3>
            {payments.filter((p) => p.status === 'menunggu_verifikasi').length === 0 ? (
              <div className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center text-sm text-slate-500">
                Tidak ada pengajuan pembayaran menunggu persetujuan saat ini.
              </div>
            ) : (
              payments
                .filter((p) => p.status === 'menunggu_verifikasi')
                .map((pay) => {
                  const safeProof = sanitizeUrl(pay.proofUrl);
                  return (
                    <div
                      key={pay.id}
                      className="bg-white dark:bg-[#0F1A2E] border border-amber-200 dark:border-amber-900/60 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                    >
                      <div className="space-y-1 text-sm">
                        <p className="font-bold text-slate-900 dark:text-white">
                          {pay.studentName} · <span className="font-mono text-xs text-slate-500">{pay.nim}</span>
                        </p>
                        <p className="text-xs text-slate-600 dark:text-slate-300">
                          Periode: {pay.periodLabels.join(', ')} · Total:{' '}
                          <strong className="font-mono">{formatRupiah(pay.totalAmount)}</strong> ({pay.method.toUpperCase()})
                        </p>
                        <p className="text-xs text-slate-500">
                          Ref: {pay.referenceCode || '-'} · File: {pay.proofFileName || '-'}
                          {safeProof && (
                            <a
                              href={safeProof}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="ml-2 inline-flex items-center gap-1 text-blue-700 dark:text-blue-400 hover:underline"
                            >
                              Lihat Bukti <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </p>
                      </div>

                      <div className="flex flex-col sm:flex-row gap-2 shrink-0">
                        <input
                          placeholder="Alasan jika ditolak..."
                          value={rejectReasonMap[pay.id] ?? ''}
                          onChange={(e) =>
                            setRejectReasonMap((prev) => ({ ...prev, [pay.id]: e.target.value }))
                          }
                          className="px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent"
                        />
                        <button
                          onClick={() => handleVerifyPayment(pay, 'lunas')}
                          disabled={busy}
                          className="inline-flex items-center justify-center gap-1 px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold whitespace-nowrap disabled:opacity-50"
                        >
                          <Check className="w-3.5 h-3.5" /> Submit Disetujui (Lunas)
                        </button>
                        <button
                          onClick={() => handleVerifyPayment(pay, 'ditolak')}
                          disabled={busy}
                          className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg border border-red-300 dark:border-red-800 text-red-700 dark:text-red-400 text-xs font-medium whitespace-nowrap disabled:opacity-50"
                        >
                          <X className="w-3.5 h-3.5" /> Tolak
                        </button>
                      </div>
                    </div>
                  );
                })
            )}
          </div>

          {/* Recently Approved Payments */}
          {payments.filter((p) => p.status === 'lunas').length > 0 && (
            <div className="space-y-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Sudah Disetujui Lunas ({payments.filter((p) => p.status === 'lunas').length})
              </h3>
              <div className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
                {payments
                  .filter((p) => p.status === 'lunas')
                  .slice(0, 10)
                  .map((p) => (
                    <div
                      key={p.id}
                      className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <p className="font-bold text-slate-900 dark:text-white">
                          {p.studentName} · <span className="font-mono font-normal text-slate-500">{p.periodLabels.join(', ')}</span>
                        </p>
                        <p className="text-emerald-700 dark:text-emerald-400 mt-0.5">
                          Lunas · Disetujui oleh <strong>{p.verifiedByName || 'Bendahara'}</strong> · {p.receiptNo || '-'}
                        </p>
                      </div>
                      <span className="font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                        {formatRupiah(p.totalAmount)}
                      </span>
                    </div>
                  ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB: Buku Kas (Pemasukan Tambahan, Pengeluaran & Untuk Apa) */}
      {subTab === 'buku_kas' && (
        <div className="space-y-6">
          {/* Saldo Summary */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-[#0F1A2E] border border-[#0F2342]/30 dark:border-[#D4B04C]/40 rounded-xl p-5">
              <p className="text-xs text-slate-500">Saldo Kas Bersih</p>
              <p className="text-xl font-bold font-mono tabular-nums text-[#0F2342] dark:text-[#D4B04C] mt-1">
                {formatRupiah(ledgerStats.saldoAkhir)}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">Iuran + Tambahan − Keluar</p>
            </div>
            <div className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <p className="text-xs text-slate-500">Iuran Kas Lunas</p>
              <p className="text-xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-1">
                {formatRupiah(ledgerStats.iuranLunas)}
              </p>
            </div>
            <div className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <p className="text-xs text-slate-500">Pemasukan Tambahan</p>
              <p className="text-xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-1">
                + {formatRupiah(ledgerStats.pemasukanTambahan)}
              </p>
            </div>
            <div className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <p className="text-xs text-slate-500">Total Pengeluaran</p>
              <p className="text-xl font-bold font-mono tabular-nums text-red-600 dark:text-red-400 mt-1">
                − {formatRupiah(ledgerStats.totalPengeluaran)}
              </p>
            </div>
          </div>

          {/* Admin / Bendahara Input Form */}
          {canManageLedger && (
            <form
              onSubmit={handleAddTransaction}
              className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
            >
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Plus className="w-4 h-4 text-[#B8922E]" />
                  Catat Pemasukan Tambahan / Pengeluaran Kas
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Seluruh catatan akan tampil transparan kepada anggota kelas agar jelas uang kas digunakan untuk apa.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Jenis Transaksi
                  </label>
                  <select
                    value={txType}
                    onChange={(e) => setTxType(e.target.value as 'pemasukan' | 'pengeluaran')}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1A2E]"
                  >
                    <option value="pengeluaran">Pengeluaran Kas (-)</option>
                    <option value="pemasukan">Pemasukan Tambahan (+)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Nominal (Rp)
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={txAmount}
                    onChange={(e) => setTxAmount(e.target.value)}
                    placeholder="Contoh: 25000"
                    className="w-full px-3 py-2 text-xs font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Tanggal
                  </label>
                  <input
                    type="date"
                    required
                    value={txDate}
                    onChange={(e) => setTxDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Kategori
                  </label>
                  <select
                    value={txCategory}
                    onChange={(e) => setTxCategory(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1A2E]"
                  >
                    {CASH_TRANSACTION_CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
                <div className="lg:col-span-6">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Untuk Apa / Keperluan (Wajib)
                  </label>
                  <input
                    required
                    maxLength={500}
                    value={txPurpose}
                    onChange={(e) => setTxPurpose(e.target.value)}
                    placeholder="Mis. Fotokopi modul Landasan Pendidikan / Sumbangan acara maulid..."
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent"
                  />
                </div>
                <div className="lg:col-span-3">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    No. Nota / Ref (Opsional)
                  </label>
                  <input
                    maxLength={80}
                    value={txReference}
                    onChange={(e) => setTxReference(e.target.value)}
                    placeholder="Mis. NOTA-012"
                    className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent"
                  />
                </div>
                <div className="lg:col-span-3">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Link Bukti / Struk (Opsional)
                  </label>
                  <input
                    maxLength={800}
                    value={txProofUrl}
                    onChange={(e) => setTxProofUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent"
                  />
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0F2342] hover:bg-[#16315A] text-white text-xs font-semibold disabled:opacity-50"
                >
                  <Check className="w-3.5 h-3.5" />
                  {busy ? 'Menyimpan...' : txType === 'pemasukan' ? 'Simpan Pemasukan Tambahan' : 'Simpan Pengeluaran'}
                </button>
              </div>
            </form>
          )}

          {/* Filter & Search */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex gap-1 p-1 bg-slate-200/70 dark:bg-slate-800/70 rounded-lg">
              {(
                [
                  { id: 'semua', label: 'Semua' },
                  { id: 'pemasukan', label: 'Pemasukan Tambahan' },
                  { id: 'pengeluaran', label: 'Pengeluaran' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  onClick={() => setTxFilter(f.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md ${
                    txFilter === f.id
                      ? 'bg-white dark:bg-[#0F1A2E] text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <input
              value={txSearch}
              onChange={(e) => setTxSearch(e.target.value)}
              placeholder="Cari keperluan / kategori..."
              className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1A2E]"
            />
          </div>

          {/* Ledger Table */}
          <div className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 text-left text-xs text-slate-500">
                    <th className="py-3 px-4 font-medium">Tanggal</th>
                    <th className="py-3 px-4 font-medium">Jenis</th>
                    <th className="py-3 px-4 font-medium">Kategori</th>
                    <th className="py-3 px-4 font-medium">Untuk Apa / Keperluan</th>
                    <th className="py-3 px-4 font-medium">Dicatat Oleh</th>
                    <th className="py-3 px-4 font-medium text-right">Nominal</th>
                    {canManageLedger && <th className="py-3 px-4 font-medium text-right">Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredTransactions.map((tx) => {
                    const safeProof = sanitizeUrl(tx.proofUrl);
                    return (
                      <tr key={tx.id}>
                        <td className="py-3 px-4 font-mono text-xs tabular-nums whitespace-nowrap">
                          {formatDateId(tx.date)}
                        </td>
                        <td className="py-3 px-4 text-xs whitespace-nowrap">
                          {tx.type === 'pemasukan' ? (
                            <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400">
                              <ArrowDownCircle className="w-3.5 h-3.5" /> Tambahan
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 font-semibold text-red-600 dark:text-red-400">
                              <ArrowUpCircle className="w-3.5 h-3.5" /> Keluar
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300">
                          {tx.category}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-900 dark:text-white">
                          <p className="font-medium">{tx.purpose}</p>
                          {(tx.referenceNo || safeProof) && (
                            <p className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-2">
                              {tx.referenceNo && <span className="font-mono">Ref: {tx.referenceNo}</span>}
                              {safeProof && (
                                <a
                                  href={safeProof}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-blue-700 dark:text-blue-400 hover:underline inline-flex items-center gap-0.5"
                                >
                                  Bukti <ExternalLink className="w-3 h-3" />
                                </a>
                              )}
                            </p>
                          )}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          {tx.recordedByName}
                        </td>
                        <td
                          className={`py-3 px-4 text-right font-mono font-bold tabular-nums whitespace-nowrap ${
                            tx.type === 'pemasukan'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-red-600 dark:text-red-400'
                          }`}
                        >
                          {tx.type === 'pemasukan' ? '+' : '−'} {formatRupiah(tx.amount)}
                        </td>
                        {canManageLedger && (
                          <td className="py-3 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => void handleDeleteTransaction(tx)}
                              disabled={busy}
                              className="p-1.5 rounded text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 disabled:opacity-50"
                              aria-label="Hapus transaksi kas"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {filteredTransactions.length === 0 && (
              <p className="p-8 text-center text-sm text-slate-500">
                Belum ada catatan pemasukan tambahan atau pengeluaran kas.
              </p>
            )}
          </div>
        </div>
      )}

      {/* TAB: Riwayat & Kuitansi */}
      {subTab === 'riwayat' && (
        <div className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 text-left text-xs text-slate-500">
                  <th className="py-3 px-4 font-medium">Kuitansi</th>
                  <th className="py-3 px-4 font-medium">Mahasiswa</th>
                  <th className="py-3 px-4 font-medium">Periode</th>
                  <th className="py-3 px-4 font-medium text-right">Total</th>
                  <th className="py-3 px-4 font-medium">Status & Persetujuan</th>
                  <th className="py-3 px-4 font-medium text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {visiblePayments.map((p) => (
                  <tr key={p.id}>
                    <td className="py-3 px-4 font-mono text-xs text-slate-700 dark:text-slate-300">
                      {p.receiptNo || '-'}
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-medium text-slate-900 dark:text-white">{p.studentName}</p>
                      <p className="text-xs font-mono text-slate-500">{p.nim}</p>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300">
                      {p.periodLabels.join(', ')}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums">
                      {formatRupiah(p.totalAmount)}
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <span
                        className={`font-semibold ${
                          p.status === 'lunas'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : p.status === 'ditolak'
                            ? 'text-red-600 dark:text-red-400'
                            : 'text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        {p.status === 'lunas'
                          ? 'Lunas (Disetujui)'
                          : p.status === 'menunggu_verifikasi'
                          ? 'Menunggu Persetujuan'
                          : statusLabelId(p.status)}
                      </span>
                      {p.status === 'lunas' && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          Oleh: {p.verifiedByName || 'Bendahara'}
                        </p>
                      )}
                      {p.status === 'ditolak' && p.rejectionReason && (
                        <p className="text-[11px] text-red-600 dark:text-red-400 mt-0.5">
                          {p.rejectionReason}
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right">
                      {p.status === 'lunas' && (
                        <button
                          onClick={() => exportPaymentReceiptPdf(p)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline"
                        >
                          <Printer className="w-3.5 h-3.5" /> Kuitansi PDF
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {visiblePayments.length === 0 && (
            <p className="p-8 text-center text-sm text-slate-500">
              Belum ada riwayat transaksi uang kas.
            </p>
          )}
        </div>
      )}

      {/* TAB: Pengaturan Bendahara */}
      {subTab === 'pengaturan' && isBendaharaView && (
        <div className="grid lg:grid-cols-2 gap-6">
          <form
            onSubmit={handleSaveSettings}
            className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
          >
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Konfigurasi Tarif & Rekening Kas
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Nominal / Bulan (Rp)
                </label>
                <input
                  type="number"
                  min={1000}
                  step={500}
                  value={cfgAmount}
                  onChange={(e) => setCfgAmount(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Tanggal Jatuh Tempo
                </label>
                <input
                  type="number"
                  min={1}
                  max={28}
                  value={cfgDueDay}
                  onChange={(e) => setCfgDueDay(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent"
                />
              </div>
            </div>
            <input
              value={cfgBankName}
              onChange={(e) => setCfgBankName(e.target.value)}
              placeholder="Nama Bank"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent"
            />
            <input
              value={cfgBankAccount}
              onChange={(e) => setCfgBankAccount(e.target.value)}
              placeholder="Nomor Rekening"
              className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent"
            />
            <input
              value={cfgAccountHolder}
              onChange={(e) => setCfgAccountHolder(e.target.value)}
              placeholder="Atas Nama Rekening"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent"
            />
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 rounded-lg bg-[#0F2342] text-white text-sm font-medium"
            >
              Simpan Pengaturan Kas
            </button>
          </form>

          <div className="space-y-6">
            <div className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Terbitkan Tagihan Bulanan Massal
              </h2>
              <p className="text-xs text-slate-500">
                Membuat tagihan {formatRupiah(monthlyRate)} untuk semua mahasiswa aktif tanpa menggandakan tagihan yang sudah ada.
              </p>
              <div className="flex gap-2">
                <input
                  type="month"
                  value={genPeriodKey}
                  onChange={(e) => setGenPeriodKey(e.target.value)}
                  className="flex-1 px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent"
                />
                <button
                  onClick={handleGenerateBulkInvoices}
                  disabled={busy}
                  className="px-4 py-2 rounded-lg bg-[#0F2342] text-white text-sm font-medium whitespace-nowrap"
                >
                  Terbitkan
                </button>
              </div>
            </div>

            <div className="bg-white dark:bg-[#0F1A2E] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Audit Log Pembayaran
              </h3>
              <div className="space-y-2 max-h-48 overflow-y-auto text-xs">
                {paymentLogs.map((l) => (
                  <p key={l.id} className="text-slate-600 dark:text-slate-400">
                    <strong className="text-slate-900 dark:text-white">{formatTimestampId(l.createdAt)}</strong> · {l.details}
                  </p>
                ))}
                {paymentLogs.length === 0 && (
                  <p className="text-slate-400">Belum ada catatan audit pembayaran.</p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
