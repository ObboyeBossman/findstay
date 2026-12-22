import React, { useId, useState } from 'react';
import { Link } from 'react-router-dom';
import { BrandMark } from '../../components/BrandMark';
import { ArrowLeft, Eye, EyeOff, Lock, ShieldCheck } from '../../components/icons';
import { InlineError } from '../../components/ui';
import { getSafeErrorMessage } from '../../lib/errorMessages';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../identity/AuthContext';
import { canAccessAdminPortal } from '../identity/permissions';

function formatRoleLabel(role: string | null): string {
  switch (role) {
    case 'OWNER':
      return 'Property Owner';
    case 'STAFF':
      return 'Property Staff';
    case 'GUEST':
      return 'Guest';
    case 'ADMIN':
      return 'Administrator';
    default:
      return 'Standard Account';
  }
}

/**
 * Dedicated Admin Sign-In screen (`SCR-17`) displayed at `/admin` whenever the
 * visitor is unauthenticated or signed in with a non-admin account.
 * Authenticates via Supabase Auth and verifies `ADMIN` role through `/api/v1/me`.
 */
export const AdminSignInPage: React.FC = () => {
  const { session, sessionContext, role, refreshSessionContext } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const emailId = useId();
  const passwordId = useId();

  const currentEmail = session?.user.email ?? sessionContext?.profile.email ?? null;
  const backHref = role === 'OWNER' || role === 'STAFF' ? '/owner' : '/';
  const backLabel = role === 'OWNER' || role === 'STAFF' ? 'Back to Owner Portal' : 'Back to FindStay';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !password) {
      setError('Enter both your admin email and password.');
      return;
    }

    if (!supabase) {
      setError('Authentication is not configured for this environment.');
      return;
    }

    setSubmitting(true);
    try {
      const { data, error: signInError } = await supabase.auth.signInWithPassword({
        email: trimmedEmail,
        password,
      });

      if (signInError || !data.session?.access_token) {
        setError(
          signInError
            ? getSafeErrorMessage(signInError, 'Invalid email or password. Please try again.')
            : 'Invalid email or password. Please try again.',
        );
        return;
      }

      const ctx = await refreshSessionContext(data.session.access_token);
      if (!canAccessAdminPortal(ctx)) {
        setError('This account does not have administrator access. Use a FindStay Admin account.');
        return;
      }
    } catch (err) {
      setError(getSafeErrorMessage(err, 'Unable to sign in right now. Please try again.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen w-full flex-col bg-canvas text-earth">
      <header className="flex h-topbar w-full items-center justify-between px-4 sm:px-6 lg:px-8">
        <BrandMark />
        <Link
          to={backHref}
          className="inline-flex items-center gap-1.5 rounded-full border border-border-subtle bg-surface-card px-3 py-1.5 text-caption font-medium text-earth transition-colors hover:bg-surface-hover"
        >
          <ArrowLeft className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{backLabel}</span>
        </Link>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-8 sm:px-6">
        <div className="w-full max-w-md rounded-3xl border border-border-subtle bg-surface-card p-6 shadow-md sm:p-8">
          <div className="mb-5 flex flex-col items-start gap-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border-subtle bg-surface-muted px-3 py-1 text-micro font-semibold text-earth">
              <ShieldCheck className="h-3.5 w-3.5 text-olive" weight="duotone" aria-hidden="true" />
              <span>Admin Portal</span>
            </span>
            <div>
              <h1 className="font-sans text-heading-5 font-semibold tracking-tight text-earth sm:text-heading-4">
                Admin sign in
              </h1>
              <p className="mt-1 text-caption text-earth/65">
                Sign in with a FindStay platform administrator account.
              </p>
            </div>
          </div>

          {currentEmail && role !== 'ADMIN' ? (
            <div className="mb-4 rounded-2xl border border-border-subtle bg-surface-muted/70 px-3.5 py-2.5 text-micro text-earth/80">
              Currently signed in as{' '}
              <span className="font-semibold text-earth">{currentEmail}</span> (
              {formatRoleLabel(role)}). Enter your Admin credentials below to switch.
            </div>
          ) : null}

          {error ? (
            <div className="mb-4">
              <InlineError id="admin-signin-error" message={error} />
            </div>
          ) : null}

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4" noValidate>
            <div>
              <label htmlFor={emailId} className="mb-1.5 block text-caption font-medium text-earth/80">
                Admin email
              </label>
              <input
                id={emailId}
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@findstay.gh"
                className="min-h-touch w-full rounded-xl border border-border-subtle bg-canvas px-3.5 py-2.5 text-body-2 text-earth placeholder:text-earth/45 focus:border-olive focus:outline-none focus:ring-2 focus:ring-olive/20"
              />
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label htmlFor={passwordId} className="block text-caption font-medium text-earth/80">
                  Password
                </label>
                <Link
                  to="/auth/forgot-password"
                  className="text-micro font-medium text-earth/65 hover:text-earth hover:underline"
                >
                  Forgot password?
                </Link>
              </div>
              <div className="relative">
                <input
                  id={passwordId}
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  className="min-h-touch w-full rounded-xl border border-border-subtle bg-canvas py-2.5 pl-3.5 pr-10 text-body-2 text-earth placeholder:text-earth/45 focus:border-olive focus:outline-none focus:ring-2 focus:ring-olive/20"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-earth/60 hover:bg-surface-hover hover:text-earth"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              aria-busy={submitting}
              className="inline-flex min-h-touch w-full items-center justify-center gap-2 rounded-full bg-earth px-5 py-2.5 text-caption font-semibold text-on-brand shadow-sm transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Lock className="h-4 w-4" aria-hidden="true" />
              <span>{submitting ? 'Signing in…' : 'Sign in to Admin Portal'}</span>
            </button>
          </form>
        </div>
      </main>
    </div>
  );
};
