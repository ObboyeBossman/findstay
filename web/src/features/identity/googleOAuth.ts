import { useEffect, useState } from 'react';
import { captureAuthException } from '../../lib/sentry';
import {
  SUPABASE_PUBLISHABLE_KEY,
  SUPABASE_URL,
  isSupabaseConfigured,
  supabase,
} from '../../lib/supabase';

const FRIENDLY_PROVIDER_UNAVAILABLE =
  'Google sign-in is currently unavailable. Please continue with your email or phone instead.';
const FRIENDLY_OAUTH_CANCELLED =
  'Google sign-in was cancelled. You can try again or sign in with your email or phone.';
const FRIENDLY_OAUTH_FAILED =
  'We could not complete Google sign-in. Please try again or sign in with your email or phone.';

let cachedGoogleEnabled: boolean | null = null;
let pendingAvailabilityCheck: Promise<boolean> | null = null;

export async function checkGoogleOAuthAvailable(): Promise<boolean> {
  if (!isSupabaseConfigured) {
    return false;
  }
  if ((import.meta.env.VITE_GOOGLE_OAUTH_ENABLED ?? '').trim().toLowerCase() === 'false') {
    return false;
  }
  if (cachedGoogleEnabled !== null) {
    return cachedGoogleEnabled;
  }
  if (pendingAvailabilityCheck) {
    return pendingAvailabilityCheck;
  }

  pendingAvailabilityCheck = (async () => {
    try {
      const baseUrl = SUPABASE_URL.replace(/\/+$/, '');
      const response = await fetch(`${baseUrl}/auth/v1/settings`, {
        headers: { apikey: SUPABASE_PUBLISHABLE_KEY },
      });
      if (!response.ok) {
        cachedGoogleEnabled = false;
        return false;
      }
      const data = (await response.json()) as {
        external?: Record<string, boolean>;
      };
      const enabled = Boolean(data?.external?.google);
      cachedGoogleEnabled = enabled;
      return enabled;
    } catch (err) {
      captureAuthException(err, { provider: 'google', stage: 'availability_check' });
      cachedGoogleEnabled = false;
      return false;
    } finally {
      pendingAvailabilityCheck = null;
    }
  })();

  return pendingAvailabilityCheck;
}

export function useGoogleOAuthAvailability(): {
  available: boolean;
  checking: boolean;
} {
  const [available, setAvailable] = useState<boolean>(() => cachedGoogleEnabled === true);
  const [checking, setChecking] = useState<boolean>(() =>
    isSupabaseConfigured ? cachedGoogleEnabled === null : false,
  );

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setAvailable(false);
      setChecking(false);
      return;
    }
    if (cachedGoogleEnabled !== null) {
      setAvailable(cachedGoogleEnabled);
      setChecking(false);
      return;
    }

    let active = true;
    checkGoogleOAuthAvailable().then((enabled) => {
      if (!active) return;
      setAvailable(enabled);
      setChecking(false);
    });
    return () => {
      active = false;
    };
  }, []);

  return { available, checking };
}

export async function startGoogleOAuth(options?: {
  roleIntent?: 'owner' | 'guest';
}): Promise<{ ok: true } | { ok: false; userMessage: string }> {
  if (!supabase) {
    return { ok: false, userMessage: FRIENDLY_PROVIDER_UNAVAILABLE };
  }

  const available = await checkGoogleOAuthAvailable();
  if (!available) {
    return { ok: false, userMessage: FRIENDLY_PROVIDER_UNAVAILABLE };
  }

  const redirectTo =
    options?.roleIntent === 'owner'
      ? `${window.location.origin}/auth/callback?role=owner`
      : `${window.location.origin}/auth/callback`;

  try {
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo },
    });
    if (error) {
      captureAuthException(error, {
        provider: 'google',
        stage: 'oauth_init',
        code: (error as { code?: string }).code,
      });
      const raw = `${error.message ?? ''} ${(error as { code?: string }).code ?? ''}`.toLowerCase();
      if (raw.includes('provider') || raw.includes('not enabled') || raw.includes('disabled')) {
        return { ok: false, userMessage: FRIENDLY_PROVIDER_UNAVAILABLE };
      }
      return { ok: false, userMessage: FRIENDLY_OAUTH_FAILED };
    }
    return { ok: true };
  } catch (err) {
    captureAuthException(err, { provider: 'google', stage: 'oauth_init' });
    return { ok: false, userMessage: FRIENDLY_OAUTH_FAILED };
  }
}

export function mapOAuthCallbackError(params: {
  urlError?: string | null;
  urlErrorCode?: string | null;
  err?: unknown;
}): string {
  const { urlError, urlErrorCode, err } = params;
  const realError =
    err ?? new Error(urlError || urlErrorCode || 'OAuth callback failed');

  captureAuthException(realError, {
    provider: 'google',
    stage: 'oauth_callback',
    code: urlErrorCode ?? undefined,
  });

  const combined = `${urlError ?? ''} ${urlErrorCode ?? ''} ${
    err instanceof Error ? err.message : ''
  }`.toLowerCase();

  if (
    combined.includes('access_denied') ||
    combined.includes('cancel') ||
    combined.includes('denied') ||
    combined.includes('consent')
  ) {
    return FRIENDLY_OAUTH_CANCELLED;
  }

  if (
    combined.includes('provider') ||
    combined.includes('not enabled') ||
    combined.includes('disabled')
  ) {
    return FRIENDLY_PROVIDER_UNAVAILABLE;
  }

  return FRIENDLY_OAUTH_FAILED;
}
