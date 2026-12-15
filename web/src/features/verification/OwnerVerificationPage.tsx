import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  AlertTriangle,
  BadgeCheck,
  ClipboardCheck,
  Clock,
  ExternalLink,
  FileCheck2,
  HouseLine,
  LockKey,
  RefreshCw,
  UploadCloud,
  UserCheck,
  XCircle,
} from '../../components/icons';
import { OwnerVerificationSkeleton } from '../../components/PortalShimmers';
import { useRouteLoadingGate } from '../../components/routeLoaderStore';
import { InlineError, useToast } from '../../components/ui';
import { invalidateCache, readCache, writeCache } from '../../lib/resourceCache';
import { useAuth } from '../identity';
import {
  confirmMediaUpload,
  formatBytes,
  uploadDirectlyToStorage,
  validateMediaFile,
} from '../media';
import {
  fetchOwnerVerificationStatus,
  fetchVerificationDocumentSignedUrl,
  presignVerificationDocument,
  resubmitOwnerVerification,
  submitOwnerVerification,
} from './api';
import type {
  OwnerVerificationStatusResponse,
  SubmittedDocumentInput,
  VerificationCaseStatus,
  VerificationDocumentType,
  VerificationDocumentView,
} from './types';
import {
  getDocumentLabel,
  getMissingResubmissionTypes,
  isValidGhanaCardNumber,
  normalizeGhanaCardNumber,
  REQUIRED_VERIFICATION_DOCS,
} from './validation';

type UploadedDocDraft = {
  documentType: VerificationDocumentType;
  documentId: string;
  assetId: string;
  filename: string;
  sizeBytes: number;
};

