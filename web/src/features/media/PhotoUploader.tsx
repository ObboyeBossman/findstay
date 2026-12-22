import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import ownerBeaverCameraUrl from '../../assets/owner-beaver-camera.png';
import {
  ArrowLeft,
  ArrowRight,
  ImagePlus,
  Images,
  Maximize2,
  Star,
  Trash2,
  X,
} from '../../components/icons';
import { InlineError, useToast } from '../../components/ui';
import { sanitizeUploadFilename } from '../../lib/api';
import { getSafeErrorMessage, UserFacingError } from '../../lib/errorMessages';
import { useAuth } from '../identity';
import {
  confirmMediaUpload,
  deleteOwnerMedia,
  isStubMediaUrl,
  promotePhotoToPublicWebp,
  requestPresignedUpload,
  resolveMediaUrl,
  uploadDirectlyToStorage,
} from './api';
import type { ManagedPhotoItem } from './types';
import {
  deletePhotoWithAuth,
  formatBytes,
  MAX_PROPERTY_PHOTOS,
  reorderPhotos,
  setCoverPhoto,
  validateMediaFile,
  validatePropertyPhotoDimensions,
} from './validation';
import { convertImageToWebp } from './webp';

interface PhotoUploaderProps {
  ownerId: string | null;
  onEnsureOwnerId?: () => Promise<string | null>;
  photos: ManagedPhotoItem[];
  onChange: (nextPhotos: ManagedPhotoItem[], resolvedOwnerId?: string) => void | Promise<void>;
  maxPhotos?: number;
  disabled?: boolean;
  galleryMode?: 'inline' | 'modal';
}

const MAX_RAW_PHOTO_BYTES = 25 * 1024 * 1024;
const IMAGE_EXTENSION_PATTERN = /\.(jpe?g|png|webp|avif|gif|bmp|heic|heif)$/i;

function isCandidateImageFile(file: File): boolean {
  if (file.type && file.type.toLowerCase().startsWith('image/')) {
    return true;
  }
  return IMAGE_EXTENSION_PATTERN.test(file.name);
}

type ActiveUpload = {
  id: string;
  filename: string;
  stage: string;
  percent: number;
};

/**
 * Property Photo Uploader (`S1-09-T6`, `SCR-12`):
 * - Early 5 MB and MIME validation before upload
 * - Client-side WebP compression for 3G-friendly payloads
 * - Direct-to-R2 pre-signed PUT with progress bar
 * - Cover photo selector, keyboard-friendly reordering, and soft-delete
 */
