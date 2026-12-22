import type { ManagedPhotoItem, MediaOwnerType } from './types';

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB (NFR-17)
export const MAX_PROPERTY_PHOTOS = 10;
export const TARGET_3G_WEBP_MAX_BYTES = 400 * 1024; // 400 KB target for mobile 3G

export const ALLOWED_IMAGE_MIME_TYPES = [
  'image/webp',
  'image/jpeg',
  'image/png',
] as const;

export const ALLOWED_DOCUMENT_MIME_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export type FileMetadataLike = {
  name: string;
  type: string;
  size: number;
};

export type FileValidationResult =
  | { valid: true }
  | { valid: false; reason: string };

export const MIN_PHOTO_LONG_EDGE_PX = 1920;
export const MIN_PHOTO_SHORT_EDGE_PX = 1080;

/**
 * Enforces a minimum 1080p resolution for property photos in either landscape (≥1920×1080)
 * or portrait (≥1080×1920) orientation.
 */
export function validatePropertyPhotoResolution(
  width: number,
  height: number,
  filename: string,
): FileValidationResult {
  const longEdge = Math.max(width, height);
  const shortEdge = Math.min(width, height);
  if (longEdge < MIN_PHOTO_LONG_EDGE_PX || shortEdge < MIN_PHOTO_SHORT_EDGE_PX) {
    return {
      valid: false,
      reason: `"${filename}" is ${width}×${height} and may look blurry when enlarged. Please upload a photo that is at least 1920×1080 (landscape) or 1080×1920 (portrait).`,
    };
  }
  return { valid: true };
}

export async function validatePropertyPhotoDimensions(file: File): Promise<FileValidationResult> {
  let width = 0;
  let height = 0;

  try {
    if (typeof createImageBitmap === 'function') {
      const bitmap = await createImageBitmap(file);
      width = bitmap.width;
      height = bitmap.height;
      bitmap.close();
    } else {
      const dimensions = await readImageDimensions(file);
      width = dimensions.width;
      height = dimensions.height;
    }
  } catch {
    return {
      valid: false,
      reason: `Unable to read the dimensions of "${file.name}". Please choose a valid JPEG, PNG, or WebP image.`,
    };
  }

  return validatePropertyPhotoResolution(width, height, file.name);
}

function readImageDimensions(file: File): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve({ width: image.naturalWidth, height: image.naturalHeight });
    };
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Unable to read image dimensions.'));
    };
    image.src = objectUrl;
  });
}

/**
 * Early client-side check matching the API and PostgreSQL rules (`S1-09-T6`, `NFR-17`):
 * rejects empty files, files larger than 5 MB, path-traversal names, and disallowed MIME types.
 */
export function validateMediaFile(
  file: FileMetadataLike,
  ownerType: MediaOwnerType,
): FileValidationResult {
  if (!file || !file.name.trim()) {
    return { valid: false, reason: 'Please select a valid file.' };
  }
  if (file.name.includes('..') || file.name.includes('/') || file.name.includes('\\')) {
    return { valid: false, reason: 'File name must not contain path separators.' };
  }
  if (file.size <= 0) {
    return { valid: false, reason: 'This file is empty. Please choose another file.' };
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return {
      valid: false,
      reason: `"${file.name}" is ${formatBytes(file.size)}, which exceeds the 5 MB upload limit.`,
    };
  }

  const normalizedType = file.type.trim().toLowerCase();
  const allowed: readonly string[] =
    ownerType === 'VERIFICATION_DOCUMENT'
      ? ALLOWED_DOCUMENT_MIME_TYPES
      : ALLOWED_IMAGE_MIME_TYPES;

  if (!allowed.includes(normalizedType)) {
    const hint =
      ownerType === 'VERIFICATION_DOCUMENT'
        ? 'PDF, JPEG, PNG, or WebP'
        : 'WebP, JPEG, or PNG';
    return {
      valid: false,
      reason: `Unsupported file type for "${file.name}". Please upload ${hint}.`,
    };
  }

  return { valid: true };
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

export function isSignedUrlExpired(expiresAtIso: string, nowMs: number = Date.now()): boolean {
  const parsed = Date.parse(expiresAtIso);
  if (Number.isNaN(parsed)) return true;
  return nowMs >= parsed;
}

export function reorderPhotos(
  items: readonly ManagedPhotoItem[],
  fromIndex: number,
  toIndex: number,
): ManagedPhotoItem[] {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= items.length ||
    toIndex >= items.length ||
    fromIndex === toIndex
  ) {
    return [...items];
  }
  const next = [...items];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next.map((item, idx) => ({ ...item, position: idx }));
}

export function setCoverPhoto(
  items: readonly ManagedPhotoItem[],
  assetId: string,
): ManagedPhotoItem[] {
  return items.map((item) => ({
    ...item,
    isCover: item.assetId === assetId,
  }));
}

export function removePhotoFromList(
  items: readonly ManagedPhotoItem[],
  assetId: string,
): ManagedPhotoItem[] {
  const filtered = items
    .filter((p) => p.assetId !== assetId)
    .map((p, idx) => ({ ...p, position: idx }));
  if (filtered.length > 0 && !filtered.some((p) => p.isCover)) {
    filtered[0] = { ...filtered[0], isCover: true };
  }
  return filtered;
}

export async function deletePhotoWithAuth(options: {
  token: string | null | undefined;
  assetId: string;
  photos: readonly ManagedPhotoItem[] | (() => readonly ManagedPhotoItem[]);
  deleteOnServer: (token: string, assetId: string) => Promise<void>;
  formatError?: (error: unknown) => string;
}): Promise<
  | { ok: true; nextPhotos: ManagedPhotoItem[] }
  | { ok: false; title: string; message: string }
> {
  const token = options.token?.trim();
  if (!token) {
    return {
      ok: false,
      title: 'Authentication required',
      message: 'Please sign in again before deleting photos.',
    };
  }

  try {
    await options.deleteOnServer(token, options.assetId);
  } catch (err) {
    const status =
      typeof err === 'object' && err !== null && 'status' in err
        ? (err as { status?: unknown }).status
        : undefined;
    const message =
      status === 401
        ? 'Your session has expired. Please sign in again before deleting photos.'
        : options.formatError
          ? options.formatError(err)
          : 'Unable to remove photo.';
    return {
      ok: false,
      title: 'Could not delete photo',
      message,
    };
  }

  const latestPhotos =
    typeof options.photos === 'function' ? options.photos() : options.photos;

  return {
    ok: true,
    nextPhotos: removePhotoFromList(latestPhotos, options.assetId),
  };
}
