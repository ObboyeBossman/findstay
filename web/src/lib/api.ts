import { captureApiException } from './sentry';

export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ?? '/api/v1';

function createRequestId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `req-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export type ApiErrorDetail = {
  field: string;
  message: string;
};

export function sanitizeSafeText(value: string): string {
  let cleaned = '';
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code === 60 || code === 62) continue;
    if (code < 0x20 || code === 0x7f) {
      cleaned += ' ';
    } else {
      cleaned += value[i];
    }
  }
  return cleaned.replace(/ {2,}/g, ' ').trim();
}

export function sanitizeUploadFilename(name: string): string {
  const safe = sanitizeSafeText(name).replace(/[/\\]/g, '-');
  if (!safe) return 'photo.webp';
  return safe.length > 180 ? safe.slice(-180) : safe;
}

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: ApiErrorDetail[];

  constructor(
    status: number,
    code: string,
    message: string,
    details: ApiErrorDetail[] = [],
  ) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

let unauthorizedHandler: (() => void) | null = null;

export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit & { accessToken?: string } = {},
): Promise<T> {
  const { accessToken, headers, ...rest } = options;
  const method = (rest.method ?? 'GET').toUpperCase();
  const requestId = createRequestId();
  const mergedHeaders = new Headers(headers);
  if (!mergedHeaders.has('Content-Type') && rest.body) {
    mergedHeaders.set('Content-Type', 'application/json');
  }
  if (!mergedHeaders.has('X-Request-Id')) {
    mergedHeaders.set('X-Request-Id', requestId);
  }
  if (accessToken) {
    mergedHeaders.set('Authorization', `Bearer ${accessToken}`);
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...rest,
      headers: mergedHeaders,
    });
  } catch (err) {
    captureApiException(err, { requestId, path, method });
    throw err;
  }

  const effectiveRequestId = response.headers.get('X-Request-Id') ?? requestId;

  if (!response.ok) {
    if (response.status === 401 && accessToken && unauthorizedHandler) {
      unauthorizedHandler();
    }
    let code = 'HTTP_ERROR';
    let message = `Request failed with status ${response.status}`;
    let details: ApiErrorDetail[] = [];
    try {
      const body = (await response.json()) as {
        code?: string;
        message?: string;
        details?: ApiErrorDetail[];
      };
      if (body.code) code = body.code;
      if (body.message) message = body.message;
      if (Array.isArray(body.details)) details = body.details;
      if (response.status >= 500 || code === 'INTERNAL_ERROR') {
        message = 'An unexpected error occurred';
      }
      if (details.length > 0 && message === 'Validation failed') {
        const summary = details
          .map((d) => (d.field ? `${d.field}: ${d.message}` : d.message))
          .filter(Boolean)
          .join(' · ');
        if (summary) message = summary;
      }
    } catch {
      // Response body was empty or non-JSON (e.g. 401 from BearerTokenAuthenticationEntryPoint)
    }
    const apiErr = new ApiClientError(response.status, code, message, details);
    if (response.status >= 500) {
      captureApiException(apiErr, {
        requestId: effectiveRequestId,
        path,
        method,
        status: response.status,
      });
    }
    throw apiErr;
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}