export const PhotoUploader: React.FC<PhotoUploaderProps> = ({
  ownerId,
  onEnsureOwnerId,
  photos,
  onChange,
  maxPhotos = MAX_PROPERTY_PHOTOS,
  disabled = false,
  galleryMode = 'inline',
}) => {
  const { session } = useAuth();
  const { showToast } = useToast();
  const inputId = useId();
  const errorId = useId();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uploads, setUploads] = useState<ActiveUpload[]>([]);
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [closingGallery, setClosingGallery] = useState(false);
  const [enlargedAssetId, setEnlargedAssetId] = useState<string | null>(null);
  const [brokenAssetIds, setBrokenAssetIds] = useState<Record<string, boolean>>({});
  const [deletingAssetIds, setDeletingAssetIds] = useState<Record<string, boolean>>({});
  const closeTimerRef = useRef<number | null>(null);
  const photosRef = useRef(photos);
  photosRef.current = photos;

  const openGallery = useCallback(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setClosingGallery(false);
    setEnlargedAssetId(null);
    setGalleryOpen(true);
  }, []);

  const closeGallery = useCallback(() => {
    if (closingGallery) return;
    setClosingGallery(true);
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      setGalleryOpen(false);
      setClosingGallery(false);
      setEnlargedAssetId(null);
    }, 180);
  }, [closingGallery]);

  useEffect(() => {
    if (!galleryOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (enlargedAssetId) {
          setEnlargedAssetId(null);
        } else {
          closeGallery();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [closeGallery, enlargedAssetId, galleryOpen]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  const remainingSlots = Math.max(0, maxPhotos - photos.length);
  const isAtLimit = remainingSlots === 0;

  const rejectPhoto = (message: string) => {
    setError(message);
    showToast({
      variant: 'error',
      title: 'Photo not added',
      message,
    });
  };

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0 || disabled) return;
    setError(null);

    const token = session?.access_token;
    if (!token) {
      rejectPhoto('Please sign in again before uploading photos.');
      return;
    }

    const selected = Array.from(fileList);
    if (selected.length > remainingSlots) {
      rejectPhoto(
        `You can upload at most ${maxPhotos} photos per property (${remainingSlots} slot${remainingSlots === 1 ? '' : 's'} remaining).`,
      );
      return;
    }

    let resolvedOwnerId = ownerId;
    if (!resolvedOwnerId && onEnsureOwnerId) {
      try {
        resolvedOwnerId = await onEnsureOwnerId();
      } catch (err) {
        rejectPhoto(getSafeErrorMessage(err, 'Unable to prepare photo upload.'));
        return;
      }
    }
    if (!resolvedOwnerId) {
      rejectPhoto('Save your property details first before uploading photos.');
      return;
    }

    let currentPhotos = [...photos];

    for (const rawFile of selected) {
      if (!rawFile || !rawFile.name.trim()) {
        rejectPhoto('Please select a valid image file.');
        continue;
      }
      if (rawFile.name.includes('..') || rawFile.name.includes('/') || rawFile.name.includes('\\')) {
        rejectPhoto('File name must not contain path separators.');
        continue;
      }
      if (rawFile.size <= 0) {
        rejectPhoto('This file is empty. Please choose another image.');
        continue;
      }
      if (rawFile.size > MAX_RAW_PHOTO_BYTES) {
        rejectPhoto(
          `"${rawFile.name}" is ${formatBytes(rawFile.size)}, which is too large to process (max 25 MB).`,
        );
        continue;
      }
      if (!isCandidateImageFile(rawFile)) {
        rejectPhoto(`Unsupported file type for "${rawFile.name}". Please choose an image file.`);
        continue;
      }

      const dimensionCheck = await validatePropertyPhotoDimensions(rawFile);
      if (!dimensionCheck.valid) {
        rejectPhoto(dimensionCheck.reason);
        continue;
      }

      const uploadKey = `${rawFile.name}-${Date.now()}-${Math.random()}`;
      setUploads((prev) => [
        ...prev,
        { id: uploadKey, filename: rawFile.name, stage: 'Optimising to WebP…', percent: 15 },
      ]);

      try {
        const webpFile = await convertImageToWebp(rawFile);
        const postCheck = validateMediaFile(webpFile, 'PROPERTY_PHOTO');
        if (!postCheck.valid) {
          throw new UserFacingError(postCheck.reason);
        }

        setUploads((prev) =>
          prev.map((u) =>
            u.id === uploadKey
              ? { ...u, filename: webpFile.name, stage: 'Requesting secure upload slot…', percent: 30 }
              : u,
          ),
        );

        const presign = await requestPresignedUpload(token, {
          ownerType: 'PROPERTY_PHOTO',
          ownerId: resolvedOwnerId,
          filename: sanitizeUploadFilename(webpFile.name),
          contentType: webpFile.type,
          sizeBytes: webpFile.size,
        });

        setUploads((prev) =>
          prev.map((u) =>
            u.id === uploadKey ? { ...u, stage: 'Uploading to storage…', percent: 45 } : u,
          ),
        );

        await uploadDirectlyToStorage(
          presign.uploadUrl,
          webpFile,
          presign.requiredHeaders,
          (pct) => {
            const mapped = Math.min(90, 45 + Math.round(pct * 0.45));
            setUploads((prev) =>
              prev.map((u) => (u.id === uploadKey ? { ...u, percent: mapped } : u)),
            );
          },
        );

        const confirmed = await confirmMediaUpload(token, presign.assetId);
        const promoted =
          confirmed.contentType === 'image/webp'
            ? await promotePhotoToPublicWebp(token, confirmed.assetId)
            : confirmed;

        const remoteDisplayUrl = resolveMediaUrl(promoted.publicUrl ?? presign.publicUrl);
        const isLegacyStub =
          isStubMediaUrl(presign.uploadUrl) || isStubMediaUrl(promoted.publicUrl);
        const resolvedPreviewUrl = isLegacyStub
          ? URL.createObjectURL(webpFile)
          : (remoteDisplayUrl ?? URL.createObjectURL(webpFile));

        const nextItem: ManagedPhotoItem = {
          assetId: promoted.assetId,
          documentId: promoted.documentId,
          publicUrl: resolvedPreviewUrl,
          storageKey: promoted.storageKey,
          sizeBytes: promoted.sizeBytes || webpFile.size,
          isCover: currentPhotos.length === 0,
          position: currentPhotos.length,
        };

        currentPhotos = [...currentPhotos, nextItem];
        await onChange(currentPhotos, resolvedOwnerId);

        showToast({
          variant: 'success',
          title: 'Photo uploaded',
          message: `${webpFile.name} (${formatBytes(webpFile.size)}) is ready.`,
        });
      } catch (err) {
        rejectPhoto(getSafeErrorMessage(err, 'Photo upload failed. Please retry.'));
      } finally {
        setUploads((prev) => prev.filter((u) => u.id !== uploadKey));
      }
    }

    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleSetCover = (assetId: string) => {
    onChange(setCoverPhoto(photos, assetId));
  };

  const handleMove = (fromIndex: number, toIndex: number) => {
    onChange(reorderPhotos(photos, fromIndex, toIndex));
  };

  const handleRemove = async (assetId: string) => {
    if (disabled || deletingAssetIds[assetId]) return;
    setError(null);
    setDeletingAssetIds((prev) => ({ ...prev, [assetId]: true }));

    try {
      const result = await deletePhotoWithAuth({
        token: session?.access_token,
        assetId,
        photos: () => photosRef.current,
        deleteOnServer: deleteOwnerMedia,
        formatError: (err) => getSafeErrorMessage(err, 'Unable to remove photo.'),
      });

      if (!result.ok) {
        setError(result.message);
        showToast({
          variant: 'error',
          title: result.title,
          message: result.message,
        });
        return;
      }

      const previousPhotos = photosRef.current;
      const filtered = result.nextPhotos;
      photosRef.current = filtered;

      await onChange(filtered);

      if (enlargedAssetId === assetId) {
        const removedIdx = previousPhotos.findIndex((p) => p.assetId === assetId);
        const nextFallback = filtered[Math.min(Math.max(removedIdx, 0), filtered.length - 1)] ?? null;
        setEnlargedAssetId(nextFallback?.assetId ?? null);
      }
      if (filtered.length === 0 && galleryOpen) {
        closeGallery();
      }
    } catch (err) {
      const message = getSafeErrorMessage(err, 'Unable to update photos after deletion.');
      setError(message);
      showToast({
        variant: 'error',
        title: 'Could not update photos',
        message,
      });
    } finally {
      setDeletingAssetIds((prev) => {
        if (!prev[assetId]) return prev;
        const next = { ...prev };
        delete next[assetId];
        return next;
      });
    }
  };

  const enlargedIndex = enlargedAssetId
    ? photos.findIndex((p) => p.assetId === enlargedAssetId)
    : -1;
  const enlargedPhoto = enlargedIndex >= 0 ? photos[enlargedIndex] : null;

  const markBrokenImage = (assetId: string) => {
    setBrokenAssetIds((prev) => (prev[assetId] ? prev : { ...prev, [assetId]: true }));
  };

  const renderPhotoImage = (photo: ManagedPhotoItem, index: number, contain = false) => {
    const resolvedUrl = resolveMediaUrl(photo.publicUrl);
    const isUnavailable = !resolvedUrl || brokenAssetIds[photo.assetId];
    if (isUnavailable) {
      return (
        <div className="flex h-full w-full flex-col items-center justify-center gap-1 bg-surface-muted px-3 text-center">
          <img
            src={ownerBeaverCameraUrl}
            alt={`Property photo ${index + 1}`}
            className="h-10 w-10 object-contain opacity-80"
          />
          <span className="text-micro font-medium text-earth/65">
            Re-upload photo {index + 1}
          </span>
        </div>
      );
    }
    return (
      <img
        src={resolvedUrl}
        alt={`Property photo ${index + 1}`}
        onError={() => markBrokenImage(photo.assetId)}
        className={`h-full w-full ${contain ? 'object-contain' : 'object-cover'}`}
        loading="lazy"
      />
    );
  };

  return (
    <div className="space-y-4">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled && !isAtLimit) setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          void handleFiles(e.dataTransfer.files);
        }}
        className={`relative flex flex-col items-center justify-center rounded-3xl border border-dashed p-6 pt-12 text-center transition-colors sm:p-8 sm:pt-12 ${
          isDragging
            ? 'border-status-info-fg bg-status-info-bg/50'
            : 'border-border-subtle bg-surface-card hover:border-border-subtle'
        } ${disabled || isAtLimit ? 'opacity-60' : ''}`}
      >
        {galleryMode === 'modal' ? (
          <button
            type="button"
            disabled={photos.length === 0}
            onClick={openGallery}
            aria-label={`View uploaded gallery (${photos.length} ${photos.length === 1 ? 'photo' : 'photos'})`}
            className="absolute right-4 top-4 inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-border-subtle bg-surface-card text-earth shadow-sm transition-all hover:border-border-subtle hover:bg-surface-hover disabled:cursor-default disabled:opacity-55"
          >
            <Images className="h-5 w-5" aria-hidden="true" />
            <span
              className={`absolute -right-1.5 -top-1.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-nano font-bold shadow-sm ${
                photos.length > 0
                  ? 'bg-status-info-fg text-on-brand'
                  : 'border border-border-subtle bg-surface-muted text-earth/65'
              }`}
            >
              {photos.length}
            </span>
          </button>
        ) : null}

        <img
          src={ownerBeaverCameraUrl}
          alt="3D beaver holding a camera"
          className="fs-beaver-float mb-4 h-36 w-36 object-contain sm:h-40 sm:w-40"
        />

        <input
          ref={fileInputRef}
          id={inputId}
          type="file"
          accept="image/*"
          multiple
          disabled={disabled || isAtLimit}
          onChange={(e) => void handleFiles(e.target.files)}
          className="sr-only"
          aria-describedby={error ? errorId : undefined}
        />

        <button
          type="button"
          disabled={disabled || isAtLimit}
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex min-h-touch items-center justify-center gap-2 rounded-2xl bg-earth px-6 py-2.5 text-body-2 font-semibold text-on-brand shadow-sm transition-colors hover:bg-terracotta-dark disabled:opacity-50"
        >
          <ImagePlus className="h-4 w-4" aria-hidden="true" />
          <span>
            {isAtLimit
              ? `Maximum reached (${maxPhotos}/${maxPhotos})`
              : photos.length === 0
                ? 'Add photos'
                : 'Add more photos'}
          </span>
        </button>
      </div>

      {error ? <InlineError id={errorId} message={error} /> : null}

      {uploads.length > 0 ? (
        <ul className="space-y-2" aria-label="Active photo uploads">
          {uploads.map((item) => (
            <li
              key={item.id}
              className="rounded-xl border border-border-subtle bg-surface-card p-3"
            >
              <div className="flex items-center justify-between gap-2 text-caption">
                <span className="truncate font-semibold text-earth">{item.filename}</span>
                <span className="shrink-0 text-earth/75">
                  {item.stage} ({item.percent}%)
                </span>
              </div>
              <progress
                value={item.percent}
                max={100}
                className="mt-2 h-2 w-full overflow-hidden rounded-full accent-olive"
              />
            </li>
          ))}
        </ul>
      ) : null}

      {galleryMode === 'inline' && photos.length > 0 ? (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {photos.map((photo, index) => (
            <div
              key={photo.assetId}
              className="flex flex-col overflow-hidden rounded-2xl border border-border-subtle bg-surface-card shadow-sm"
            >
              <div className="relative aspect-video bg-surface-muted">
                {renderPhotoImage(photo, index)}
                {photo.isCover ? (
                  <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-olive px-2.5 py-0.5 text-nano font-bold uppercase tracking-wider text-on-brand">
                    <Star className="h-3 w-3" aria-hidden="true" />
                    Cover
                  </span>
                ) : null}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-1 p-2">
                <span className="text-caption text-earth/75">
                  {photo.sizeBytes > 0 ? formatBytes(photo.sizeBytes) : `Photo ${index + 1}`}
                </span>
                <div className="flex items-center gap-1">
                  {!photo.isCover ? (
                    <button
                      type="button"
                      onClick={() => handleSetCover(photo.assetId)}
                      aria-label={`Set photo ${index + 1} as cover`}
                      className="rounded-lg border border-border-subtle px-2 py-1 text-caption font-medium text-earth hover:bg-surface-hover"
                    >
                      Cover
                    </button>
                  ) : null}
                  <button
                    type="button"
                    disabled={index === 0}
                    onClick={() => handleMove(index, index - 1)}
                    aria-label={`Move photo ${index + 1} earlier`}
                    className="rounded-lg border border-border-subtle p-1 text-earth hover:bg-surface-hover disabled:opacity-40"
                  >
                    <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    disabled={index === photos.length - 1}
                    onClick={() => handleMove(index, index + 1)}
                    aria-label={`Move photo ${index + 1} later`}
                    className="rounded-lg border border-border-subtle p-1 text-earth hover:bg-surface-hover disabled:opacity-40"
                  >
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    disabled={disabled || Boolean(deletingAssetIds[photo.assetId])}
                    onClick={() => void handleRemove(photo.assetId)}
                    aria-label={`Remove photo ${index + 1}`}
                    className="rounded-lg border border-border-subtle p-1 text-status-error-fg hover:bg-surface-hover disabled:opacity-40"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : null}

      {/* Gallery Overlay Modal (Grid & Enlarged Lightbox) */}
      {galleryOpen && typeof document !== 'undefined'
        ? createPortal(
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="photo-gallery-dialog-title"
              onClick={closeGallery}
              className={`fs-modal-backdrop fixed inset-0 z-top flex items-center justify-center bg-earth/45 p-3 backdrop-blur sm:p-6 ${
                closingGallery ? 'is-closing' : ''
              }`}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className={`fs-modal-panel relative flex max-h-full w-full max-w-lg flex-col overflow-hidden rounded-3xl border border-border-subtle bg-ivory p-4 text-earth shadow-2xl sm:max-w-3xl sm:p-6 ${
                  closingGallery ? 'is-closing' : ''
                }`}
              >
            <button
              type="button"
              onClick={closeGallery}
              aria-label="Close photo gallery"
              className="absolute right-3.5 top-3.5 inline-flex h-8 w-8 items-center justify-center rounded-full border border-border-subtle bg-surface-card text-earth/75 transition-colors hover:border-border-subtle hover:bg-surface-hover hover:text-earth"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>

            {enlargedPhoto ? (
              <div className="flex min-h-0 flex-1 flex-col space-y-4">
                <div className="flex items-center gap-3 pr-10">
                  <button
                    type="button"
                    onClick={() => setEnlargedAssetId(null)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-border-subtle bg-surface-card px-3.5 py-1.5 text-body-2 font-medium text-earth shadow-sm hover:bg-surface-hover"
                  >
                    <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                    <span>All photos</span>
                  </button>
                  <h2
                    id="photo-gallery-dialog-title"
                    className="font-sans text-ui-title font-semibold text-earth"
                  >
                    Photo {enlargedIndex + 1} of {photos.length}
                  </h2>
                  {enlargedPhoto.isCover ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-olive px-2.5 py-0.5 text-caption font-semibold text-on-brand">
                      <Star className="h-3.5 w-3.5" aria-hidden="true" />
                      Cover
                    </span>
                  ) : null}
                </div>

                <div className="relative flex h-80 w-full items-center justify-center overflow-hidden rounded-2xl border border-border-subtle bg-surface-card sm:h-96">
                  {renderPhotoImage(enlargedPhoto, enlargedIndex, true)}

                  {photos.length > 1 ? (
                    <>
                      <button
                        type="button"
                        disabled={enlargedIndex === 0}
                        onClick={() => setEnlargedAssetId(photos[enlargedIndex - 1].assetId)}
                        aria-label="Previous photo"
                        className="absolute left-3 top-1/2 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-border-subtle bg-surface-card/90 text-earth shadow-md transition-colors hover:bg-surface-card disabled:opacity-40"
                      >
                        <ArrowLeft className="h-5 w-5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        disabled={enlargedIndex === photos.length - 1}
                        onClick={() => setEnlargedAssetId(photos[enlargedIndex + 1].assetId)}
                        aria-label="Next photo"
                        className="absolute right-3 top-1/2 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-border-subtle bg-surface-card/90 text-earth shadow-md transition-colors hover:bg-surface-card disabled:opacity-40"
                      >
                        <ArrowRight className="h-5 w-5" aria-hidden="true" />
                      </button>
                    </>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle pt-4">
                  <div className="flex flex-wrap items-center gap-2">
                    {!enlargedPhoto.isCover ? (
                      <button
                        type="button"
                        onClick={() => handleSetCover(enlargedPhoto.assetId)}
                        className="inline-flex min-h-touch items-center gap-1.5 rounded-full border border-border-subtle bg-surface-card px-4 py-2 text-body-2 font-medium text-earth shadow-sm hover:border-border-subtle hover:bg-surface-hover"
                      >
                        <Star className="h-4 w-4" aria-hidden="true" />
                        <span>Set as cover</span>
                      </button>
                    ) : null}
                    <button
                      type="button"
                      disabled={enlargedIndex === 0}
                      onClick={() => handleMove(enlargedIndex, enlargedIndex - 1)}
                      className="inline-flex min-h-touch items-center gap-1.5 rounded-full border border-border-subtle bg-surface-card px-4 py-2 text-body-2 font-medium text-earth shadow-sm hover:bg-surface-hover disabled:opacity-40"
                    >
                      <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                      <span>Move earlier</span>
                    </button>
                    <button
                      type="button"
                      disabled={enlargedIndex === photos.length - 1}
                      onClick={() => handleMove(enlargedIndex, enlargedIndex + 1)}
                      className="inline-flex min-h-touch items-center gap-1.5 rounded-full border border-border-subtle bg-surface-card px-4 py-2 text-body-2 font-medium text-earth shadow-sm hover:bg-surface-hover disabled:opacity-40"
                    >
                      <span>Move later</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={disabled || Boolean(deletingAssetIds[enlargedPhoto.assetId])}
                    onClick={() => void handleRemove(enlargedPhoto.assetId)}
                    className="inline-flex min-h-touch items-center gap-1.5 rounded-full border border-status-error-border bg-status-error-bg px-4 py-2 text-body-2 font-medium text-status-error-fg transition-colors hover:bg-surface-hover disabled:opacity-50"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                    <span>{deletingAssetIds[enlargedPhoto.assetId] ? 'Deleting…' : 'Delete photo'}</span>
                  </button>
                </div>
                {error ? <InlineError id={`${errorId}-enlarged`} message={error} /> : null}
              </div>
            ) : (
              <>
                <div className="px-6 pt-1 text-center">
                  <h2
                    id="photo-gallery-dialog-title"
                    className="font-sans text-subtitle font-semibold tracking-normal text-earth sm:text-heading-5"
                  >
                    Uploaded photos ({photos.length})
                  </h2>
                </div>

                {error ? (
                  <div className="mt-3">
                    <InlineError id={`${errorId}-modal`} message={error} />
                  </div>
                ) : null}

                {uploads.length > 0 ? (
                  <ul className="mt-3 space-y-2" aria-label="Active photo uploads">
                    {uploads.map((item) => (
                      <li
                        key={item.id}
                        className="rounded-xl border border-border-subtle bg-surface-card p-3"
                      >
                        <div className="flex items-center justify-between gap-2 text-caption">
                          <span className="truncate font-semibold text-earth">{item.filename}</span>
                          <span className="shrink-0 text-earth/75">
                            {item.stage} ({item.percent}%)
                          </span>
                        </div>
                        <progress
                          value={item.percent}
                          max={100}
                          className="mt-2 h-2 w-full overflow-hidden rounded-full accent-olive"
                        />
                      </li>
                    ))}
                  </ul>
                ) : null}

                <div className="mt-4 grid grid-cols-1 gap-4 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3">
                  {photos.map((photo, index) => (
                    <div
                      key={photo.assetId}
                      className="flex flex-col overflow-hidden rounded-2xl border border-border-subtle bg-surface-card shadow-sm"
                    >
                      <button
                        type="button"
                        onClick={() => setEnlargedAssetId(photo.assetId)}
                        aria-label={`Enlarge photo ${index + 1}`}
                        className="group relative aspect-video w-full overflow-hidden bg-surface-muted text-left"
                      >
                        {renderPhotoImage(photo, index)}

                        {photo.isCover ? (
                          <span className="absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-olive px-2.5 py-0.5 text-caption font-semibold text-on-brand shadow-sm">
                            <Star className="h-3.5 w-3.5" aria-hidden="true" />
                            Cover
                          </span>
                        ) : null}

                        <span className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 rounded-full bg-earth/80 px-2.5 py-1 text-caption font-medium text-on-brand opacity-0 transition-opacity group-hover:opacity-100">
                          <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Enlarge</span>
                        </span>
                      </button>

                      <div className="flex items-center justify-between gap-2 p-3">
                        <div className="flex items-center gap-1.5">
                          {!photo.isCover ? (
                            <button
                              type="button"
                              onClick={() => handleSetCover(photo.assetId)}
                              aria-label={`Set photo ${index + 1} as cover`}
                              className="rounded-full border border-border-subtle bg-surface-card px-3 py-1 text-caption font-medium text-earth transition-colors hover:border-border-subtle hover:bg-surface-hover"
                            >
                              Cover
                            </button>
                          ) : (
                            <span className="text-caption font-medium text-olive">Main cover</span>
                          )}
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={index === 0}
                            onClick={() => handleMove(index, index - 1)}
                            aria-label={`Move photo ${index + 1} earlier`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-border-subtle text-earth transition-colors hover:bg-surface-hover disabled:opacity-40"
                          >
                            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            disabled={index === photos.length - 1}
                            onClick={() => handleMove(index, index + 1)}
                            aria-label={`Move photo ${index + 1} later`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-border-subtle text-earth transition-colors hover:bg-surface-hover disabled:opacity-40"
                          >
                            <ArrowRight className="h-4 w-4" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            disabled={disabled || Boolean(deletingAssetIds[photo.assetId])}
                            onClick={() => void handleRemove(photo.assetId)}
                            aria-label={`Delete photo ${index + 1}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-border-subtle text-status-error-fg transition-colors hover:border-status-error-border hover:bg-status-error-bg disabled:opacity-40"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle pt-4">
                  <button
                    type="button"
                    disabled={disabled || isAtLimit}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex min-h-touch items-center gap-2 rounded-full border border-border-subtle bg-surface-card px-4 py-2 text-body-2 font-medium text-earth shadow-sm hover:border-border-subtle hover:bg-surface-hover disabled:opacity-50"
                  >
                    <ImagePlus className="h-4 w-4" aria-hidden="true" />
                    <span>Add more photos ({photos.length}/{maxPhotos})</span>
                  </button>
                  <button
                    type="button"
                    onClick={closeGallery}
                    className="inline-flex min-h-touch items-center justify-center rounded-full bg-status-info-fg px-6 py-2 text-body-2 font-semibold text-on-brand shadow-sm transition-opacity hover:opacity-90"
                  >
                    Done
                  </button>
                </div>
              </>
            )}
              </div>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
};
