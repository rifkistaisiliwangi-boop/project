import React, { useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  Monitor,
  Share,
  Smartphone,
  X,
} from 'lucide-react';
import { CAMPUS_ASSETS } from '../types/campus';
import { usePWAInstall, useOnlineStatus } from '../hooks/usePWAInstall';

interface InstallAppModalProps {
  open: boolean;
  onClose: () => void;
}

export const InstallAppModal: React.FC<InstallAppModalProps> = ({ open, onClose }) => {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [activeTab, setActiveTab] = useState<'android' | 'ios' | 'desktop'>(
    isIOS ? 'ios' : isAndroid ? 'android' : 'android'
  );
  const [copied, setCopied] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  if (!open) return null;

  const appUrl = typeof window !== 'undefined' ? window.location.origin : '';

  const handleInstallClick = async () => {
    setInstalling(true);
    setStatusMsg('');
    try {
      const ok = await install();
      if (ok) {
        setStatusMsg('Aplikasi berhasil dipasang di layar utama perangkat Anda!');
      } else {
        setStatusMsg('Instalasi dibatalkan. Anda bisa memasangnya kapan saja dari menu ini.');
      }
    } finally {
      setInstalling(false);
    }
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(appUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setStatusMsg('Salin manual alamat aplikasi dari bilah browser Anda.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] bg-slate-950/65 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Download Aplikasi STAI Siliwangi"
    >
      <div
        className="w-full max-w-md bg-white dark:bg-[#0F1A2E] rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-5 bg-gradient-to-br from-[#0F2342] to-[#16315A] text-white relative">
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="absolute top-4 right-4 p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="flex items-center gap-3.5 pr-8">
            <img
              src="/pwa-192x192.png"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).src = CAMPUS_ASSETS.emblem;
              }}
              alt="Logo STAI Siliwangi"
              className="w-14 h-14 rounded-xl bg-white p-1 object-contain shadow-md shrink-0"
            />
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#D4B04C]">
                Aplikasi Digital Campus
              </p>
              <h2 className="text-lg font-bold leading-tight">STAI Siliwangi</h2>
              <p className="text-xs text-slate-200/90 mt-0.5">
                Pasang di layar utama HP &amp; laptop — cepat &amp; ringan
              </p>
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          {isInstalled ? (
            <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 flex items-center gap-3">
              <CheckCircle2 className="w-6 h-6 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <div className="text-xs text-emerald-900 dark:text-emerald-200">
                <p className="font-bold">Aplikasi sudah terpasang!</p>
                <p className="mt-0.5">Anda sedang membuka STAI Siliwangi Digital Campus sebagai aplikasi terinstal.</p>
              </div>
            </div>
          ) : isInstallable ? (
            <div className="space-y-2.5">
              <button
                type="button"
                disabled={installing}
                onClick={() => void handleInstallClick()}
                className="w-full py-3 px-4 rounded-xl bg-[#0F2342] hover:bg-[#16315A] text-white text-sm font-bold flex items-center justify-center gap-2 shadow-sm disabled:opacity-60 transition-colors"
              >
                <Download className="w-4 h-4 text-[#D4B04C]" />
                {installing ? 'Memasang aplikasi...' : 'Instal Aplikasi Sekarang'}
              </button>
              <p className="text-[11px] text-center text-slate-500 dark:text-slate-400">
                Tidak perlu Play Store — langsung terpasang sebagai ikon aplikasi resmi di perangkat Anda.
              </p>
            </div>
          ) : null}

          {statusMsg && (
            <div className="p-3 rounded-lg bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900 text-xs text-blue-800 dark:text-blue-200">
              {statusMsg}
            </div>
          )}

          {/* Device-specific guide */}
          {!isInstalled && (
            <div className="space-y-3">
              <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
                Panduan Cara Pasang Manual:
              </p>

              <div className="flex gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setActiveTab('android')}
                  className={`flex-1 py-1.5 rounded-md inline-flex items-center justify-center gap-1 transition-colors ${
                    activeTab === 'android'
                      ? 'bg-white dark:bg-[#0F1A2E] text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  Android
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('ios')}
                  className={`flex-1 py-1.5 rounded-md inline-flex items-center justify-center gap-1 transition-colors ${
                    activeTab === 'ios'
                      ? 'bg-white dark:bg-[#0F1A2E] text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <Share className="w-3.5 h-3.5" />
                  iPhone / iPad
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('desktop')}
                  className={`flex-1 py-1.5 rounded-md inline-flex items-center justify-center gap-1 transition-colors ${
                    activeTab === 'desktop'
                      ? 'bg-white dark:bg-[#0F1A2E] text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <Monitor className="w-3.5 h-3.5" />
                  Laptop / PC
                </button>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300 space-y-2 leading-relaxed">
                {activeTab === 'android' && (
                  <ol className="list-decimal list-inside space-y-1.5">
                    <li>Buka link aplikasi ini di browser <strong>Google Chrome</strong>.</li>
                    <li>Ketuk ikon titik tiga (<strong>⋮</strong>) di pojok kanan atas browser.</li>
                    <li>Pilih <strong>&ldquo;Instal aplikasi&rdquo;</strong> atau <strong>&ldquo;Tambahkan ke layar utama&rdquo;</strong>.</li>
                    <li>Konfirmasi dengan menekan <strong>Instal</strong>. Ikon STAI Siliwangi akan muncul di layar HP Anda!</li>
                  </ol>
                )}
                {activeTab === 'ios' && (
                  <ol className="list-decimal list-inside space-y-1.5">
                    <li>Buka link aplikasi ini menggunakan browser <strong>Safari</strong>.</li>
                    <li>Ketuk tombol <strong>Bagikan (Share)</strong> di bagian bawah layar.</li>
                    <li>Gulir ke bawah lalu pilih <strong>&ldquo;Tambah ke Layar Utama&rdquo; (Add to Home Screen)</strong>.</li>
                    <li>Ketuk <strong>Tambah</strong> di pojok kanan atas. Aplikasi siap digunakan layar penuh!</li>
                  </ol>
                )}
                {activeTab === 'desktop' && (
                  <ol className="list-decimal list-inside space-y-1.5">
                    <li>Buka aplikasi di browser <strong>Chrome</strong> atau <strong>Microsoft Edge</strong>.</li>
                    <li>Klik ikon <strong>Instal (⊕)</strong> di sisi kanan bilah alamat browser.</li>
                    <li>Klik <strong>Instal</strong> untuk menjalankan STAI Siliwangi seperti aplikasi desktop mandiri.</li>
                  </ol>
                )}
              </div>

              {appUrl && (
                <button
                  type="button"
                  onClick={() => void handleCopyLink()}
                  className="w-full py-2.5 px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center justify-center gap-1.5"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      Link aplikasi berhasil disalin!
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Salin Link Aplikasi
                    </>
                  )}
                </button>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={onClose}
            className="w-full py-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;
  return (
    <div className="fixed top-3 left-1/2 -translate-x-1/2 z-[70] flex items-center gap-2 rounded-full bg-amber-500 px-3.5 py-1.5 text-xs font-semibold text-white shadow-lg">
      <span className="h-2 w-2 rounded-full bg-white animate-pulse" />
      Mode Offline — Menampilkan data tersimpan
    </div>
  );
};
