import * as Sentry from '@sentry/react';

export type SentryEnvironment = 'prod' | 'staging' | 'dev';

const ENABLED_ENVIRONMENTS: ReadonlySet<SentryEnvironment> = new Set(['staging', 'prod']);

const SENSITIVE_KEY_PATTERN =
  /password|passcode|passwd|secret|token|authorization|cookie|set-cookie|api[_-]?key|email|phone|mobile|ghana[_-]?card|card[_-]?number|nin|ssn|dob|address/i;

const SENSITIVE_HEADER_KEYS = new Set([
  'authorization',
  'cookie',
  'set-cookie',
  'x-api-key',
  'x-supabase-auth',
  'proxy-authorization',
]);

const BEARER_OR_JWT_PATTERN =
  /Bearer\s+[A-Za-z0-9\-_]+\.?[A-Za-z0-9\-_]*\.?[A-Za-z0-9\-_]*|eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/gi;

const EXTENSION_URL_PATTERN = /^(?:chrome|moz|safari|ms-browser)-extension:\/\//i;

const FILTERED = '[Filtered]';

export function resolveSentryEnvironment(): SentryEnvironment {
  const configured = (import.meta.env.VITE_SENTRY_ENVIRONMENT ?? '').trim().toLowerCase();
  if (configured === 'prod' || configured === 'production') return 'prod';
  if (configured === 'staging') return 'staging';
  if (configured === 'dev' || configured === 'development') return 'dev';

  if (import.meta.env.DEV) return 'dev';

  if (typeof window !== 'undefined') {
    const host = window.location.hostname.toLowerCase();
    if (host === 'localhost' || host === '127.0.0.1') return 'dev';
    if (host.includes('staging')) return 'staging';
  }

  return 'prod';
}

export function isSentryEnabledEnvironment(env: SentryEnvironment): boolean {
  return ENABLED_ENVIRONMENTS.has(env);
}

export function scrubSensitiveString(value: string): string {
  return value.replace(BEARER_OR_JWT_PATTERN, FILTERED);
}

export function scrubSensitiveData(value: unknown, depth = 0): unknown {
  if (value === null || value === undefined) return value;
  if (depth > 6) return FILTERED;

  if (typeof value === 'string') {
    return scrubSensitiveString(value);
  }
  if (typeof value !== 'object') {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => scrubSensitiveData(item, depth + 1));
  }

  const out: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      out[key] = FILTERED;
    } else {
      out[key] = scrubSensitiveData(val, depth + 1);
    }
  }
  return out;
}

function isExtensionOnlyStack(event: Sentry.ErrorEvent): boolean {
  const values = event.exception?.values;
  if (!values || values.length === 0) return false;
  const frames = values.flatMap((v) => v.stacktrace?.frames ?? []);
  if (frames.length === 0) return false;
  return frames.every((frame) => {
    const filename = frame.filename ?? frame.abs_path ?? '';
    return EXTENSION_URL_PATTERN.test(filename);
  });
}

function isCancelledRequestEvent(event: Sentry.ErrorEvent, hint?: Sentry.EventHint): boolean {
  const original = hint?.originalException;
  if (original instanceof DOMException && original.name === 'AbortError') {
    return true;
  }
  if (original instanceof Error && original.name === 'AbortError') {
    return true;
  }
  const message = event.exception?.values?.[0]?.value ?? event.message ?? '';
  return /\b(AbortError|user aborted a request|Request aborted|cancelled|canceled)\b/i.test(
    message,
  );
}

