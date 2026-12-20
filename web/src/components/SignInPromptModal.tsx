import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../features/identity/AuthContext';
import { Heart, Mail, X } from './icons';

const LAST_ACCOUNT_KEY = 'findstay:last-account:v1';
const OPEN_PROMPT_EVENT = 'findstay:open-signin-prompt';

export interface RememberedAccountHint {
  firstName: string;
  email: string;
}

export function rememberLastAccount(info: RememberedAccountHint): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const email = info.email.trim();
    if (!email) return;
    const firstName = info.firstName.trim() || email.split('@')[0] || 'Guest';
    window.localStorage.setItem(LAST_ACCOUNT_KEY, JSON.stringify({ firstName, email }));
  } catch {
    // Ignore storage errors
  }
}

export function readLastAccount(): RememberedAccountHint | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(LAST_ACCOUNT_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<RememberedAccountHint>;
      if (parsed && typeof parsed.email === 'string' && parsed.email.trim()) {
        return {
          firstName:
            typeof parsed.firstName === 'string' && parsed.firstName.trim()
              ? parsed.firstName.trim()
              : parsed.email.split('@')[0] || 'Guest',
          email: parsed.email.trim(),
        };
      }
    }

    const knownRaw = window.localStorage.getItem('findstay_known_accounts');
    if (knownRaw) {
      const list = JSON.parse(knownRaw) as Array<{ email?: string; displayName?: string }>;
      const first = Array.isArray(list) ? list[0] : null;
      if (first && typeof first.email === 'string' && first.email.trim()) {
        const name = (first.displayName ?? '').trim() || first.email.split('@')[0] || 'Guest';
        return {
          firstName: name.split(/\s+/)[0] || name,
          email: first.email.trim(),
        };
      }
    }
    return null;
  } catch {
    return null;
  }
}

export function clearLastAccount(): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.removeItem(LAST_ACCOUNT_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function maskEmailHint(email: string): string {
  const [local = '', domain = ''] = email.split('@');
  if (!domain) return email;
  if (local.length <= 2) {
    return `${local[0] ?? '*'}***@${domain}`;
  }
  return `${local[0]}***${local[local.length - 1]}@${domain}`;
}

export function openSignInPrompt(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(OPEN_PROMPT_EVENT));
}

/**
 * Centered sign-in / welcome-back modal shown over marketplace pages when an
 * unauthenticated visitor clicks a heart (wishlist) button.
 */
export const SignInPromptModal: React.FC = () => {
  const { session } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [remembered, setRemembered] = useState<RememberedAccountHint | null>(null);

  useEffect(() => {
    const onOpen = () => {
      setRemembered(readLastAccount());
      setOpen(true);
    };
    window.addEventListener(OPEN_PROMPT_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_PROMPT_EVENT, onOpen);
  }, []);

  useEffect(() => {
    if (session && open) {
      setOpen(false);
    }
  }, [open, session]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  if (!open || session) return null;

  const from = `${location.pathname}${location.search}`;
  const initial = (remembered?.firstName[0] ?? 'F').toUpperCase();

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="signin-prompt-title"
      onClick={() => setOpen(false)}
      className="fixed inset-0 z-top flex items-center justify-center bg-earth/45 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-sm rounded-3xl border border-border-subtle bg-surface-card p-6 text-center shadow-2xl sm:p-7"
      >
        <button
          type="button"
          onClick={() => setOpen(false)}
          aria-label="Close sign in prompt"
          className="absolute right-4 top-4 inline-flex h-8 w-8 items-center justify-center rounded-full text-earth/65 transition-colors hover:bg-surface-hover hover:text-earth"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>

        {remembered ? (
          <div className="flex flex-col items-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-status-success-bg font-ui text-heading-5 font-semibold text-status-success-fg">
              {initial}
            </div>

            <h2
              id="signin-prompt-title"
              className="mt-4 font-sans text-heading-5 font-semibold text-earth"
            >
              Welcome back, {remembered.firstName}
            </h2>

            <p className="mt-1.5 inline-flex items-center gap-1.5 text-caption text-earth/75">
              <Mail className="h-3.5 w-3.5 shrink-0 text-earth/60" aria-hidden="true" />
              <span>{maskEmailHint(remembered.email)}</span>
            </p>

            <p className="mt-6 text-micro text-earth/60">
              Sign in to save stays to your wishlists.
            </p>

            <button
              type="button"
              onClick={() => {
                setOpen(false);
                navigate('/auth/sign-in', {
                  state: { from, prefillEmail: remembered.email },
                });
              }}
              className="mt-3 inline-flex min-h-touch w-full items-center justify-center rounded-xl bg-terracotta-dark px-5 py-2.5 text-body-2 font-semibold text-on-brand shadow-sm transition-colors hover:bg-terracotta"
            >
              Log in
            </button>

            <button
              type="button"
              onClick={() => {
                clearLastAccount();
                setRemembered(null);
                setOpen(false);
                navigate('/auth/sign-in', { state: { from } });
              }}
              className="mt-3 text-caption font-semibold text-earth/75 transition-colors hover:text-earth hover:underline"
            >
              Not you?
            </button>
          </div>
        ) : (
          <div className="flex flex-col items-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-surface-muted text-terracotta-dark">
              <Heart className="h-6 w-6" weight="duotone" aria-hidden="true" />
            </div>

            <h2
              id="signin-prompt-title"
              className="mt-4 font-sans text-heading-5 font-semibold text-earth"
            >
              Log in to save stays
            </h2>

            <p className="mt-1.5 text-caption text-earth/70">
              Sign in or create a FindStay account to keep your favourite places in one list.
            </p>

            <button
              type="button"
              onClick={() => {
                setOpen(false);
                navigate('/auth/sign-in', { state: { from } });
              }}
              className="mt-5 inline-flex min-h-touch w-full items-center justify-center rounded-xl bg-terracotta-dark px-5 py-2.5 text-body-2 font-semibold text-on-brand shadow-sm transition-colors hover:bg-terracotta"
            >
              Log in
            </button>

            <button
              type="button"
              onClick={() => {
                setOpen(false);
                navigate('/auth/sign-up', { state: { from } });
              }}
              className="mt-3 text-caption font-semibold text-earth/75 transition-colors hover:text-earth hover:underline"
            >
              Create account
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
