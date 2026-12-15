import React, { useEffect, useRef, useState } from 'react';
import { At, ChevronLeft, Eye, EyeOff, KeyRound, Loader, LockKey } from '../../components/icons';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { InlineError, useToast } from '../../components/ui';
import { supabase } from '../../lib/supabase';
import { AuthInputRow, AuthShell, authInputClass, useAuthPanelTransition } from './AuthShell';
import { PasswordRequirements } from './PasswordRequirements';

const COOLDOWN_SECONDS = 60;

export const ForgotPasswordPage: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const locationState =
    (location.state as { email?: string; codeSent?: boolean } | null) ?? null;
  const initialEmail = locationState?.email ?? '';
  const initialCodeSent = Boolean(locationState?.codeSent && initialEmail);
  const [stage, setStage] = useState<1 | 2 | 3>(() => (initialCodeSent ? 2 : 1));
  const [email, setEmail] = useState(initialEmail);
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', '']);
  const otpRefs = useRef<(HTMLInputElement | null)[]>([]);
  const otp = otpDigits.join('');

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const { panelDirection, panelExiting, isTransitioning, transitionTo } = useAuthPanelTransition();
  const [cooldown, setCooldown] = useState(() => (initialCodeSent ? COOLDOWN_SECONDS : 0));
  const [errors, setErrors] = useState<{
    email?: string;
    password?: string;
    confirmPassword?: string;
  }>({});

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((c) => (c > 0 ? c - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  const passwordChecks = {
    length: password.length >= 8,
    caseMix: /[a-z]/.test(password) && /[A-Z]/.test(password),
    digit: /\d/.test(password),
  };
  const passwordValid =
    passwordChecks.length && passwordChecks.caseMix && passwordChecks.digit;

  const handleSendCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});
    const trimmed = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setErrors({ email: 'Please enter a valid email address.' });
      return;
    }
    setEmail(trimmed);
    setSubmitting(true);
    try {
      if (supabase) {
        const { error } = await supabase.auth.resetPasswordForEmail(trimmed);
        if (error) {
          setErrors({ email: error.message });
          return;
        }
      }
      setCooldown(COOLDOWN_SECONDS);
      transitionTo('forward', () => setStage(2));
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (otp.length !== 6 || submitting) return;
    setSubmitting(true);
    try {
      if (supabase && email) {
        const { error } = await supabase.auth.verifyOtp({
          email,
          token: otp,
          type: 'recovery',
        });
        if (error) {
          showToast({ variant: 'error', title: 'Invalid code', message: error.message });
          return;
        }
      }
      transitionTo('forward', () => setStage(3));
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});
    if (!passwordValid) {
      setErrors({
        password: 'Password must be at least 8 characters with upper/lowercase and a number.',
      });
      return;
    }
    if (password !== confirmPassword) {
      setErrors({ confirmPassword: 'Passwords do not match.' });
      return;
    }
    setSubmitting(true);
    try {
      if (supabase) {
        const { error } = await supabase.auth.updateUser({ password });
        if (error) {
          setErrors({ password: error.message });
          return;
        }
      }
      showToast({ variant: 'success', title: 'Password updated', message: 'You can now sign in.' });
      navigate('/auth/sign-in', { replace: true });
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    if (cooldown > 0 || !email) return;
    if (supabase) {
      await supabase.auth.resetPasswordForEmail(email);
    }
    showToast({ variant: 'success', title: 'Reset code sent' });
    setCooldown(COOLDOWN_SECONDS);
  };

  const heading =
    stage === 1
      ? 'Reset your password'
      : stage === 2
        ? 'Code Verification'
        : 'Create a new password';

  const subtitleNode =
    stage === 1 ? (
      'Enter your email address to receive a reset code.'
    ) : stage === 2 ? (
      <>
        We have sent a code to <span className="font-semibold text-earth">{email}</span>
      </>
    ) : (
      'Choose a strong password for your account.'
    );

  return (
    <AuthShell
      icon={<KeyRound className="h-5 w-5" aria-hidden="true" />}
      title={heading}
      subtitle={subtitleNode}
      panelKey={`forgot-${stage}`}
      panelDirection={panelDirection}
      panelExiting={panelExiting}
    >
      {stage === 1 ? (
        <form onSubmit={handleSendCode} noValidate className="mt-6 space-y-3.5 text-left">
          <div>
            <AuthInputRow icon={<At className="h-5 w-5 text-status-info-fg" weight="duotone" />}>
              <input
                id="forgot-email"
                type="email"
                inputMode="email"
                autoComplete="email"
                aria-label="Email address"
                placeholder="Email address"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                aria-invalid={errors.email ? 'true' : undefined}
                className={authInputClass({ hasError: Boolean(errors.email) })}
              />
            </AuthInputRow>
            <InlineError id="forgot-email-error" message={errors.email} />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex min-h-touch w-full items-center justify-center rounded-full bg-status-info-fg px-6 py-3 text-body-2 font-semibold text-on-brand shadow-sm transition-colors hover:bg-status-info-fg/90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting ? <Loader className="h-5 w-5 animate-spin" /> : 'Continue'}
          </button>

          <Link
            to="/auth/sign-in"
            className="inline-flex min-h-touch w-full items-center justify-center gap-1.5 rounded-full border border-border-subtle text-body-2 font-medium text-earth/75 transition-colors hover:bg-surface-muted/70 hover:text-earth"
          >
            <ChevronLeft className="h-4 w-4" weight="regular" aria-hidden="true" />
            <span>Back</span>
          </Link>
        </form>
      ) : null}

        {stage === 2 ? (
          <>
            <form onSubmit={handleVerifyCode} className="mt-6 space-y-4">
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
                      if (val && idx < 5) otpRefs.current[idx + 1]?.focus();
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Backspace' && !digit && idx > 0) {
                        otpRefs.current[idx - 1]?.focus();
                      }
                    }}
                    onPaste={(e) => {
                      const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
                      if (!pasted) return;
                      e.preventDefault();
                      const next = ['', '', '', '', '', ''];
                      for (let i = 0; i < pasted.length; i++) next[i] = pasted[i];
                      setOtpDigits(next);
                      otpRefs.current[Math.min(pasted.length, 5)]?.focus();
                    }}
                    className="min-h-touch w-full rounded-xl border border-border-subtle/80 bg-surface-muted/85 text-center text-body-2 font-semibold text-earth focus:border-status-info-border focus:bg-surface-card focus:outline-none focus:ring-2 focus:ring-status-info-border/25"
                  />
                ))}
              </div>

              <button
                type="submit"
                disabled={submitting || otp.length !== 6}
                className="inline-flex min-h-touch w-full items-center justify-center rounded-full bg-status-info-fg px-6 py-3 text-body-2 font-semibold text-on-brand shadow-sm transition-colors hover:bg-status-info-fg/90 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {submitting ? 'Verifying...' : 'Verify Code'}
              </button>
            </form>

            <p className="mt-6 text-body-2 text-earth/70">
              Didn&apos;t receive code?{' '}
              <button
                type="button"
                onClick={handleResend}
                disabled={cooldown > 0}
                className="font-semibold text-earth hover:underline disabled:cursor-not-allowed disabled:opacity-50"
              >
                {cooldown > 0 ? `Resend (${cooldown}s)` : 'Resend'}
              </button>
            </p>

            <div className="mt-3">
              <button
                type="button"
                disabled={isTransitioning}
                onClick={() => {
                  if (initialCodeSent) {
                    navigate('/auth/sign-in');
                  } else {
                    transitionTo('backward', () => setStage(1));
                  }
                }}
                className="inline-flex min-h-touch w-full items-center justify-center gap-1.5 rounded-full border border-border-subtle text-body-2 font-medium text-earth/75 transition-colors hover:bg-surface-muted/70 hover:text-earth"
              >
                <ChevronLeft className="h-4 w-4" weight="regular" aria-hidden="true" />
                <span>Back</span>
              </button>
            </div>
          </>
        ) : null}

        {stage === 3 ? (
          <form onSubmit={handleResetPassword} noValidate className="mt-6 space-y-3.5 text-left">
            <div>
              <AuthInputRow
                icon={<LockKey className="h-5 w-5 text-status-info-fg" weight="duotone" />}
                trailing={
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-1.5 top-1/2 inline-flex min-h-touch min-w-touch -translate-y-1/2 items-center justify-center rounded-lg text-earth/55 hover:text-status-info-fg"
                  >
                    {showPassword ? (
                      <EyeOff className="h-5 w-5" weight="regular" />
                    ) : (
                      <Eye className="h-5 w-5" weight="regular" />
                    )}
                  </button>
                }
              >
                <input
                  id="forgot-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  aria-label="New password"
                  placeholder="Enter a strong password"
                  required
                  disabled={submitting}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  aria-invalid={errors.password ? 'true' : undefined}
                  aria-describedby="forgot-password-requirements"
                  className={authInputClass({
                    hasError: Boolean(errors.password),
                    hasTrailing: true,
                  })}
                />
              </AuthInputRow>
              <InlineError id="forgot-password-error" message={errors.password} />
              <PasswordRequirements id="forgot-password-requirements" checks={passwordChecks} />

              <div className="mt-3">
                <AuthInputRow icon={<LockKey className="h-5 w-5 text-status-info-fg" weight="duotone" />}>
                  <input
                    id="forgot-confirm-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    aria-label="Confirm new password"
                    placeholder="Confirm your password"
                    required
                    disabled={submitting}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    aria-invalid={errors.confirmPassword ? 'true' : undefined}
                    className={authInputClass({
                      hasError: Boolean(errors.confirmPassword),
                    })}
                  />
                </AuthInputRow>
                <InlineError
                  id="forgot-confirm-password-error"
                  message={errors.confirmPassword}
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex min-h-touch w-full items-center justify-center rounded-full bg-status-info-fg px-6 py-3 text-body-2 font-semibold text-on-brand shadow-sm transition-colors hover:bg-status-info-fg/90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? <Loader className="h-5 w-5 animate-spin" /> : 'Reset password'}
            </button>

            <button
              type="button"
              disabled={isTransitioning}
              onClick={() => transitionTo('backward', () => setStage(2))}
              className="inline-flex min-h-touch w-full items-center justify-center gap-1.5 rounded-full border border-border-subtle text-body-2 font-medium text-earth/75 transition-colors hover:bg-surface-muted/70 hover:text-earth"
            >
              <ChevronLeft className="h-4 w-4" weight="regular" aria-hidden="true" />
              <span>Back</span>
            </button>
          </form>
        ) : null}
    </AuthShell>
  );
};