export function scrubSentryEvent(
  event: Sentry.ErrorEvent,
  hint?: Sentry.EventHint,
  environmentOverride?: SentryEnvironment,
): Sentry.ErrorEvent | null {
  const env = environmentOverride ?? resolveSentryEnvironment();
  if (!isSentryEnabledEnvironment(env)) {
    return null;
  }

  if (isCancelledRequestEvent(event, hint) || isExtensionOnlyStack(event)) {
    return null;
  }

  if (event.user) {
    event.user = event.user.id ? { id: String(event.user.id) } : undefined;
  }

  if (event.request) {
    if (event.request.headers) {
      const cleanHeaders: Record<string, string> = {};
      for (const [k, v] of Object.entries(event.request.headers)) {
        cleanHeaders[k] = SENSITIVE_HEADER_KEYS.has(k.toLowerCase())
          ? FILTERED
          : scrubSensitiveString(v);
      }
      event.request.headers = cleanHeaders;
    }
    if (event.request.cookies) {
      event.request.cookies = {};
    }
    if (typeof event.request.query_string === 'string') {
      event.request.query_string = scrubSensitiveString(event.request.query_string);
    } else if (event.request.query_string && typeof event.request.query_string === 'object') {
      event.request.query_string = scrubSensitiveData(event.request.query_string) as Record<
        string,
        string
      >;
    }
    if (event.request.data !== undefined) {
      event.request.data = scrubSensitiveData(event.request.data);
    }
  }

  if (event.extra) {
    event.extra = scrubSensitiveData(event.extra) as Record<string, unknown>;
  }

  if (event.breadcrumbs) {
    event.breadcrumbs = event.breadcrumbs.map((crumb) => ({
      ...crumb,
      message: crumb.message ? scrubSensitiveString(crumb.message) : crumb.message,
      data: crumb.data ? (scrubSensitiveData(crumb.data) as Record<string, unknown>) : crumb.data,
    }));
  }

  return event;
}

export function initSentry(): void {
  const dsn = (import.meta.env.VITE_SENTRY_DSN ?? '').trim();
  const environment = resolveSentryEnvironment();
  const release =
    (import.meta.env.VITE_SENTRY_RELEASE ?? '').trim() || 'findstay-web@0.1.0';
  const enabled = Boolean(dsn) && isSentryEnabledEnvironment(environment);

  Sentry.init({
    dsn: dsn || undefined,
    enabled,
    environment,
    release,
    // PII stays off by default in @sentry/react v8; scrubSentryEvent strips any residual PII/headers.
    ignoreErrors: [
      'AbortError',
      /The user aborted a request/i,
      /Request aborted/i,
      /ResizeObserver loop limit exceeded/i,
      /ResizeObserver loop completed with undelivered notifications/i,
      /Non-Error promise rejection captured/i,
    ],
    denyUrls: [
      /extensions\//i,
      /^chrome:\/\//i,
      /^chrome-extension:\/\//i,
      /^moz-extension:\/\//i,
      /^safari-extension:\/\//i,
    ],
    beforeSend(event, hint) {
      return scrubSentryEvent(event, hint, environment);
    },
    beforeBreadcrumb(breadcrumb) {
      return {
        ...breadcrumb,
        message: breadcrumb.message ? scrubSensitiveString(breadcrumb.message) : breadcrumb.message,
        data: breadcrumb.data
          ? (scrubSensitiveData(breadcrumb.data) as Record<string, unknown>)
          : breadcrumb.data,
      };
    },
  });
}

export function setSentryUser(userId: string | null): void {
  Sentry.setUser(userId ? { id: userId } : null);
}

export function captureApiException(
  error: unknown,
  context: { requestId: string; path: string; method: string; status?: number },
): void {
  if (error instanceof DOMException && error.name === 'AbortError') return;
  if (error instanceof Error && error.name === 'AbortError') return;

  Sentry.withScope((scope) => {
    scope.setTag('request_id', context.requestId);
    scope.setTag('http.method', context.method);
    if (context.status !== undefined) {
      scope.setTag('http.status_code', String(context.status));
    }
    scope.setContext('api_request', {
      path: context.path,
      method: context.method,
      status: context.status,
      requestId: context.requestId,
    });
    Sentry.captureException(error);
  });
}

export function captureAuthException(
  error: unknown,
  context: { provider: string; stage: string; code?: string },
): void {
  if (import.meta.env.DEV) {
    console.error(`[auth:${context.provider}:${context.stage}]`, error);
  }
  Sentry.withScope((scope) => {
    scope.setTag('auth.provider', context.provider);
    scope.setTag('auth.stage', context.stage);
    if (context.code) {
      scope.setTag('auth.error_code', context.code);
    }
    const err = error instanceof Error ? error : new Error(String(error ?? 'OAuth error'));
    Sentry.captureException(err);
  });
}
