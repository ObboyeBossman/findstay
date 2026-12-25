import { getSafeErrorMessage } from '../../lib/errorMessages';
import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  BadgeCheck,
  Check,
  Clock,
  Eye,
  LockKey,
  RefreshCw,
  UploadCloud,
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
  PrivateDocumentPreviewModal,
  type SignedDownloadResponse,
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
  NiaCheckOutcome,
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
  maskGhanaCardNumber,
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
      return 'bg-status-info-bg text-status-info-fg';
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
      return 'Action Needed';
    case 'REJECTED':
      return 'Rejected';
    default:
      return 'Not Submitted';
  }
}

function niaCheckLabel(outcome: NiaCheckOutcome): string {
  switch (outcome) {
    case 'VERIFIED':
      return 'NIA Verified';
    case 'MISMATCH':
      return 'Details Mismatch — Admin Review';
    case 'INCONCLUSIVE':
      return 'Inconclusive — Admin Review';
    case 'PROVIDER_DISABLED':
      return 'Manual Admin Review';
    case 'PROVIDER_UNAVAILABLE':
      return 'Queued for Manual Review';
  }
}

/**
 * Owner Verification (`SCR-09`, `SCR-10`).
 * Matches the clean single-field-per-row layout of Business Details.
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
  const [previewDoc, setPreviewDoc] = useState<{
    title: string;
    signed: SignedDownloadResponse;
  } | null>(null);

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
        setLoadError(getSafeErrorMessage(err, 'Unable to load verification status.'));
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

  const normalizedDraftCard = normalizeGhanaCardNumber(ghanaCardNumber);
  const isDraftCardValid = isValidGhanaCardNumber(normalizedDraftCard);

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
        message: 'Ready for submission.',
      });
    } catch (err) {
      setDocErrors((prev) => ({
        ...prev,
        [docType]: getSafeErrorMessage(err, 'Upload failed. Please retry.'),
      }));
    } finally {
      setUploadingType(null);
      setUploadPercent(0);
      const input = fileInputRefs.current[docType];
      if (input) input.value = '';
    }
  };

  const handlePreviewAsset = async (assetId: string, title: string) => {
    if (!token) return;
    setPreviewingAssetId(assetId);
    setFormError(null);
    try {
      const signed = await fetchVerificationDocumentSignedUrl(token, assetId);
      setPreviewDoc({ title, signed });
    } catch (err) {
      setFormError(getSafeErrorMessage(err, 'Unable to open preview.'));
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
        setCardError('Enter a valid Ghana Card number (GHA-XXXXXXXXX-X).');
        return;
      }

      const missingTypes = REQUIRED_VERIFICATION_DOCS.filter((type) => !drafts[type]);
      if (missingTypes.length > 0) {
        setFormError(
          `Upload ${missingTypes.map(getDocumentLabel).join(' and ')} before submitting.`,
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
          message: 'Your Ghana Card has been submitted for review.',
        });
        invalidateCache('owner:verification:');
        invalidateCache('owner:org:');
        invalidateCache('owner:workspace:');
        invalidateCache('owner:listings:');
        await loadStatus(true);
      } catch (err) {
        setFormError(getSafeErrorMessage(err, 'Unable to submit verification.'));
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // Resubmission mode
    const trimmedCard = ghanaCardNumber.trim();
    if (trimmedCard && !isValidGhanaCardNumber(trimmedCard)) {
      setCardError('Enter a valid Ghana Card number (GHA-XXXXXXXXX-X), or leave blank.');
      return;
    }

    const missingRejected = getMissingResubmissionTypes(currentCase?.documents ?? [], drafts);
    if (missingRejected.length > 0) {
      setFormError(
        `Replace ${missingRejected.map(getDocumentLabel).join(' and ')} before resubmitting.`,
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
      setFormError('Upload an updated Ghana Card image before resubmitting.');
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
        message: 'Your updated Ghana Card is back in review.',
      });
      invalidateCache('owner:verification:');
      invalidateCache('owner:org:');
      invalidateCache('owner:workspace:');
      invalidateCache('owner:listings:');
      await loadStatus(true);
    } catch (err) {
      setFormError(getSafeErrorMessage(err, 'Unable to resubmit verification.'));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <OwnerVerificationSkeleton />;
  }

  return (
    <section
      aria-labelledby="owner-verification-heading"
      className="rounded-2xl border border-border-subtle bg-surface-card p-4 shadow-sm sm:p-5"
    >
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle/75 pb-3">
        <div className="flex items-center gap-2">
          <BadgeCheck className="h-4 w-4 text-olive" weight="duotone" aria-hidden="true" />
          <h2
            id="owner-verification-heading"
            className="font-display text-body-1 font-bold text-earth"
          >
            Owner Verification
          </h2>
        </div>

        <span
          className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-micro font-semibold ${statusBadgeStyle(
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
        <div className="pt-3">
          <InlineError id="verification-load-error" message={loadError} />
        </div>
      ) : null}

      <form onSubmit={(e) => void handleSubmit(e)} className="mt-1">
        <div className="divide-y divide-border-subtle/75">
          {/* Row 1: Ghana Card Number */}
          <div className="grid grid-cols-1 gap-1.5 py-3 sm:grid-cols-12 sm:items-center sm:gap-4">
            <div className="sm:col-span-4">
              <label
                htmlFor={cardInputId}
                className="block text-caption font-semibold text-earth"
              >
                Ghana Card Number{' '}
                {isEditable && !isResubmitMode ? (
                  <span className="text-status-error-fg">*</span>
                ) : null}
              </label>
            </div>
            <div className="space-y-1.5 sm:col-span-8">
              {isEditable ? (
                <>
                  <input
                    id={cardInputId}
                    type="text"
                    value={ghanaCardNumber}
                    onChange={(e) => {
                      setGhanaCardNumber(e.target.value);
                      setCardError(null);
                    }}
                    placeholder={
                      currentCase ? currentCase.maskedGhanaCardNumber : 'GHA-123456789-5'
                    }
                    autoComplete="off"
                    aria-invalid={Boolean(cardError)}
                    aria-describedby={cardError ? cardErrorId : undefined}
                    className="w-full rounded-xl border border-border-subtle bg-canvas px-3 py-2 font-mono text-caption text-earth placeholder:text-earth/45 focus:border-status-info-border focus:outline-none focus:ring-2 focus:ring-status-info-border/25"
                  />
                  {isDraftCardValid ? (
                    <div className="inline-flex items-center gap-1.5 rounded-full bg-status-success-bg px-2.5 py-0.5 text-micro font-medium text-status-success-fg">
                      <LockKey className="h-3.5 w-3.5" weight="duotone" aria-hidden="true" />
                      <span className="font-mono font-semibold">
                        {maskGhanaCardNumber(normalizedDraftCard)}
                      </span>
                    </div>
                  ) : null}
                  {cardError ? <InlineError id={cardErrorId} message={cardError} /> : null}
                </>
              ) : currentCase ? (
                <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border-subtle bg-canvas px-3 py-2">
                  <LockKey className="h-4 w-4 shrink-0 text-olive" weight="duotone" aria-hidden="true" />
                  <span className="font-mono text-caption font-semibold tracking-wider text-earth">
                    {currentCase.maskedGhanaCardNumber}
                  </span>
                  <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-status-success-bg px-2 py-0.5 text-nano font-semibold text-status-success-fg">
                    <Check className="h-3 w-3" aria-hidden="true" />
                    <span>Encrypted</span>
                  </span>
                </div>
              ) : null}
            </div>
          </div>

          {isEditable ? (
            <p className="py-2 text-micro text-earth/70">
              Upload clear, well-lit photos showing the whole front and back of your Ghana Card.
            </p>
          ) : null}

          {/* Rows 2 & 3: Ghana Card Front & Back */}
          {REQUIRED_VERIFICATION_DOCS.map((docType) => {
            const existing = existingDocMap[docType];
            const draft = drafts[docType];
            const isUploading = uploadingType === docType;
            const docErr = docErrors[docType];
            const docLockedApproved = existing?.status === 'APPROVED';
            const activeAssetId = draft?.assetId ?? existing?.mediaAssetId ?? null;
            const isUploaded = Boolean(draft) || (Boolean(existing) && existing?.status !== 'REJECTED');

            return (
              <div
                key={docType}
                className="grid grid-cols-1 gap-1.5 py-3 sm:grid-cols-12 sm:items-center sm:gap-4"
              >
                <div className="sm:col-span-4">
                  <span className="block text-caption font-semibold text-earth">
                    {getDocumentLabel(docType)}{' '}
                    {isEditable && !docLockedApproved ? (
                      <span className="text-status-error-fg">*</span>
                    ) : null}
                  </span>
                </div>

                <div className="space-y-1.5 sm:col-span-8">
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

                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border-subtle bg-canvas px-3 py-2">
                    <div className="flex min-w-0 items-center gap-2">
                      {isUploaded ? (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-status-success-bg px-2 py-0.5 text-micro font-semibold text-status-success-fg">
                          <Check className="h-3 w-3" aria-hidden="true" />
                          <span>Uploaded</span>
                        </span>
                      ) : existing?.status === 'REJECTED' ? (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-status-error-bg px-2 py-0.5 text-micro font-semibold text-status-error-fg">
                          <span>Rejected</span>
                        </span>
                      ) : (
                        <span className="text-caption text-earth/50">No file uploaded</span>
                      )}

                      {draft ? (
                        <span className="truncate text-micro text-earth/80">
                          {draft.filename} ({formatBytes(draft.sizeBytes)})
                        </span>
                      ) : null}
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      {activeAssetId ? (
                        <button
                          type="button"
                          disabled={previewingAssetId === activeAssetId}
                          onClick={() =>
                            void handlePreviewAsset(activeAssetId, getDocumentLabel(docType))
                          }
                          className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-micro font-semibold text-earth/80 transition-colors hover:bg-surface-hover hover:text-earth disabled:opacity-50"
                        >
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{previewingAssetId === activeAssetId ? 'Loading…' : 'View'}</span>
                        </button>
                      ) : null}

                      {isEditable && !docLockedApproved ? (
                        <button
                          type="button"
                          disabled={isUploading}
                          onClick={() => fileInputRefs.current[docType]?.click()}
                          className="inline-flex items-center gap-1 rounded-full border border-border-subtle bg-surface-card px-3 py-1 text-micro font-semibold text-earth shadow-sm transition-colors hover:bg-surface-hover disabled:opacity-50"
                        >
                          {draft || existing ? (
                            <>
                              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Replace</span>
                            </>
                          ) : (
                            <>
                              <UploadCloud className="h-3.5 w-3.5" weight="duotone" aria-hidden="true" />
                              <span>Upload</span>
                            </>
                          )}
                        </button>
                      ) : null}
                    </div>
                  </div>

                  {isUploading ? (
                    <div className="space-y-1">
                      <progress
                        value={uploadPercent}
                        max={100}
                        className="h-1.5 w-full overflow-hidden rounded-full accent-olive"
                      />
                    </div>
                  ) : null}

                  {existing?.fixNote ? (
                    <p className="text-micro font-medium text-status-warning-fg">
                      {existing.fixNote}
                    </p>
                  ) : null}

                  {docErr ? <InlineError id={`ver-doc-err-${docType}`} message={docErr} /> : null}
                </div>
              </div>
            );
          })}

          {/* NIA Identity Check (when recorded on case) */}
          {currentCase?.niaCheckOutcome ? (
            <div className="grid grid-cols-1 gap-1.5 py-3 sm:grid-cols-12 sm:items-center sm:gap-4">
              <div className="sm:col-span-4">
                <span className="block text-caption font-semibold text-earth">
                  NIA Identity Check
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-caption text-earth/80 sm:col-span-8">
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-micro font-semibold ${
                    currentCase.niaCheckOutcome === 'VERIFIED'
                      ? 'bg-status-success-bg text-status-success-fg'
                      : currentCase.niaCheckOutcome === 'MISMATCH'
                        ? 'bg-status-error-bg text-status-error-fg'
                        : currentCase.niaCheckOutcome === 'PROVIDER_DISABLED'
                          ? 'bg-status-info-bg text-status-info-fg'
                          : 'bg-status-warning-bg text-status-warning-fg'
                  }`}
                >
                  {niaCheckLabel(currentCase.niaCheckOutcome)}
                </span>
                {currentCase.niaCheckedAt ? (
                  <span className="text-micro text-earth/55">
                    Checked {formatAccraTimestamp(currentCase.niaCheckedAt)}
                  </span>
                ) : null}
              </div>
            </div>
          ) : null}

          {/* Submitted / Decision Metadata (only when a case exists) */}
          {currentCase ? (
            <div className="grid grid-cols-1 gap-1.5 py-3 sm:grid-cols-12 sm:items-center sm:gap-4">
              <div className="sm:col-span-4">
                <span className="block text-caption font-semibold text-earth">Submitted</span>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-caption text-earth/80 sm:col-span-8">
                <span>{formatAccraTimestamp(currentCase.submittedAt)}</span>
                {currentCase.decidedAt ? (
                  <span className="text-earth/55">
                    · Reviewed {formatAccraTimestamp(currentCase.decidedAt)}
                  </span>
                ) : null}
              </div>
            </div>
          ) : null}

          {currentCase && currentCase.decisions.length > 0 ? (
            <div className="grid grid-cols-1 gap-1.5 py-3 sm:grid-cols-12 sm:items-start sm:gap-4">
              <div className="sm:col-span-4">
                <span className="block text-caption font-semibold text-earth">Reviewer Notes</span>
              </div>
              <div className="space-y-1 text-caption text-earth/85 sm:col-span-8">
                {currentCase.decisions[0].reason ? (
                  <p>{currentCase.decisions[0].reason}</p>
                ) : null}
                {currentCase.decisions[0].corrections.length > 0 ? (
                  <ul className="list-disc space-y-0.5 pl-4">
                    {currentCase.decisions[0].corrections.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>

        {formError ? (
          <div className="pb-3">
            <InlineError id={formErrorId} message={formError} />
          </div>
        ) : null}

        {isEditable ? (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle/75 pt-3.5">
            <p className="text-micro text-earth/65">
              By submitting, you consent to encrypted Ghana Card storage and automated NIA
              identity verification under our{' '}
              <Link
                to="/privacy"
                className="font-semibold text-earth underline underline-offset-2 hover:text-olive"
              >
                Privacy Notice
              </Link>
              .
            </p>
            <button
              type="submit"
              disabled={submitting || Boolean(uploadingType)}
              className="inline-flex shrink-0 items-center justify-center rounded-full bg-olive px-4 py-1.5 text-caption font-semibold text-ivory shadow-sm transition-colors hover:bg-olive-hover disabled:opacity-60"
            >
              {submitting
                ? 'Submitting…'
                : isResubmitMode
                  ? 'Resubmit'
                  : 'Submit'}
            </button>
          </div>
        ) : null}
      </form>

      <PrivateDocumentPreviewModal
        document={previewDoc?.signed ?? null}
        title={previewDoc?.title ?? 'Verification Document'}
        onClose={() => setPreviewDoc(null)}
      />
    </section>
  );
};
