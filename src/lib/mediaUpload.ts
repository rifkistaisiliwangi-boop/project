import { getDownloadURL, ref, uploadBytesResumable } from 'firebase/storage';
import { storage } from './firebase';

export const MAX_STATUS_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB before compression
export const MAX_STATUS_VIDEO_BYTES = 25 * 1024 * 1024; // 25 MB
export const MAX_FIRESTORE_DATA_URL_LEN = 380000; // safely below 400k rule & 1MB doc limit

const ALLOWED_IMAGE_EXT = new Set(['jpg', 'jpeg', 'png', 'webp', 'gif', 'heic', 'heif']);
const ALLOWED_VIDEO_EXT = new Set(['mp4', 'webm', 'mov', 'm4v', '3gp', 'ogg']);

export function validateStatusImageFile(file: File): string | null {
  if (!file) return 'Pilih file gambar terlebih dahulu.';
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  const isImageMime = file.type.startsWith('image/');
  if (!isImageMime && !ALLOWED_IMAGE_EXT.has(ext)) {
    return 'Format gambar tidak didukung. Gunakan JPG, PNG, WebP, atau GIF.';
  }
  if (file.type === 'image/svg+xml' || ext === 'svg') {
    return 'Format SVG tidak didukung untuk status foto. Gunakan JPG, PNG, atau WebP.';
  }
  if (file.size === 0) return 'File gambar kosong atau rusak.';
  if (file.size > MAX_STATUS_IMAGE_BYTES) {
    return `Ukuran foto terlalu besar (${formatMediaSize(file.size)}). Maksimal 10 MB.`;
  }
  return null;
}

export function validateStatusVideoFile(file: File): string | null {
  if (!file) return 'Pilih file video terlebih dahulu.';
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  const isVideoMime = file.type.startsWith('video/');
  if (!isVideoMime && !ALLOWED_VIDEO_EXT.has(ext)) {
    return 'Format video tidak didukung. Gunakan MP4, WebM, MOV, atau M4V.';
  }
  if (file.size === 0) return 'File video kosong atau rusak.';
  if (file.size > MAX_STATUS_VIDEO_BYTES) {
    return `Ukuran video terlalu besar (${formatMediaSize(file.size)}). Maksimal 25 MB.`;
  }
  return null;
}

export function formatMediaSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function sanitizeStatusMediaUrl(url?: string, allowBlob = false): string | undefined {
  if (!url) return undefined;
  const trimmed = url.trim();
  if (!trimmed) return undefined;
  if (allowBlob && trimmed.startsWith('blob:')) return trimmed;
  if (trimmed.startsWith('/')) return trimmed;
  if (/^data:image\/(jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return trimmed;
    }
  } catch {
    return undefined;
  }
  return undefined;
}

function sanitizeStorageFileName(fileName: string): string {
  return fileName
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/_+/g, '_')
    .slice(0, 80);
}

/**
 * Compresses an uploaded image into a JPEG data URL small enough to store safely
 * in Firestore as a fallback if Firebase Storage rules are not yet enabled.
 */
export async function compressImageToDataUrl(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Gagal membaca file gambar.'));
      el.src = objectUrl;
    });

    const attempts: { maxDim: number; quality: number }[] = [
      { maxDim: 960, quality: 0.78 },
      { maxDim: 800, quality: 0.68 },
      { maxDim: 640, quality: 0.58 },
      { maxDim: 520, quality: 0.48 },
    ];

    for (const { maxDim, quality } of attempts) {
      const ratio = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
      const targetW = Math.max(1, Math.round((img.width || 1) * ratio));
      const targetH = Math.max(1, Math.round((img.height || 1) * ratio));
      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Browser tidak mendukung kompresi gambar.');
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, targetW, targetH);
      ctx.drawImage(img, 0, 0, targetW, targetH);
      const dataUrl = canvas.toDataURL('image/jpeg', quality);
      if (dataUrl.length <= MAX_FIRESTORE_DATA_URL_LEN) {
        return dataUrl;
      }
    }

    throw new Error('Ukuran gambar setelah kompresi masih terlalu besar. Pilih foto yang lebih kecil.');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function uploadStatusMediaToStorage(
  file: File,
  uid: string,
  kind: 'image' | 'video',
  onProgress?: (percent: number) => void
): Promise<string> {
  return new Promise((resolve, reject) => {
    const safeName = sanitizeStorageFileName(file.name);
    const storagePath = `status_media/${uid}/${kind}_${Date.now()}_${safeName}`;
    const storageRef = ref(storage, storagePath);
    const task = uploadBytesResumable(storageRef, file, {
      contentType: file.type || (kind === 'video' ? 'video/mp4' : 'image/jpeg'),
    });

    task.on(
      'state_changed',
      (snapshot) => {
        if (snapshot.totalBytes > 0 && onProgress) {
          onProgress(Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100));
        }
      },
      (err) => reject(err),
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

export function getStatusUploadErrorMessage(err: unknown, kind: 'image' | 'video'): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code)
      : '';
  if (kind === 'video') {
    if (code.includes('unauthorized') || code.includes('permission')) {
      return 'Upload video membutuhkan izin Firebase Storage yang aktif di konsol Firebase. Untuk sementara, Anda bisa mengunggah foto (otomatis terkompres) atau menempel link video HTTPS.';
    }
    if (code.includes('bucket-not-found') || code.includes('no-default-bucket')) {
      return 'Bucket Firebase Storage belum aktif untuk upload video. Anda tetap bisa mengunggah status foto langsung atau menempel link video HTTPS.';
    }
    return 'Gagal mengunggah video ke cloud storage. Coba lagi atau gunakan link video HTTPS / upload foto.';
  }
  return 'Gagal mengunggah foto. Pastikan file berupa JPG/PNG/WebP yang valid.';
}
