import { getDownloadURL, ref, uploadBytesResumable } from 'firebase/storage';
import { storage } from './firebase';

export const MAX_AUDIO_SIZE_BYTES = 15 * 1024 * 1024; // 15 MB

const ALLOWED_EXTENSIONS = new Set([
  'mp3',
  'm4a',
  'wav',
  'ogg',
  'webm',
  'aac',
  'flac',
  'mp4',
]);

export function validateAudioFile(file: File): string | null {
  if (!file) return 'Pilih file musik terlebih dahulu.';
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  const isAudioMime = file.type.startsWith('audio/');
  const isAllowedExt = ALLOWED_EXTENSIONS.has(ext);
  if (!isAudioMime && !isAllowedExt) {
    return 'Format file tidak didukung. Gunakan MP3, M4A, WAV, OGG, AAC, FLAC, atau WEBM.';
  }
  if (file.size === 0) {
    return 'File audio kosong atau rusak.';
  }
  if (file.size > MAX_AUDIO_SIZE_BYTES) {
    return `Ukuran file terlalu besar (${formatFileSize(file.size)}). Maksimal 15 MB per lagu.`;
  }
  return null;
}

export function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function guessTitleFromFilename(fileName: string): string {
  const withoutExt = fileName.replace(/\.[^.]+$/, '');
  const cleaned = withoutExt
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return (cleaned || 'Lagu Upload').slice(0, 120);
}

export function sanitizeAudioFileName(fileName: string): string {
  return fileName
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/_+/g, '_')
    .slice(0, 80);
}

export function isSafeAudioUrl(url?: string): boolean {
  if (!url) return false;
  return url.startsWith('https://') || url.startsWith('blob:');
}

export function uploadAudioToFirebaseStorage(
  file: File,
  uid: string,
  onProgress?: (percent: number) => void
): Promise<string> {
  return new Promise((resolve, reject) => {
    const safeName = sanitizeAudioFileName(file.name);
    const storagePath = `music_uploads/${uid}/${Date.now()}_${safeName}`;
    const storageRef = ref(storage, storagePath);
    const task = uploadBytesResumable(storageRef, file, {
      contentType: file.type || 'audio/mpeg',
    });

    task.on(
      'state_changed',
      (snapshot) => {
        if (snapshot.totalBytes > 0 && onProgress) {
          onProgress(Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100));
        }
      },
      (err) => {
        reject(err);
      },
      async () => {
        try {
          const url = await getDownloadURL(task.snapshot.ref);
          resolve(url);
        } catch (err) {
          reject(err);
        }
      }
    );
  });
}

export function getAudioUploadErrorMessage(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code)
      : '';
  if (code.includes('unauthorized') || code.includes('permission')) {
    return 'Penyimpanan cloud Firebase Storage belum mengizinkan upload. File tetap diputar langsung di perangkat Anda.';
  }
  if (code.includes('bucket-not-found') || code.includes('no-default-bucket')) {
    return 'Bucket Firebase Storage belum aktif di proyek ini. File tetap diputar langsung di perangkat Anda.';
  }
  if (code.includes('quota-exceeded')) {
    return 'Kuota penyimpanan cloud sedang penuh. File tetap diputar langsung di perangkat Anda.';
  }
  return 'Gagal mengunggah ke penyimpanan cloud. File tetap diputar langsung di perangkat Anda.';
}
