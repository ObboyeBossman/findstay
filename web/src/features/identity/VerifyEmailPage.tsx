import { getSafeErrorMessage } from '../../lib/errorMessages';
import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, ChevronLeft, MailCheck } from '../../components/icons';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useToast } from '../../components/ui';
import { ApiClientError } from '../../lib/api';
import { supabase } from '../../lib/supabase';
import { resolveHomeRoute, useAuth } from './AuthContext';
import { AuthShell, useAuthPanelTransition } from './AuthShell';
import { canAccessAdminPortal, canAccessOwnerPortal } from './permissions';
import type { SessionContext } from './types';

const COOLDOWN_SECONDS = 60;

type VerifyLocationState = {
  email?: string;
  accountType?: 'GUEST' | 'OWNER';
};

export const VerifyEmailPage: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const { provisionAccount, refreshSessionContext, sessionContext } = useAuth();

  const locationState = (location.state as VerifyLocationState | null) ?? null;
  const stateEmail = locationState?.email ?? '';
  const stateAccountType = locationState?.accountType;

  const [email] = useState(stateEmail);
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', '']);
  const otpRefs = useRef<(HTMLInputElement | null)[]>([]);
  const otp = otpDigits.join('');
  const [verifying, setVerifying] = useState(false);
  const [viewState, setViewState] = useState<'otp' | 'success'>('otp');
  const [verificationError, setVerificationError] = useState<string | null>(null);
  const { panelDirection, panelExiting, transitionTo } = useAuthPanelTransition();
  const [provisionedContext, setProvisionedContext] = useState<SessionContext | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const [resending, setResending] = useState(false);

  const effectiveContext = provisionedContext ?? sessionContext;
  const destinationRoute = resolveHomeRoute(effectiveContext);
  const isOwnerAccount =
    canAccessOwnerPortal(effectiveContext) || stateAccountType === 'OWNER';
  const isAdminAccount = canAccessAdminPortal(effectiveContext);

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (otp.length !== 6 || verifying) return;
    setVerificationError(null);
    if (!supabase) {
      setVerificationError('Email verification is temporarily unavailable. Please try again later.');
      return;
    }
    if (!email) {
      setVerificationError('We could not find the email address for this code. Please go back and start again.');
      return;
    }

    setVerifying(true);
    try {
      let accessToken: string | undefined;
      const { data, error } = await supabase.auth.verifyOtp({
        email,
        token: otp,
        type: 'signup',
      });
      if (error) {
        setVerificationError(getSafeErrorMessage(error, 'That code could not be verified. Check it and try again.'));
        return;
      }
      accessToken = data.session?.access_token;
      if (!accessToken) {
        const { data: sessionData } = await supabase.auth.getSession();
        accessToken = sessionData.session?.access_token;
      }

      if (accessToken) {
        try {
          const ctx = await provisionAccount(accessToken);
          setProvisionedContext(ctx);
        } catch (apiErr) {
          if (apiErr instanceof ApiClientError && apiErr.status === 403) {
            showToast({
              variant: 'error',
              title: 'Account access restricted',
              message: getSafeErrorMessage(apiErr, 'Something went wrong. Please try again.') || 'Your account does not have access to FindStay.',
            });
            return;
          }
          try {
            const refreshed = await refreshSessionContext(accessToken);
            if (refreshed) {
              setProvisionedContext(refreshed);
            }
          } catch {
            // Fall back to location state / session context on navigation
          }
        }
      }

      transitionTo('forward', () => setViewState('success'));
    } catch (error) {
      setVerificationError(
        getSafeErrorMessage(error, 'We could not verify your code right now. Please try again.'),
      );
    } finally {
      setVerifying(false);
    }
  };

  const handleContinue = () => {
    navigate(destinationRoute, { replace: true });
  };

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((c) => (c > 0 ? c - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  const handleResend = async () => {
    if (resending || cooldown > 0) return;
    setVerificationError(null);
    if (!supabase) {
      setVerificationError('Email verification is temporarily unavailable. Please try again later.');
      return;
    }
    if (!email) {
      setVerificationError('We could not find the email address for this code. Please go back and start again.');
      return;
    }

    setResending(true);
    try {
      const callbackUrl =
        stateAccountType === 'OWNER'
          ? `${window.location.origin}/auth/callback?role=owner`
          : `${window.location.origin}/auth/callback`;
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email,
        options: {
          emailRedirectTo: callbackUrl,
        },
      });
      if (error) {
        showToast({ variant: 'error', title: 'Could not resend', message: getSafeErrorMessage(error, 'Something went wrong. Please try again.') });
      } else {
        showToast({ variant: 'success', title: 'Verification email sent' });
        setCooldown(COOLDOWN_SECONDS);
      }
    } catch (error) {
      setVerificationError(
        getSafeErrorMessage(error, 'Could not resend the verification code. Please try again.'),
      );
    } finally {
      setResending(false);
    }
  };

  if (viewState === 'success') {
    return (
      <AuthShell
        icon={<CheckCircle2 className="h-6 w-6 text-olive" aria-hidden="true" />}
        title="Account verified!"
        panelKey="verify-success"
        panelDirection={panelDirection}
        panelExiting={panelExiting}
        subtitle={
          isOwnerAccount
            ? 'Your email is confirmed and your owner workspace is ready. Explore FindStay or switch to the Owner Portal anytime.'
            : "Your email has been confirmed. You're all set to explore FindStay."
        }
      >
        <div className="mt-6 space-y-2.5">
          <button
            type="button"
            onClick={handleContinue}
            className="min-h-touch w-full rounded-full bg-status-info-fg px-6 py-3 text-body-2 font-semibold text-on-brand shadow-sm transition-colors hover:bg-status-info-fg/90"
          >
            Continue to home
          </button>

          {isOwnerAccount ? (
            <Link
              to="/owner"
              className="inline-flex min-h-touch w-full items-center justify-center rounded-full border border-border-subtle bg-surface-card px-6 py-3 text-body-2 font-medium text-earth transition-colors hover:bg-surface-hover"
            >
              Switch to owner
            </Link>
          ) : isAdminAccount ? (
            <Link
              to="/admin"
              className="inline-flex min-h-touch w-full items-center justify-center rounded-full border border-border-subtle bg-surface-card px-6 py-3 text-body-2 font-medium text-earth transition-colors hover:bg-surface-hover"
            >
              Open Admin Portal
            </Link>
          ) : null}
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      icon={<MailCheck className="h-5 w-5" aria-hidden="true" />}
      title="Code Verification"
      panelKey="verify-otp"
      panelDirection={panelDirection}
      panelExiting={panelExiting}
      subtitle={
        <>
          We have sent a code to{' '}
          <span className="font-semibold text-earth">{email || 'your email'}</span>
        </>
      }
    >
      <form onSubmit={handleVerifyOtp} className="mt-6 space-y-4">
        {verificationError ? (
          <p role="alert" className="text-left text-body-2 text-status-error-fg">
            {verificationError}
          </p>
        ) : null}

        <div className="grid grid-cols-6 gap-2">
          {otpDigits.map((digit, idx) => (
            <input
              key={idx}
              ref={(el) => {
                otpRefs.current[idx] = el;
              }}
              type="text"
              inputMode="numeric"
              autoComplete={idx === 0 ? 'one-time-code' : 'off'}
              aria-label={`Digit ${idx + 1}`}
              maxLength={1}
              value={digit}
              onChange={(e) => {
                const val = e.target.value.replace(/\D/g, '').slice(-1);
                const next = [...otpDigits];
                next[idx] = val;
                setOtpDigits(next);
                setVerificationError(null);
                if (val && idx < 5) {
                  otpRefs.current[idx + 1]?.focus();
                }
              }}
              onKeyDown={(e) => {
                if (e.key === 'Backspace' && !digit && idx > 0) {
                  otpRefs.current[idx - 1]?.focus();
                }
              }}
              onPaste={(e) => {
                const pasted = e.clipboardData
                  .getData('text')
                  .replace(/\D/g, '')
                  .slice(0, 6);
                if (!pasted) return;
                e.preventDefault();
                const next = ['', '', '', '', '', ''];
                for (let i = 0; i < pasted.length; i++) {
                  next[i] = pasted[i];
                }
                setOtpDigits(next);
                const focusIdx = Math.min(pasted.length, 5);
                otpRefs.current[focusIdx]?.focus();
              }}
              className="min-h-touch w-full rounded-xl border border-border-subtle/80 bg-surface-muted/85 text-center text-body-2 font-semibold text-earth focus:border-status-info-border focus:bg-surface-card focus:outline-none focus:ring-2 focus:ring-status-info-border/25"
            />
          ))}
        </div>

        <button
          type="submit"
          disabled={verifying || otp.length !== 6}
          aria-busy={verifying}
          className="min-h-touch w-full rounded-full bg-status-info-fg px-6 py-3 text-body-2 font-semibold text-on-brand shadow-sm transition-colors hover:bg-status-info-fg/90 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {verifying ? 'Verifying...' : 'Verify Account'}
        </button>
      </form>

      <p className="mt-6 text-body-2 text-earth/70">
        Didn&apos;t receive code?{' '}
        <button
          type="button"
          onClick={handleResend}
          disabled={resending || cooldown > 0 || !email}
          className="font-semibold text-earth hover:underline disabled:cursor-not-allowed disabled:opacity-50"
        >
          {cooldown > 0 ? `Resend (${cooldown}s)` : resending ? 'Sending...' : 'Resend'}
        </button>
      </p>

      <div className="mt-3">
        <Link
          to="/auth/sign-in"
          className="inline-flex min-h-touch w-full items-center justify-center gap-1.5 rounded-full border border-border-subtle text-body-2 font-medium text-earth/75 transition-colors hover:bg-surface-muted/70 hover:text-earth"
        >
          <ChevronLeft className="h-4 w-4" weight="regular" aria-hidden="true" />
          <span>Back</span>
        </Link>
      </div>
    </AuthShell>
  );
};
