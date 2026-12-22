import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ExternalLink, FileText, Loader2, Lock, X } from '../../components/icons';
import { resolveMediaUrl } from './api';
import type { SignedDownloadResponse } from './types';
import { formatBytes } from './validation';

interface PrivateDocumentPreviewModalProps {
  /** Signed document metadata returned by the private signed-URL endpoint, or null when closed. */
  document: SignedDownloadResponse | null;
  /** Human-readable document label displayed in the modal header (e.g. "Ghana Card (Front)"). */
  title: string;
  /** Called once the modal finishes closing. */
  onClose: () => void;
}

/**
 * In-app modal for viewing private verification documents (`image/*` or `application/pdf`) via
 * expiring signed download URLs without kicking the user out to a raw UUID storage tab.
 */
export const PrivateDocumentPreviewModal: React.FC<PrivateDocumentPreviewModalProps> = ({
  document: doc,
  title,
  onClose,
}) => {
  const titleId = useId();
  const [closing, setClosing] = useState(false);
  const [imageLoading, setImageLoading] = useState(true);
  const [imageError, setImageError] = useState(false);
  const [pdfBlobUrl, setPdfBlobUrl] = useState<string | null>(null);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [pdfFallback, setPdfFallback] = useState(false);
  const [openingNewTab, setOpeningNewTab] = useState(false);
  const closeTimerRef = useRef<number | null>(null);

  const resolvedUrl = doc ? (resolveMediaUrl(doc.downloadUrl) ?? doc.downloadUrl) : null;
  const isImage = Boolean(doc?.contentType.toLowerCase().startsWith('image/'));
  const isPdf = Boolean(doc?.contentType.toLowerCase() === 'application/pdf');

  const requestClose = useCallback(() => {
    if (closing) return;
    setClosing(true);
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      setClosing(false);
      onClose();
    }, 180);
  }, [closing, onClose]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!doc) return;
    setClosing(false);
    setImageLoading(true);
    setImageError(false);
    setPdfBlobUrl(null);
    setPdfLoading(false);
    setPdfFallback(false);
  }, [doc]);

  useEffect(() => {
    if (!doc) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        requestClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [doc, requestClose]);

  // Fetch PDFs into a same-origin Blob URL so Chrome's PDF viewer can render inline
  // even when API responses carry X-Frame-Options: DENY / frame-ancestors 'none'.
  useEffect(() => {
    if (!doc || !resolvedUrl || !isPdf) return;
    const controller = new AbortController();
    let createdUrl: string | null = null;
    setPdfLoading(true);
    setPdfFallback(false);

    fetch(resolvedUrl, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }
        return response.blob();
      })
      .then((blob) => {
        createdUrl = URL.createObjectURL(blob);
        setPdfBlobUrl(createdUrl);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setPdfFallback(true);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setPdfLoading(false);
        }
      });

    return () => {
      controller.abort();
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [doc, isPdf, resolvedUrl]);

  const handleOpenInNewTab = useCallback(async () => {
    if (!resolvedUrl || openingNewTab) return;
    setOpeningNewTab(true);
    // Open synchronously in the click gesture so popup blockers allow the tab.
    const popup = window.open('', '_blank');
    if (popup) {
      popup.opener = null;
    }
    try {
      if (isPdf && pdfBlobUrl) {
        if (popup) {
          popup.location.href = pdfBlobUrl;
        } else {
          window.open(pdfBlobUrl, '_blank', 'noopener,noreferrer');
        }
        return;
      }

      const response = await fetch(resolvedUrl);
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);

      if (isImage) {
        const safeTitle = title
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;');
        const viewerHtml = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${safeTitle} — FindStay</title><style>html,body{display:flex;align-items:center;justify-content:center;background:canvas;color:canvastext}img{object-fit:contain}</style></head><body><img src="${objectUrl}" alt="${safeTitle}" /></body></html>`;
        const htmlUrl = URL.createObjectURL(new Blob([viewerHtml], { type: 'text/html' }));
        if (popup) {
          popup.location.href = htmlUrl;
        } else {
          window.open(htmlUrl, '_blank', 'noopener,noreferrer');
        }
        window.setTimeout(() => {
          URL.revokeObjectURL(htmlUrl);
          URL.revokeObjectURL(objectUrl);
        }, 60_000);
        return;
      }

      if (popup) {
        popup.location.href = objectUrl;
      } else {
        window.open(objectUrl, '_blank', 'noopener,noreferrer');
      }
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
    } catch {
      if (popup) {
        popup.location.href = resolvedUrl;
      } else {
        window.open(resolvedUrl, '_blank', 'noopener,noreferrer');
      }
    } finally {
      setOpeningNewTab(false);
    }
  }, [isImage, isPdf, openingNewTab, pdfBlobUrl, resolvedUrl, title]);

  if (!doc || !resolvedUrl || typeof window === 'undefined') {
    return null;
  }

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={requestClose}
      className={`fs-modal-backdrop fixed inset-0 z-top flex items-center justify-center bg-earth/45 p-3 backdrop-blur sm:p-6 ${
        closing ? 'is-closing' : ''
      }`}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`fs-modal-panel relative flex max-h-full w-full max-w-lg flex-col overflow-hidden rounded-3xl border border-border-subtle bg-ivory p-4 text-earth shadow-2xl sm:max-w-3xl sm:p-6 ${
          closing ? 'is-closing' : ''
        }`}
      >
        <div className="flex items-center justify-between gap-3 border-b border-border-subtle pb-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface-card text-olive">
              <Lock className="h-4 w-4" weight="duotone" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2
                id={titleId}
                className="truncate font-sans text-ui-title font-semibold text-earth"
              >
                {title}
              </h2>
              <p className="text-caption text-earth/65">{formatBytes(doc.sizeBytes)}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={requestClose}
            aria-label={`Close ${title} preview`}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border-subtle bg-surface-card text-earth/75 transition-colors hover:border-border-subtle hover:bg-surface-hover hover:text-earth"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="relative mt-4 flex h-80 w-full items-center justify-center overflow-hidden rounded-2xl border border-border-subtle bg-surface-card sm:h-96">
          {isImage && !imageError ? (
            <>
              {imageLoading ? (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-surface-card text-earth/70">
                  <Loader2 className="h-6 w-6 animate-spin text-olive" aria-hidden="true" />
                  <span className="text-caption font-medium">Loading document…</span>
                </div>
              ) : null}
              <img
                src={resolvedUrl}
                alt={title}
                onLoad={() => setImageLoading(false)}
                onError={() => {
                  setImageLoading(false);
                  setImageError(true);
                }}
                className="h-full w-full object-contain p-2"
              />
            </>
          ) : isPdf && pdfBlobUrl ? (
            <iframe
              src={pdfBlobUrl}
              title={title}
              className="h-full w-full border-0 bg-surface-card"
            />
          ) : isPdf && pdfLoading ? (
            <div className="flex flex-col items-center justify-center gap-2 text-earth/70">
              <Loader2 className="h-6 w-6 animate-spin text-olive" aria-hidden="true" />
              <span className="text-caption font-medium">Loading PDF…</span>
            </div>
          ) : (
            <div className="flex max-w-sm flex-col items-center justify-center gap-3 px-6 text-center">
              <FileText className="h-10 w-10 text-olive" weight="duotone" aria-hidden="true" />
              <p className="text-body-2 font-medium text-earth">
                {imageError
                  ? 'Unable to render this preview inside the dialog.'
                  : pdfFallback || isPdf
                    ? 'Open this PDF document in a new tab to inspect it.'
                    : 'Open this document in a new tab to view it.'}
              </p>
              <button
                type="button"
                disabled={openingNewTab}
                onClick={() => void handleOpenInNewTab()}
                className="inline-flex min-h-touch items-center gap-1.5 rounded-full bg-olive px-5 py-2 text-body-2 font-semibold text-ivory shadow-sm transition-colors hover:bg-olive-hover disabled:opacity-60"
              >
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
                <span>{openingNewTab ? 'Opening…' : 'Open in new tab'}</span>
              </button>
            </div>
          )}
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle pt-4">
          <button
            type="button"
            disabled={openingNewTab}
            onClick={() => void handleOpenInNewTab()}
            className="inline-flex min-h-touch items-center gap-1.5 rounded-full border border-border-subtle bg-surface-card px-4 py-2 text-body-2 font-medium text-earth shadow-sm transition-colors hover:bg-surface-hover disabled:opacity-60"
          >
            <ExternalLink className="h-4 w-4" aria-hidden="true" />
            <span>{openingNewTab ? 'Opening…' : 'Open in new tab'}</span>
          </button>

          <button
            type="button"
            onClick={requestClose}
            className="inline-flex min-h-touch items-center justify-center rounded-full bg-olive px-5 py-2 text-body-2 font-semibold text-ivory shadow-sm transition-colors hover:bg-olive-hover"
          >
            Close
          </button>
        </div>
      </div>
    </div>,
    window.document.body,
  );
};
