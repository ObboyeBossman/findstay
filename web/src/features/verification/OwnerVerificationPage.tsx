import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  Building2,
  Check,
  CheckCircle2,
  CircleDashed,
  Clock,
  CreditCard,
  ExternalLink,
  FileCheck2,
  Lock,
  RefreshCw,
  Upload,
  XCircle,
} from 'lucide-react';
import { InlineError, SkeletonCard, useToast } from '../../components/ui';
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
  getDocumentDescription,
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

function getDocumentShortTitle(type: VerificationDocumentType): string {
  switch (type) {
    case 'GHANA_CARD':
      return 'Ghana Card Copy';
    case 'OWNERSHIP_PROOF':
      return 'Ownership Proof';
    case 'GTA_LICENCE':
      return 'GTA Licence';
  }
}

function getDocumentIcon(type: VerificationDocumentType) {
  switch (type) {
    case 'GHANA_CARD':
      return FileCheck2;
    case 'OWNERSHIP_PROOF':
      return Building2;
    case 'GTA_LICENCE':
      return Award;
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

  const loadStatus = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setLoadError(null);
    try {
      const data = await fetchOwnerVerificationStatus(token);
      setStatusData(data);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load verification status.');
    } finally {
      setLoading(false);
    }
  }, [token]);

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
        await loadStatus();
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
      await loadStatus();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to resubmit verification.');
    } finally {
      setSubmitting(false);
    }
  };

  const cardStepDone = useMemo(() => {
    if (isValidGhanaCardNumber(ghanaCardNumber)) return true;
    return Boolean(currentCase?.maskedGhanaCardNumber);
  }, [ghanaCardNumber, currentCase?.maskedGhanaCardNumber]);

  const docStepDone = useCallback(
    (docType: VerificationDocumentType): boolean => {
      if (drafts[docType]) return true;
      const existing = existingDocMap[docType];
      return Boolean(existing && existing.status !== 'REJECTED');
    },
    [drafts, existingDocMap],
  );

  const stepCompletion = useMemo(
    () => [
      cardStepDone,
      docStepDone('GHANA_CARD'),
      docStepDone('OWNERSHIP_PROOF'),
      docStepDone('GTA_LICENCE'),
    ],
    [cardStepDone, docStepDone],
  );

  const completedCount = stepCompletion.filter(Boolean).length;
  const activeStepIdx = useMemo(() => {
    if (!isEditable) return -1;
    const nextIdx = stepCompletion.findIndex((done) => !done);
    return nextIdx === -1 ? stepCompletion.length - 1 : nextIdx;
  }, [isEditable, stepCompletion]);

  if (loading) {
    return (
      <section className="mx-auto max-w-3xl space-y-4">
        <SkeletonCard />
        <SkeletonCard />
      </section>
    );
  }

  return (
    <section
      aria-label="Owner verification process"
      className="mx-auto w-full min-w-0 max-w-3xl space-y-5 py-1 sm:space-y-6 sm:py-3"
    >
      {/* Centered Editorial Process Header (Calendar-inspired, refined for Verification) */}
      <header className="text-center">
        <div className="inline-flex items-center gap-1.5 rounded-full border border-border-subtle bg-surface-card px-2.5 py-0.5 text-nano font-bold uppercase tracking-wider text-earth/75 shadow-sm">
          {caseStatus === 'APPROVED' ? (
            <CheckCircle2 className="h-3 w-3 text-olive" strokeWidth={1.75} aria-hidden="true" />
          ) : caseStatus === 'PENDING' ? (
            <Clock className="h-3 w-3 text-terracotta-dark" strokeWidth={1.75} aria-hidden="true" />
          ) : caseStatus === 'REJECTED' ? (
            <XCircle className="h-3 w-3 text-status-error-fg" strokeWidth={1.75} aria-hidden="true" />
          ) : caseStatus === 'PARTIALLY_REJECTED' ? (
            <AlertTriangle className="h-3 w-3 text-status-warning-fg" strokeWidth={1.75} aria-hidden="true" />
          ) : (
            <CircleDashed className="h-3 w-3 text-terracotta-dark" strokeWidth={1.75} aria-hidden="true" />
          )}
          <span>{statusDisplayLabel(caseStatus)}</span>
        </div>

        <h1 className="mt-2.5 font-display text-heading-4 font-bold text-earth sm:mt-3 sm:text-heading-3">
          Owner Verification
        </h1>
        <p className="mx-auto mt-1 max-w-md text-micro text-earth/65 sm:mt-1.5 sm:text-caption">
          Verify your identity and property credentials once to publish stays across Ghana.
        </p>

        {/* Subtle Verification Twist: 4-Segment Readiness Bar */}
        <div className="mx-auto mt-3.5 max-w-xs sm:mt-4">
          <div className="flex items-center gap-1.5" aria-hidden="true">
            {stepCompletion.map((done, idx) => (
              <span
                key={idx}
                className={`h-1 flex-1 rounded-full transition-colors ${
                  done
                    ? 'bg-olive'
                    : idx === activeStepIdx
                      ? 'bg-terracotta-dark'
                      : 'bg-border-subtle'
                }`}
              />
            ))}
          </div>
          <p className="mt-1.5 text-nano font-semibold uppercase tracking-wider text-earth/55">
            {completedCount} of {stepCompletion.length} steps ready
          </p>
        </div>
      </header>

      {loadError ? <InlineError id="verification-load-error" message={loadError} /> : null}

      {/* Flat Open Status Strip (when a submission already exists — no outer card box) */}
      {currentCase ? (
        <div className="space-y-3">
          <dl className="grid grid-cols-3 divide-x divide-border-subtle border-y border-border-subtle py-2.5 text-center sm:py-3.5">
            <div className="min-w-0 px-1.5">
              <dt className="truncate text-nano font-semibold uppercase tracking-wide text-earth/55">
                Ghana Card
              </dt>
              <dd className="mt-0.5 truncate font-mono text-micro font-bold text-earth sm:text-caption">
                {currentCase.maskedGhanaCardNumber}
              </dd>
            </div>
            <div className="min-w-0 px-1.5">
              <dt className="truncate text-nano font-semibold uppercase tracking-wide text-earth/55">
                Submitted
              </dt>
              <dd className="mt-0.5 truncate text-micro font-semibold text-earth sm:text-caption">
                {formatAccraTimestamp(currentCase.submittedAt)}
              </dd>
            </div>
            <div className="min-w-0 px-1.5">
              <dt className="truncate text-nano font-semibold uppercase tracking-wide text-earth/55">
                Decision
              </dt>
              <dd className="mt-0.5 truncate text-micro font-semibold text-earth sm:text-caption">
                {formatAccraTimestamp(currentCase.decidedAt)}
              </dd>
            </div>
          </dl>

          {currentCase.decisions.length > 0 ? (
            <div className="border-l-2 border-terracotta-dark bg-ivory/70 px-3.5 py-2.5 text-left">
              <h2 className="text-micro font-bold uppercase tracking-wide text-terracotta-dark">
                Latest Reviewer Notes
              </h2>
              {currentCase.decisions[0].reason ? (
                <p className="mt-1 text-caption text-earth">{currentCase.decisions[0].reason}</p>
              ) : null}
              {currentCase.decisions[0].corrections.length > 0 ? (
                <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-micro text-earth/85 sm:text-caption">
                  {currentCase.decisions[0].corrections.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-5 sm:space-y-6">
        {/* Hidden File Inputs (rendered once so refs stay single-bound across viewports) */}
        {REQUIRED_VERIFICATION_DOCS.map((docType) => {
          const existing = existingDocMap[docType];
          const docLockedApproved = existing?.status === 'APPROVED';
          return (
            <input
              key={docType}
              ref={(el) => {
                fileInputRefs.current[docType] = el;
              }}
              type="file"
              accept="application/pdf,image/jpeg,image/png,image/webp"
              disabled={!isEditable || docLockedApproved || uploadingType === docType}
              onChange={(e) => void handleUploadFile(docType, e.target.files?.[0])}
              className="sr-only"
            />
          );
        })}

        {/* Modified Alternating Vertical Verification Timeline */}
        <div className="relative space-y-2.5 sm:space-y-4">
          {/* Desktop Center Vertical Spine */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-8 left-1/2 hidden w-px -translate-x-1/2 bg-border-subtle sm:block"
          />
          {/* Mobile Left Vertical Spine */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-5 left-5 w-px bg-border-subtle sm:hidden"
          />

          {/* STEP 01: GHANA CARD NUMBER */}
          {(() => {
            const isHighlighted = activeStepIdx === 0;
            const isDone = cardStepDone;
            return (
              <div
                className={`relative rounded-2xl px-2.5 py-3 transition-colors sm:rounded-3xl sm:px-5 sm:py-5 ${
                  isHighlighted
                    ? 'border border-border-subtle/80 bg-ivory shadow-sm'
                    : 'border border-transparent'
                }`}
              >
                <div className="flex items-start gap-2.5 sm:grid sm:grid-cols-11 sm:items-center sm:gap-4">
                  {/* Spine Node */}
                  <div className="relative z-raised mt-1 flex h-6 w-6 shrink-0 items-center justify-center sm:order-2 sm:col-span-1 sm:mt-0 sm:h-8 sm:w-full">
                    {isDone ? (
                      <span className="flex h-4 w-4 items-center justify-center rounded-full bg-olive text-on-brand shadow-sm sm:h-5 sm:w-5">
                        <Check className="h-2.5 w-2.5 sm:h-3 sm:w-3" aria-hidden="true" />
                      </span>
                    ) : isHighlighted ? (
                      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-terracotta/20 ring-2 ring-ivory sm:h-6 sm:w-6 sm:ring-4">
                        <span className="h-2 w-2 rounded-full bg-terracotta-dark sm:h-2.5 sm:w-2.5" />
                      </span>
                    ) : (
                      <span className="h-3 w-3 rounded-full border-2 border-border-subtle bg-surface-card sm:h-3.5 sm:w-3.5" />
                    )}
                  </div>

                  {/* Icon Cluster (Left on Desktop, Inline Small Tile on Mobile) */}
                  <div className="flex shrink-0 items-center gap-3 sm:order-1 sm:col-span-5 sm:flex-row-reverse sm:justify-start">
                    <span className="hidden text-nano font-bold tracking-wider text-earth/45 sm:inline">
                      01
                    </span>
                    <div
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border transition-all sm:h-12 sm:w-12 sm:rounded-2xl ${
                        isHighlighted
                          ? 'border-earth bg-earth text-on-brand shadow-sm sm:shadow-md'
                          : isDone
                            ? 'border-status-success-border bg-status-success-bg text-status-success-fg'
                            : 'border-border-subtle bg-surface-card text-earth/80 sm:shadow-sm'
                      }`}
                    >
                      <CreditCard className="h-3.5 w-3.5 sm:h-5 sm:w-5" strokeWidth={1.75} aria-hidden="true" />
                    </div>
                  </div>

                  {/* Interactive Content (Right on Desktop, Main Column on Mobile) */}
                  <div className="min-w-0 flex-1 text-left sm:order-3 sm:col-span-5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-nano font-bold text-earth/45 sm:hidden">01</span>
                      <label
                        htmlFor={cardInputId}
                        className="font-display text-micro font-bold leading-snug text-earth sm:text-body-2"
                      >
                        Ghana Card Number
                      </label>
                      {isDone ? (
                        <span className="rounded-full bg-status-success-bg px-1.5 py-0.5 text-nano font-bold text-status-success-fg">
                          Ready
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-0.5 text-nano leading-snug text-earth/65 sm:mt-1 sm:text-caption">
                      {isEditable
                        ? isResubmitMode
                          ? 'Leave blank to keep your encrypted card on file, or enter a new number.'
                          : 'Format GHA-XXXXXXXXX-X. AES-256 encrypted immediately.'
                        : `Encrypted on file (${currentCase?.maskedGhanaCardNumber ?? '—'}).`}
                    </p>

                    {isEditable ? (
                      <div className="mt-2 sm:mt-2.5">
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
                          className="w-full rounded-xl border border-border-subtle bg-surface-card px-3 py-2 font-mono text-caption text-earth placeholder:text-earth/40 focus:border-terracotta-dark focus:outline-none sm:max-w-xs sm:text-body-2"
                        />
                        {cardError ? (
                          <div className="mt-1.5">
                            <InlineError id={cardErrorId} message={cardError} />
                          </div>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                </div>
              </div>
            );
          })()}

          {/* STEPS 02 – 04: REQUIRED VERIFICATION DOCUMENTS */}
          {REQUIRED_VERIFICATION_DOCS.map((docType, docIdx) => {
            const stepIdx = docIdx + 1;
            const stepNum = String(stepIdx + 1).padStart(2, '0');
            const isEven = stepIdx % 2 === 1;
            const isHighlighted = activeStepIdx === stepIdx;
            const isDone = docStepDone(docType);
            const Icon = getDocumentIcon(docType);

            const existing = existingDocMap[docType];
            const draft = drafts[docType];
            const isUploading = uploadingType === docType;
            const docErr = docErrors[docType];
            const docLockedApproved = existing?.status === 'APPROVED';
            const activeAssetId = draft?.assetId ?? existing?.mediaAssetId ?? null;

            const badgeText = draft
              ? 'Ready'
              : existing
                ? existing.status === 'APPROVED'
                  ? 'Approved'
                  : existing.status === 'REJECTED'
                    ? 'Rejected'
                    : 'Submitted'
                : 'Required';

            return (
              <div
                key={docType}
                className={`relative rounded-2xl px-2.5 py-3 transition-colors sm:rounded-3xl sm:px-5 sm:py-5 ${
                  isHighlighted
                    ? 'border border-border-subtle/80 bg-ivory shadow-sm'
                    : 'border border-transparent'
                }`}
              >
                <div className="flex items-start gap-2.5 sm:grid sm:grid-cols-11 sm:items-center sm:gap-4">
                  {/* Spine Node */}
                  <div className="relative z-raised mt-1 flex h-6 w-6 shrink-0 items-center justify-center sm:order-2 sm:col-span-1 sm:mt-0 sm:h-8 sm:w-full">
                    {isDone ? (
                      <span className="flex h-4 w-4 items-center justify-center rounded-full bg-olive text-on-brand shadow-sm sm:h-5 sm:w-5">
                        <Check className="h-2.5 w-2.5 sm:h-3 sm:w-3" aria-hidden="true" />
                      </span>
                    ) : isHighlighted ? (
                      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-terracotta/20 ring-2 ring-ivory sm:h-6 sm:w-6 sm:ring-4">
                        <span className="h-2 w-2 rounded-full bg-terracotta-dark sm:h-2.5 sm:w-2.5" />
                      </span>
                    ) : (
                      <span className="h-3 w-3 rounded-full border-2 border-border-subtle bg-surface-card sm:h-3.5 sm:w-3.5" />
                    )}
                  </div>

                  {/* Icon Cluster (Alternates Left/Right on Desktop) */}
                  <div
                    className={`flex shrink-0 items-center gap-3 sm:col-span-5 ${
                      isEven
                        ? 'sm:order-3 sm:justify-start'
                        : 'sm:order-1 sm:flex-row-reverse sm:justify-start'
                    }`}
                  >
                    <span className="hidden text-nano font-bold tracking-wider text-earth/45 sm:inline">
                      {stepNum}
                    </span>
                    <div
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border transition-all sm:h-12 sm:w-12 sm:rounded-2xl ${
                        isHighlighted
                          ? 'border-earth bg-earth text-on-brand shadow-sm sm:shadow-md'
                          : isDone
                            ? 'border-status-success-border bg-status-success-bg text-status-success-fg'
                            : 'border-border-subtle bg-surface-card text-earth/80 sm:shadow-sm'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5 sm:h-5 sm:w-5" strokeWidth={1.75} aria-hidden="true" />
                    </div>
                  </div>

                  {/* Interactive Document Content (Alternates Opposite Icon on Desktop) */}
                  <div
                    className={`min-w-0 flex-1 text-left sm:col-span-5 ${
                      isEven ? 'sm:order-1 sm:text-right' : 'sm:order-3 sm:text-left'
                    }`}
                  >
                    <div
                      className={`flex flex-wrap items-center gap-1.5 ${
                        isEven ? 'sm:justify-end' : 'sm:justify-start'
                      }`}
                    >
                      <span className="text-nano font-bold text-earth/45 sm:hidden">{stepNum}</span>
                      <h2 className="font-display text-micro font-bold leading-snug text-earth sm:text-body-2">
                        {getDocumentShortTitle(docType)}
                      </h2>
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-nano font-bold ${
                          draft
                            ? 'bg-status-success-bg text-status-success-fg'
                            : existing
                              ? statusBadgeStyle(existing.status)
                              : 'bg-surface-muted text-earth/65'
                        }`}
                      >
                        {badgeText}
                      </span>
                    </div>

                    <p className="mt-0.5 text-nano leading-snug text-earth/65 sm:mt-1 sm:text-caption">
                      {getDocumentDescription(docType)}
                    </p>

                    {existing?.fixNote ? (
                      <p className="mt-1.5 text-nano font-medium text-status-warning-fg sm:text-micro">
                        Fix requested: {existing.fixNote}
                      </p>
                    ) : null}

                    {draft ? (
                      <p
                        className={`mt-1.5 flex items-center gap-1.5 text-nano font-medium text-olive sm:text-micro ${
                          isEven ? 'sm:justify-end' : 'sm:justify-start'
                        }`}
                      >
                        <FileCheck2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span className="truncate">
                          {draft.filename} ({formatBytes(draft.sizeBytes)})
                        </span>
                      </p>
                    ) : null}

                    {isUploading ? (
                      <div className="mt-2 space-y-1">
                        <p className="text-nano font-medium text-earth/75">
                          Uploading privately… {uploadPercent}%
                        </p>
                        <progress
                          value={uploadPercent}
                          max={100}
                          className="h-1.5 w-full overflow-hidden rounded-full accent-olive"
                        />
                      </div>
                    ) : null}

                    {docErr ? (
                      <div className="mt-1.5">
                        <InlineError id={`ver-doc-err-${docType}`} message={docErr} />
                      </div>
                    ) : null}

                    {/* Compact Inline Actions */}
                    <div
                      className={`mt-2 flex flex-wrap items-center gap-2 sm:mt-2.5 ${
                        isEven ? 'sm:justify-end' : 'sm:justify-start'
                      }`}
                    >
                      {isEditable && !docLockedApproved ? (
                        <button
                          type="button"
                          disabled={isUploading}
                          onClick={() => fileInputRefs.current[docType]?.click()}
                          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-nano font-semibold transition-colors disabled:opacity-50 sm:px-3.5 sm:text-micro ${
                            isHighlighted
                              ? 'bg-earth text-on-brand hover:bg-terracotta-dark'
                              : 'border border-border-subtle bg-surface-card text-earth hover:border-terracotta-dark hover:text-terracotta-dark'
                          }`}
                        >
                          {draft || existing ? (
                            <>
                              <RefreshCw className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                              <span>Replace file</span>
                            </>
                          ) : (
                            <>
                              <Upload className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                              <span>Upload file</span>
                            </>
                          )}
                        </button>
                      ) : null}

                      {activeAssetId ? (
                        <button
                          type="button"
                          disabled={previewingAssetId === activeAssetId}
                          onClick={() => void handlePreviewAsset(activeAssetId)}
                          className="inline-flex items-center gap-1 text-nano font-semibold text-olive transition-colors hover:underline disabled:opacity-50 sm:text-micro"
                        >
                          <ExternalLink className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                          <span>
                            {previewingAssetId === activeAssetId ? 'Signing…' : 'Preview (5 min)'}
                          </span>
                        </button>
                      ) : null}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {formError ? <InlineError id={formErrorId} message={formError} /> : null}

        {/* Clean Centered Submit Bar */}
        {isEditable ? (
          <div className="flex flex-col items-center gap-2 border-t border-border-subtle pt-4 text-center sm:pt-5">
            <button
              type="submit"
              disabled={submitting || Boolean(uploadingType)}
              className="inline-flex items-center justify-center gap-1.5 rounded-full bg-earth px-5 py-2 text-micro font-semibold text-on-brand transition-colors hover:bg-terracotta-dark disabled:opacity-50 sm:text-caption"
            >
              <span>
                {submitting ? 'Submitting…' : isResubmitMode ? 'Resubmit' : 'Submit'}
              </span>
              <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            </button>
            <p className="inline-flex items-center gap-1.5 text-nano text-earth/55">
              <Lock className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
              <span>Encrypted under Ghana Data Protection Act 843 · Private R2 storage</span>
            </p>
          </div>
        ) : null}
      </form>
    </section>
  );
};