function formatAccraTimestamp(iso: string | null): string {
  if (!iso) return '—';
  try {
    return new Intl.DateTimeFormat('en-GH', {
      timeZone: 'Africa/Accra',
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function statusBadgeStyle(status: string): string {
  switch (status) {
    case 'APPROVED':
      return 'bg-status-success-bg text-status-success-fg';
    case 'PENDING':
      return 'bg-status-warning-bg text-status-warning-fg';
    case 'PARTIALLY_REJECTED':
      return 'bg-status-warning-bg text-status-warning-fg';
    case 'REJECTED':
      return 'bg-status-error-bg text-status-error-fg';
    default:
      return 'bg-surface-muted text-earth/75';
  }
}

function statusDisplayLabel(status: string): string {
  switch (status) {
    case 'APPROVED':
      return 'Verified';
    case 'PENDING':
      return 'In Review';
    case 'PARTIALLY_REJECTED':
      return 'Fix Needed';
    case 'REJECTED':
      return 'Rejected';
    default:
      return 'Unverified';
  }
}

function getShortDocMeta(type: VerificationDocumentType) {
  switch (type) {
    case 'GHANA_CARD':
      return {
        title: 'Ghana Card',
        hint: 'Photo or PDF scan of your Ghana Card.',
        icon: UserCheck,
      };
    case 'OWNERSHIP_PROOF':
      return {
        title: 'Ownership Proof',
        hint: 'Title, indenture, or manager letter.',
        icon: HouseLine,
      };
    case 'GTA_LICENCE':
      return {
        title: 'GTA Licence',
        hint: 'Valid GTA certificate or licence.',
        icon: ClipboardCheck,
      };
  }
}

/**
 * Owner Verification Wizard & Status Tracker (`S1-12-T5`, `SCR-09`, `SCR-10`).
 * Supports initial 3-document submission, AES-256 encrypted Ghana Card number entry, masked
 * status tracking, reviewer fix notes, expiring signed-URL previews, and single-doc resubmission.
 */
export const OwnerVerificationPage: React.FC = () => {
  const { session } = useAuth();
  const { showToast } = useToast();
  const cardInputId = useId();
  const cardErrorId = useId();
  const formErrorId = useId();

  const [loading, setLoading] = useState(true);
  const [statusData, setStatusData] = useState<OwnerVerificationStatusResponse | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [ghanaCardNumber, setGhanaCardNumber] = useState('');
  const [cardError, setCardError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [drafts, setDrafts] = useState<Partial<Record<VerificationDocumentType, UploadedDocDraft>>>({});
  const [uploadingType, setUploadingType] = useState<VerificationDocumentType | null>(null);
  const [uploadPercent, setUploadPercent] = useState(0);
  const [docErrors, setDocErrors] = useState<Partial<Record<VerificationDocumentType, string>>>({});
  const [previewingAssetId, setPreviewingAssetId] = useState<string | null>(null);

  const fileInputRefs = useRef<Partial<Record<VerificationDocumentType, HTMLInputElement | null>>>({});

  const token = session?.access_token ?? '';
  const cacheKey = `owner:verification:${session?.user.id ?? 'anon'}`;
  const initialCached = readCache<OwnerVerificationStatusResponse>(cacheKey);

  useEffect(() => {
    if (initialCached) {
      setStatusData(initialCached);
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useRouteLoadingGate(loading);

  const loadStatus = useCallback(
    async (force = false) => {
      if (!token) {
        setLoading(false);
        return;
      }
      if (!force) {
        const cached = readCache<OwnerVerificationStatusResponse>(cacheKey);
        if (cached) {
          setStatusData(cached);
          setLoading(false);
          return;
        }
      }
      setLoading(true);
      setLoadError(null);
      try {
        const data = await fetchOwnerVerificationStatus(token);
        setStatusData(data);
        writeCache(cacheKey, data);
      } catch (err) {
        setLoadError(err instanceof Error ? err.message : 'Unable to load verification status.');
      } finally {
        setLoading(false);
      }
    },
    [cacheKey, token],
  );

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const currentCase = statusData?.verificationCase ?? null;
  const caseStatus: VerificationCaseStatus | 'NOT_SUBMITTED' =
    currentCase?.status ?? 'NOT_SUBMITTED';
  const isResubmitMode =
    caseStatus === 'PARTIALLY_REJECTED' || caseStatus === 'REJECTED';
  const isEditable = caseStatus === 'NOT_SUBMITTED' || isResubmitMode;

  const existingDocMap: Partial<Record<VerificationDocumentType, VerificationDocumentView>> = {};
  if (currentCase) {
    for (const doc of currentCase.documents) {
      existingDocMap[doc.documentType] = doc;
    }
  }

  const handleUploadFile = async (docType: VerificationDocumentType, file: File | undefined) => {
    if (!file || !token) return;
    setDocErrors((prev) => ({ ...prev, [docType]: undefined }));
    setFormError(null);

    const check = validateMediaFile(file, 'VERIFICATION_DOCUMENT');
    if (!check.valid) {
      setDocErrors((prev) => ({ ...prev, [docType]: check.reason }));
      return;
    }

    setUploadingType(docType);
    setUploadPercent(20);
    try {
      const presign = await presignVerificationDocument(token, {
        documentType: docType,
        filename: file.name,
        contentType: file.type,
        sizeBytes: file.size,
      });

      setUploadPercent(45);
      await uploadDirectlyToStorage(
        presign.upload.uploadUrl,
        file,
        presign.upload.requiredHeaders,
        (pct) => setUploadPercent(Math.min(90, 45 + Math.round(pct * 0.45))),
      );

      await confirmMediaUpload(token, presign.upload.assetId);
      setUploadPercent(100);

      setDrafts((prev) => ({
        ...prev,
        [docType]: {
          documentType: docType,
          documentId: presign.documentId,
          assetId: presign.upload.assetId,
          filename: file.name,
          sizeBytes: file.size,
        },
      }));

      showToast({
        variant: 'success',
        title: `${getDocumentLabel(docType)} uploaded`,
        message: 'Stored privately. Submit your verification when all required files are ready.',
      });
    } catch (err) {
      setDocErrors((prev) => ({
        ...prev,
        [docType]: err instanceof Error ? err.message : 'Document upload failed. Please retry.',
      }));
    } finally {
      setUploadingType(null);
      setUploadPercent(0);
      const input = fileInputRefs.current[docType];
      if (input) input.value = '';
    }
  };

  const handlePreviewAsset = async (assetId: string) => {
    if (!token) return;
    setPreviewingAssetId(assetId);
    setFormError(null);
    try {
      const signed = await fetchVerificationDocumentSignedUrl(token, assetId);
      window.open(signed.downloadUrl, '_blank', 'noopener,noreferrer');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to open secure preview link.');
    } finally {
      setPreviewingAssetId(null);
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!token) return;
    setCardError(null);
    setFormError(null);

    if (!isResubmitMode) {
      const normalized = normalizeGhanaCardNumber(ghanaCardNumber);
      if (!isValidGhanaCardNumber(normalized)) {
        setCardError('Enter a valid Ghana Card number in format GHA-XXXXXXXXX-X.');
        return;
      }

      const missingTypes = REQUIRED_VERIFICATION_DOCS.filter((type) => !drafts[type]);
      if (missingTypes.length > 0) {
        setFormError(
          `Please upload all 3 required documents before submitting: ${missingTypes
            .map(getDocumentLabel)
            .join(', ')}.`,
        );
        return;
      }

      const documents: SubmittedDocumentInput[] = REQUIRED_VERIFICATION_DOCS.map((type) => {
        const draft = drafts[type]!;
        return {
          documentType: type,
          documentId: draft.documentId,
          assetId: draft.assetId,
        };
      });

      setSubmitting(true);
      try {
        await submitOwnerVerification(token, {
          ghanaCardNumber: normalized,
          documents,
        });
        setGhanaCardNumber('');
        setDrafts({});
        showToast({
          variant: 'success',
          title: 'Verification submitted',
          message: 'Our review team will inspect your documents shortly.',
        });
        invalidateCache('owner:verification:');
        invalidateCache('owner:org:');
        invalidateCache('owner:workspace:');
        invalidateCache('owner:listings:');
        await loadStatus(true);
      } catch (err) {
        setFormError(err instanceof Error ? err.message : 'Unable to submit verification.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // Resubmission mode
    const trimmedCard = ghanaCardNumber.trim();
    if (trimmedCard && !isValidGhanaCardNumber(trimmedCard)) {
      setCardError('Enter a valid Ghana Card number in format GHA-XXXXXXXXX-X, or leave blank to keep the existing card.');
      return;
    }

    const missingRejected = getMissingResubmissionTypes(currentCase?.documents ?? [], drafts);
    if (missingRejected.length > 0) {
      setFormError(
        `Please upload a replacement for each rejected document: ${missingRejected
          .map(getDocumentLabel)
          .join(', ')}.`,
      );
      return;
    }

    const updatedDocs: SubmittedDocumentInput[] = Object.values(drafts)
      .filter((d): d is UploadedDocDraft => Boolean(d))
      .map((d) => ({
        documentType: d.documentType,
        documentId: d.documentId,
        assetId: d.assetId,
      }));

    if (updatedDocs.length === 0) {
      setFormError('Upload at least one updated document before resubmitting.');
      return;
    }

    setSubmitting(true);
    try {
      await resubmitOwnerVerification(token, {
        ghanaCardNumber: trimmedCard ? normalizeGhanaCardNumber(trimmedCard) : undefined,
        documents: updatedDocs,
      });
      setGhanaCardNumber('');
      setDrafts({});
      showToast({
        variant: 'success',
        title: 'Verification resubmitted',
        message: 'Your updated documents are back in the review queue.',
      });
      invalidateCache('owner:verification:');
      invalidateCache('owner:org:');
      invalidateCache('owner:workspace:');
      invalidateCache('owner:listings:');
      await loadStatus(true);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to resubmit verification.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <OwnerVerificationSkeleton />;
  }

  return (
    <section className="rounded-2xl border border-border-subtle bg-surface-card p-3.5 shadow-sm sm:rounded-3xl sm:p-6">
      {/* Compact Header Bar */}
      <header className="flex flex-wrap items-center justify-between gap-2.5 border-b border-border-subtle/75 pb-3.5 sm:pb-4">
        <div className="min-w-0 space-y-0.5">
          <h2 className="font-display text-body-1 font-bold text-earth sm:text-heading-5">
            Verification
          </h2>
          <p className="max-w-lg text-nano text-earth/65 sm:text-caption">
            Verify once to publish stays. Encrypted under Act 843.
          </p>
        </div>

        <span
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-nano font-semibold sm:px-3 sm:text-micro ${statusBadgeStyle(
            caseStatus,
          )}`}
        >
          {caseStatus === 'APPROVED' ? (
            <BadgeCheck className="h-3.5 w-3.5" weight="duotone" aria-hidden="true" />
          ) : caseStatus === 'PENDING' ? (
            <Clock className="h-3.5 w-3.5" weight="duotone" aria-hidden="true" />
          ) : caseStatus === 'REJECTED' ? (
            <XCircle className="h-3.5 w-3.5" weight="duotone" aria-hidden="true" />
          ) : caseStatus === 'PARTIALLY_REJECTED' ? (
            <AlertTriangle className="h-3.5 w-3.5" weight="duotone" aria-hidden="true" />
          ) : (
            <LockKey className="h-3.5 w-3.5" weight="duotone" aria-hidden="true" />
          )}
          <span>{statusDisplayLabel(caseStatus)}</span>
        </span>
      </header>

      {loadError ? (
        <div className="mt-4">
          <InlineError id="verification-load-error" message={loadError} />
        </div>
      ) : null}

      {currentCase ? (
        <div className="mt-4 rounded-xl bg-ivory/80 p-3.5 sm:p-4">
          <dl className="grid grid-cols-3 gap-2 text-center sm:gap-4 sm:text-left">
            <div className="min-w-0">
              <dt className="truncate text-nano font-medium text-earth/60">Ghana Card</dt>
              <dd className="mt-0.5 truncate font-mono text-micro font-semibold text-earth sm:text-caption">
                {currentCase.maskedGhanaCardNumber}
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="truncate text-nano font-medium text-earth/60">Submitted</dt>
              <dd className="mt-0.5 truncate text-nano font-medium text-earth sm:text-caption">
                {formatAccraTimestamp(currentCase.submittedAt)}
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="truncate text-nano font-medium text-earth/60">Decision</dt>
              <dd className="mt-0.5 truncate text-nano font-medium text-earth sm:text-caption">
                {formatAccraTimestamp(currentCase.decidedAt)}
              </dd>
            </div>
          </dl>

          {currentCase.decisions.length > 0 ? (
            <div className="mt-3 border-t border-border-subtle/75 pt-3">
              <h4 className="text-micro font-semibold text-earth">Reviewer Notes</h4>
              {currentCase.decisions[0].reason ? (
                <p className="mt-0.5 text-micro text-earth/85">{currentCase.decisions[0].reason}</p>
              ) : null}
              {currentCase.decisions[0].corrections.length > 0 ? (
                <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-micro text-earth/85">
                  {currentCase.decisions[0].corrections.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-5 sm:mt-5 sm:space-y-6">
        {isEditable ? (
          <div className="max-w-sm space-y-1.5">
            <label
              htmlFor={cardInputId}
              className="block font-display text-caption font-bold text-earth"
            >
              Ghana Card Number {!isResubmitMode ? '*' : '(optional)'}
            </label>
            <input
              id={cardInputId}
              type="text"
              value={ghanaCardNumber}
              onChange={(e) => {
                setGhanaCardNumber(e.target.value);
                setCardError(null);
              }}
              placeholder="GHA-123456789-5"
              autoComplete="off"
              aria-invalid={Boolean(cardError)}
              aria-describedby={cardError ? cardErrorId : undefined}
              className="w-full rounded-xl border border-border-subtle bg-canvas px-3 py-1.5 font-mono text-caption text-earth placeholder:text-earth/45 focus:border-status-info-border focus:outline-none focus:ring-2 focus:ring-status-info-border/25 sm:py-2 sm:text-body-2"
            />
            <p className="text-nano text-earth/60">
              {isResubmitMode
                ? 'Leave blank to keep existing card.'
                : 'Format: GHA-XXXXXXXXX-X · AES-256 encrypted.'}
            </p>
            {cardError ? <InlineError id={cardErrorId} message={cardError} /> : null}
          </div>
        ) : null}

        <div className={isEditable ? 'space-y-3 border-t border-border-subtle/75 pt-4 sm:pt-5' : 'space-y-3'}>
          <div className="flex flex-wrap items-baseline justify-between gap-1">
            <h3 className="font-display text-caption font-bold text-earth sm:text-body-2">
              {isEditable ? 'Documents' : 'Submitted Documents'}
            </h3>
            <p className="text-nano text-earth/60">JPG, PNG, WebP or PDF · max 5 MB</p>
          </div>

          <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
            {REQUIRED_VERIFICATION_DOCS.map((docType) => {
              const existing = existingDocMap[docType];
              const draft = drafts[docType];
              const isUploading = uploadingType === docType;
              const docErr = docErrors[docType];
              const docLockedApproved = existing?.status === 'APPROVED';
              const activeAssetId = draft?.assetId ?? existing?.mediaAssetId ?? null;
              const meta = getShortDocMeta(docType);
              const DocIcon = meta.icon;

              return (
                <div
                  key={docType}
                  className="flex flex-col justify-between rounded-2xl border border-border-subtle bg-ivory/50 p-3.5 sm:p-4"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <DocIcon className="h-4 w-4 shrink-0 text-olive" weight="duotone" aria-hidden="true" />
                        <h4 className="truncate font-display text-caption font-bold text-earth">
                          {meta.title}
                        </h4>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-nano font-bold uppercase ${
                          draft
                            ? 'bg-status-success-bg text-status-success-fg'
                            : existing
                              ? statusBadgeStyle(existing.status)
                              : 'bg-surface-card text-earth/70'
                        }`}
                      >
                        {draft ? 'Ready' : existing ? existing.status : 'Required'}
                      </span>
                    </div>

                    <p className="text-nano leading-snug text-earth/65 sm:text-micro">
                      {meta.hint}
                    </p>

                    {existing?.fixNote ? (
                      <div className="rounded-lg border border-status-warning-border bg-status-warning-bg p-2 text-nano text-earth">
                        <span className="font-semibold">Fix: </span>
                        {existing.fixNote}
                      </div>
                    ) : null}

                    {draft ? (
                      <div className="flex items-center gap-1.5 rounded-lg bg-surface-card px-2.5 py-1.5 text-nano text-earth shadow-sm">
                        <FileCheck2 className="h-3.5 w-3.5 shrink-0 text-olive" aria-hidden="true" />
                        <span className="truncate">
                          {draft.filename} ({formatBytes(draft.sizeBytes)})
                        </span>
                      </div>
                    ) : null}

                    {isUploading ? (
                      <div className="rounded-lg bg-surface-card p-2">
                        <p className="text-nano font-medium text-earth">
                          Uploading… {uploadPercent}%
                        </p>
                        <progress
                          value={uploadPercent}
                          max={100}
                          className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full accent-olive"
                        />
                      </div>
                    ) : null}

                    {docErr ? (
                      <InlineError id={`ver-doc-err-${docType}`} message={docErr} />
                    ) : null}
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-1.5">
                    <input
                      ref={(el) => {
                        fileInputRefs.current[docType] = el;
                      }}
                      type="file"
                      accept="application/pdf,image/jpeg,image/png,image/webp"
                      disabled={!isEditable || docLockedApproved || isUploading}
                      onChange={(e) => void handleUploadFile(docType, e.target.files?.[0])}
                      className="sr-only"
                    />

                    {isEditable && !docLockedApproved ? (
                      <button
                        type="button"
                        disabled={isUploading}
                        onClick={() => fileInputRefs.current[docType]?.click()}
                        className="inline-flex items-center justify-center rounded-full border border-border-subtle bg-surface-card px-3 py-1 text-micro font-semibold text-earth shadow-sm transition-colors hover:bg-surface-hover disabled:opacity-50"
                      >
                        {draft || existing ? (
                          <>
                            <RefreshCw className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                            <span>Replace</span>
                          </>
                        ) : (
                          <>
                            <UploadCloud className="mr-1.5 h-3.5 w-3.5" weight="duotone" aria-hidden="true" />
                            <span>Upload</span>
                          </>
                        )}
                      </button>
                    ) : null}

                    {activeAssetId ? (
                      <button
                        type="button"
                        disabled={previewingAssetId === activeAssetId}
                        onClick={() => void handlePreviewAsset(activeAssetId)}
                        className="inline-flex items-center justify-center rounded-full px-2.5 py-1 text-micro font-semibold text-olive transition-colors hover:bg-surface-card disabled:opacity-50"
                      >
                        <ExternalLink className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          {previewingAssetId === activeAssetId ? 'Signing…' : 'Preview'}
                        </span>
                      </button>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {formError ? <InlineError id={formErrorId} message={formError} /> : null}

        {isEditable ? (
          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border-subtle/75 pt-5">
            <button
              type="submit"
              disabled={submitting || Boolean(uploadingType)}
              className="inline-flex items-center justify-center rounded-full bg-status-info-border px-4 py-1.5 text-caption font-semibold text-earth shadow-sm transition-colors hover:bg-status-info-fg hover:text-on-brand disabled:opacity-50"
            >
              {submitting ? 'Submitting…' : isResubmitMode ? 'Resubmit' : 'Submit'}
            </button>
          </div>
        ) : null}
      </form>
    </section>
  );
};
