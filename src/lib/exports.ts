import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { AttendanceRecord, CashPayment, GradeItem } from '../types/campus';
import { formatDateId, formatRupiah, statusLabelId } from './format';

export function exportAttendanceExcel(rows: AttendanceRecord[], fileName = 'rekap-absensi-stai.xlsx') {
  const data = rows.map((r, i) => ({
    No: i + 1,
    Nama: r.studentName,
    NIM: r.nim,
    Kelas: r.className ?? '-',
    'Mata Kuliah': r.courseName,
    Dosen: r.lecturerName ?? '-',
    Tanggal: r.date,
    Status: r.status,
    Metode: r.method,
    Keterangan: r.correctionReason || r.notes || '-',
  }));
  const ws = XLSX.utils.json_to_sheet(data);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Rekap Absensi');
  XLSX.writeFile(wb, fileName);
}

export function exportAttendancePdf(rows: AttendanceRecord[], title = 'Rekapitulasi Kehadiran Mahasiswa') {
  const doc = new jsPDF({ orientation: 'landscape' });
  doc.setFontSize(14);
  doc.text('STAI SILIWANGI BANDUNG', 14, 15);
  doc.setFontSize(11);
  doc.text(title, 14, 22);
  doc.setFontSize(9);
  doc.text(`Dicetak: ${new Date().toLocaleDateString('id-ID')}`, 14, 28);

  autoTable(doc, {
    startY: 33,
    head: [['No', 'Nama', 'NIM', 'Kelas', 'Mata Kuliah', 'Tanggal', 'Status', 'Metode', 'Catatan']],
    body: rows.map((r, idx) => [
      idx + 1,
      r.studentName,
      r.nim,
      r.className ?? '-',
      r.courseName,
      formatDateId(r.date),
      r.status,
      r.method,
      r.correctionReason || r.notes || '-',
    ]),
    styles: { fontSize: 8 },
    headStyles: { fillColor: [15, 35, 66] },
  });

  doc.save('rekap-absensi-stai.pdf');
}

export function exportCashExcel(payments: CashPayment[], fileName = 'laporan-uang-kas-stai.xlsx') {
  const data = payments.map((p, idx) => ({
    No: idx + 1,
    'No Kuitansi': p.receiptNo ?? '-',
    Nama: p.studentName,
    NIM: p.nim,
    Kelas: p.className ?? '-',
    'Periode Bulan': p.periodLabels.join(', '),
    'Nominal/Bulan': p.unitAmount,
    Total: p.totalAmount,
    Metode: p.method.toUpperCase(),
    Status: statusLabelId(p.status),
    'Diverifikasi Oleh': p.verifiedByName ?? '-',
  }));
  const ws = XLSX.utils.json_to_sheet(data);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Laporan Uang Kas');
  XLSX.writeFile(wb, fileName);
}

export function exportCashPdf(payments: CashPayment[]) {
  const doc = new jsPDF({ orientation: 'landscape' });
  doc.setFontSize(14);
  doc.text('STAI SILIWANGI BANDUNG', 14, 15);
  doc.setFontSize(11);
  doc.text('Laporan Keuangan Uang Kas Mahasiswa', 14, 22);
  doc.setFontSize(9);
  const totalLunas = payments
    .filter((p) => p.status === 'lunas')
    .reduce((acc, p) => acc + p.totalAmount, 0);
  doc.text(
    `Total Terverifikasi Lunas: ${formatRupiah(totalLunas)}  |  Dicetak: ${new Date().toLocaleDateString('id-ID')}`,
    14,
    28
  );

  autoTable(doc, {
    startY: 33,
    head: [['No', 'Kuitansi', 'Nama', 'NIM', 'Kelas', 'Periode', 'Total', 'Metode', 'Status']],
    body: payments.map((p, idx) => [
      idx + 1,
      p.receiptNo ?? '-',
      p.studentName,
      p.nim,
      p.className ?? '-',
      p.periodLabels.join(', '),
      formatRupiah(p.totalAmount),
      p.method.toUpperCase(),
      statusLabelId(p.status),
    ]),
    styles: { fontSize: 8 },
    headStyles: { fillColor: [15, 35, 66] },
  });

  doc.save('laporan-uang-kas-stai.pdf');
}

export function exportPaymentReceiptPdf(payment: CashPayment) {
  const doc = new jsPDF();
  doc.setFillColor(15, 35, 66);
  doc.rect(0, 0, 210, 34, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(16);
  doc.text('STAI SILIWANGI BANDUNG', 18, 15);
  doc.setFontSize(10);
  doc.text('One Campus, One Digital Academic System — Kuitansi Pembayaran Resmi', 18, 23);

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(13);
  doc.text('KUITANSI UANG KAS MAHASISWA', 18, 48);

  doc.setFontSize(10);
  const rows: [string, string][] = [
    ['Nomor Kuitansi', payment.receiptNo || '-'],
    ['Status Pembayaran', statusLabelId(payment.status).toUpperCase()],
    ['Nama Mahasiswa', payment.studentName],
    ['NIM', payment.nim],
    ['Kelas', payment.className || '-'],
    ['Periode Dibayar', payment.periodLabels.join(', ')],
    ['Nominal per Bulan', formatRupiah(payment.unitAmount)],
    ['Jumlah Bulan', `${payment.periodKeys.length} Bulan`],
    ['Total Pembayaran', formatRupiah(payment.totalAmount)],
    ['Metode Pembayaran', payment.method.toUpperCase()],
    ['Kode Referensi', payment.referenceCode || '-'],
    ['Diverifikasi Oleh', payment.verifiedByName || 'Menunggu Verifikasi'],
  ];

  autoTable(doc, {
    startY: 55,
    theme: 'grid',
    head: [['Rincian', 'Keterangan']],
    body: rows,
    headStyles: { fillColor: [22, 49, 90] },
    columnStyles: { 0: { cellWidth: 65, fontStyle: 'bold' } },
  });

  const finalY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 155;
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  doc.text(
    'Dokumen ini dihasilkan secara otomatis oleh sistem STAI Siliwangi Digital Campus.',
    18,
    finalY + 14
  );
  doc.text(
    `Dicetak pada: ${new Date().toLocaleString('id-ID')}`,
    18,
    finalY + 20
  );

  doc.save(`kuitansi-${payment.receiptNo || payment.nim}.pdf`);
}

export function exportGradesExcel(grades: GradeItem[], fileName = 'nilai-akademik-stai.xlsx') {
  const data = grades.map((g, idx) => ({
    No: idx + 1,
    Nama: g.studentName,
    NIM: g.nim,
    Kelas: g.className ?? '-',
    Kode: g.courseCode ?? '-',
    'Mata Kuliah': g.courseName,
    Tugas: g.taskScore,
    UTS: g.utsScore,
    UAS: g.uasScore,
    'Nilai Akhir': g.finalScore,
    Huruf: g.letterGrade,
    Catatan: g.notes ?? '-',
  }));
  const ws = XLSX.utils.json_to_sheet(data);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Nilai Mahasiswa');
  XLSX.writeFile(wb, fileName);
}
