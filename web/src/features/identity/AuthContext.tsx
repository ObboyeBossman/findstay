import { getSafeErrorMessage } from '../../lib/errorMessages';
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { ApiClientError, apiFetch, setUnauthorizedHandler } from '../../lib/api';
import { setSentryUser } from '../../lib/sentry';
import { rememberLastAccount } from '../../components/SignInPromptModal';
import { clearAllCache } from '../../lib/resourceCache';
import { supabase } from '../../lib/supabase';
import {
  canAccessAdminPortal,
  canAccessOwnerPortal,
  getEffectiveRole,
  hasAllPermissions,
  hasAnyPermission,
  hasPermission,
  hasRole,
} from './permissions';
import type { PlatformRole, SessionContext } from './types';

const SESSION_CONTEXT_STORAGE_KEY = 'findstay:session-context:v1';

interface StoredSessionContext {
  userId: string;
  context: SessionContext;
  savedAt: number;
}

function readStoredSessionContext(userId: string): SessionContext | null {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return null;
    const raw = window.sessionStorage.getItem(SESSION_CONTEXT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredSessionContext;
    if (!parsed || parsed.userId !== userId || !parsed.context) return null;
    return parsed.context;
  } catch {
    return null;
  }
}

function writeStoredSessionContext(userId: string, context: SessionContext): void {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return;
    const payload: StoredSessionContext = {
      userId,
      context,
      savedAt: Date.now(),
    };
    window.sessionStorage.setItem(SESSION_CONTEXT_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

function clearStoredSessionContext(): void {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return;
    window.sessionStorage.removeItem(SESSION_CONTEXT_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export type OwnerDetails = {
  organizationName: string;
  contactPhone: string;
  acceptHostTerms: boolean;
};

type AuthContextValue = {
  session: Session | null;
  sessionContext: SessionContext | null;
  loading: boolean;
  sessionExpired: boolean;
  contextError: string | null;
  role: PlatformRole | null;
  permissions: readonly string[];
  hasRole: (allowedRoles: readonly PlatformRole[]) => boolean;
  hasPermission: (permission: string) => boolean;
  hasAnyPermission: (permissions: readonly string[]) => boolean;
  hasAllPermissions: (permissions: readonly string[]) => boolean;
  canAccessOwnerPortal: boolean;
  canAccessAdminPortal: boolean;
  clearSessionExpired: () => void;
  provisionAccount: (accessToken: string) => Promise<SessionContext>;
  becomeOwner: (accessToken?: string, details?: OwnerDetails) => Promise<SessionContext>;
  refreshSessionContext: (accessToken?: string) => Promise<SessionContext | null>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [session, setSession] = useState<Session | null>(null);
  const [sessionContext, setSessionContext] = useState<SessionContext | null>(null);
  const [loading, setLoading] = useState<boolean>(Boolean(supabase));
  const [sessionExpired, setSessionExpired] = useState<boolean>(false);
  const [contextError, setContextError] = useState<string | null>(null);
  const activeUserIdRef = useRef<string | null>(null);
  const lastLoadedTokenRef = useRef<string | null>(null);
  const inFlightProvisionRef = useRef<{
    token: string;
    promise: Promise<SessionContext>;
  } | null>(null);

  const commitSessionContext = useCallback((ctx: SessionContext, userId?: string | null) => {
    setSessionContext(ctx);
    setContextError(null);
    const resolvedUserId = userId ?? activeUserIdRef.current;
    if (resolvedUserId) {
      writeStoredSessionContext(resolvedUserId, ctx);
    }
    const email = ctx.profile?.email?.trim();
    if (email) {
      const displayName = ctx.profile?.fullName?.trim() || email.split('@')[0] || 'Guest';
      const firstName = displayName.split(/\s+/)[0] || displayName;
      rememberLastAccount({ firstName, email });
    }
  }, []);

  const loadMe = useCallback(
    async (accessToken: string, userId?: string | null): Promise<SessionContext> => {
      if (inFlightProvisionRef.current?.token === accessToken) {
        return inFlightProvisionRef.current.promise;
      }
      const promise = (async () => {
        try {
          const ctx = await apiFetch<SessionContext>('/me', { accessToken });
          lastLoadedTokenRef.current = accessToken;
          commitSessionContext(ctx, userId);
          return ctx;
        } catch (err) {
          if (err instanceof ApiClientError && err.status === 403) {
            clearStoredSessionContext();
            setSessionContext(null);
            setContextError(
              getSafeErrorMessage(err, 'Your account does not have access to FindStay.'),
            );
          } else {
            setContextError('Unable to verify your permissions right now. Please try again.');
          }
          throw err;
        } finally {
          if (inFlightProvisionRef.current?.token === accessToken) {
            inFlightProvisionRef.current = null;
          }
        }
      })();
      inFlightProvisionRef.current = { token: accessToken, promise };
      return promise;
    },
    [commitSessionContext],
  );

  const provisionAccount = useCallback(
    async (accessToken: string): Promise<SessionContext> => {
      if (inFlightProvisionRef.current?.token === accessToken) {
        return inFlightProvisionRef.current.promise;
      }
      const promise = (async () => {
        try {
          const ctx = await apiFetch<SessionContext>('/auth/provision', {
            method: 'POST',
            accessToken,
          });
          lastLoadedTokenRef.current = accessToken;
          commitSessionContext(ctx);
          return ctx;
        } finally {
          if (inFlightProvisionRef.current?.token === accessToken) {
            inFlightProvisionRef.current = null;
          }
        }
      })();
      inFlightProvisionRef.current = { token: accessToken, promise };
      return promise;
    },
    [commitSessionContext],
  );

  const becomeOwner = useCallback(
    async (explicitToken?: string, details?: OwnerDetails): Promise<SessionContext> => {
      const token = explicitToken ?? session?.access_token;
      if (!token) {
        throw new Error('Sign in to activate a Property Owner account.');
      }
      const ctx = await apiFetch<SessionContext>('/me/become-owner', {
        method: 'POST',
        accessToken: token,
        ...(details ? { body: JSON.stringify(details) } : {}),
      });
      lastLoadedTokenRef.current = token;
      commitSessionContext(ctx, session?.user.id);
      return ctx;
    },
    [commitSessionContext, session?.access_token, session?.user.id],
  );

  const refreshSessionContext = useCallback(
    async (explicitToken?: string): Promise<SessionContext | null> => {
      const token = explicitToken ?? session?.access_token;
      if (!token) return null;
      return loadMe(token, session?.user.id);
    },
    [loadMe, session?.access_token, session?.user.id],
  );

  const signOut = useCallback(async () => {
    if (supabase) {
      await supabase.auth.signOut();
    }
    clearAllCache();
    clearStoredSessionContext();
    activeUserIdRef.current = null;
    lastLoadedTokenRef.current = null;
    setSession(null);
    setSessionContext(null);
    setSessionExpired(false);
    setContextError(null);
  }, []);

  const clearSessionExpired = useCallback(() => {
    setSessionExpired(false);
  }, []);

  useEffect(() => {
    setSentryUser(session?.user?.id ?? null);
  }, [session?.user?.id]);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      clearStoredSessionContext();
      lastLoadedTokenRef.current = null;
      setSessionExpired(true);
      setSessionContext(null);
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }

    let mounted = true;
    const authInitTimeout = window.setTimeout(() => {
      if (mounted) {
        setLoading(false);
      }
    }, 5000);

    supabase.auth
      .getSession()
      .then(async ({ data }) => {
        window.clearTimeout(authInitTimeout);
        if (!mounted) return;
        const nextSession = data.session;
        activeUserIdRef.current = nextSession?.user.id ?? null;
        setSession(nextSession);

        if (!nextSession?.access_token) {
          clearStoredSessionContext();
          setSessionContext(null);
          setLoading(false);
          return;
        }

        const cachedCtx = readStoredSessionContext(nextSession.user.id);
        if (cachedCtx) {
          // Hydrate instantly from sessionStorage and refresh /me silently in background
          setSessionContext(cachedCtx);
          setContextError(null);
          setLoading(false);
          loadMe(nextSession.access_token, nextSession.user.id).catch(() => {
            // Handled via unauthorizedHandler or contextError state
          });
          return;
        }

        try {
          await loadMe(nextSession.access_token, nextSession.user.id);
        } catch {
          // Handled via unauthorizedHandler or contextError state
        } finally {
          if (mounted) setLoading(false);
        }
      })
      .catch(() => {
        window.clearTimeout(authInitTimeout);
        if (mounted) setLoading(false);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!mounted) return;
      // getSession() above already resolves the initial session; avoid duplicate /me call
      if (event === 'INITIAL_SESSION') return;

      activeUserIdRef.current = nextSession?.user.id ?? null;
      setSession(nextSession);

      if (!nextSession) {
        clearStoredSessionContext();
        lastLoadedTokenRef.current = null;
        setSessionContext(null);
        setContextError(null);
        return;
      }

      if (
        nextSession.access_token &&
        nextSession.access_token !== lastLoadedTokenRef.current
      ) {
        const cachedCtx = readStoredSessionContext(nextSession.user.id);
        if (cachedCtx) {
          setSessionContext((prev) => prev ?? cachedCtx);
        }
        loadMe(nextSession.access_token, nextSession.user.id).catch(() => {
          // Handled via unauthorizedHandler or contextError state
        });
      }
    });

    return () => {
      mounted = false;
      window.clearTimeout(authInitTimeout);
      subscription.unsubscribe();
    };
  }, [loadMe]);

  const role = getEffectiveRole(sessionContext);
  const permissions = sessionContext?.permissions ?? [];

  const checkRole = useCallback(
    (allowedRoles: readonly PlatformRole[]) => hasRole(sessionContext, allowedRoles),
    [sessionContext],
  );
  const checkPermission = useCallback(
    (permission: string) => hasPermission(sessionContext, permission),
    [sessionContext],
  );
  const checkAnyPermission = useCallback(
    (required: readonly string[]) => hasAnyPermission(sessionContext, required),
    [sessionContext],
  );
  const checkAllPermissions = useCallback(
    (required: readonly string[]) => hasAllPermissions(sessionContext, required),
    [sessionContext],
  );

  return (
    <AuthContext.Provider
      value={{
        session,
        sessionContext,
        loading,
        sessionExpired,
        contextError,
        role,
        permissions,
        hasRole: checkRole,
        hasPermission: checkPermission,
        hasAnyPermission: checkAnyPermission,
        hasAllPermissions: checkAllPermissions,
        canAccessOwnerPortal: canAccessOwnerPortal(sessionContext),
        canAccessAdminPortal: canAccessAdminPortal(sessionContext),
        clearSessionExpired,
        provisionAccount,
        becomeOwner,
        refreshSessionContext,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}

export function resolveHomeRoute(context: SessionContext | null): string {
  if (canAccessAdminPortal(context)) {
    return '/admin';
  }
  if (canAccessOwnerPortal(context)) {
    return '/owner';
  }
  return '/';
}
