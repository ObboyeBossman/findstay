import { getSafeErrorMessage } from '../../lib/errorMessages';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  Eye,
  EyeOff,
  Loader,
  Lock,
  Mail,
  MailCheck,
  Phone,
  User,
  X,
} from '../../components/icons';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { type FindStayRoleChoice, RoleSelectModal } from '../../components/RoleSelectModal';
import { InlineError, useToast } from '../../components/ui';
import { ApiClientError, apiFetch } from '../../lib/api';
import { supabase, TURNSTILE_SITE_KEY } from '../../lib/supabase';
import { resolveHomeRoute, useAuth } from './AuthContext';
import {
  AuthDottedDivider,
  AuthInputRow,
  AuthShell,
  GoogleProviderTile,
  authInputClass,
  useAuthPanelTransition,
} from './AuthShell';
import { startGoogleOAuth, useGoogleOAuthAvailability } from './googleOAuth';
import { PasswordRequirements } from './PasswordRequirements';
import { canAccessAdminPortal, canAccessOwnerPortal } from './permissions';
import { TurnstileWidget } from './TurnstileWidget';

type Props = {
  defaultIntent?: 'sign-in' | 'sign-up';
};

type AuthStep = 'choose-account' | 'email' | 'no-account' | 'sign-in' | 'sign-up';

type KnownAccount = {
  email: string;
  displayName: string;
};

type LookupResponse = {
  exists: boolean;
  displayName: string | null;
};

const KNOWN_ACCOUNTS_KEY = 'findstay_known_accounts';

function loadKnownAccounts(): KnownAccount[] {
  try {
    const raw = window.localStorage.getItem(KNOWN_ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is KnownAccount =>
        typeof item === 'object' &&
        item !== null &&
        typeof (item as KnownAccount).email === 'string' &&
        typeof (item as KnownAccount).displayName === 'string',
    );
  } catch {
    return [];
  }
}

function saveKnownAccount(account: KnownAccount): KnownAccount[] {
  const existing = loadKnownAccounts().filter(
    (a) => a.email.toLowerCase() !== account.email.toLowerCase(),
  );
  const next = [account, ...existing].slice(0, 3);
  try {
    window.localStorage.setItem(KNOWN_ACCOUNTS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}

function removeKnownAccount(emailToRemove: string): KnownAccount[] {
  const next = loadKnownAccounts().filter(
    (a) => a.email.toLowerCase() !== emailToRemove.toLowerCase(),
  );
  try {
    window.localStorage.setItem(KNOWN_ACCOUNTS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}

function getInitials(nameOrEmail: string): string {
  const parts = nameOrEmail.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return nameOrEmail.slice(0, 2).toUpperCase();
}

function normalizeGhanaPhone(raw: string): string | null {
  const cleaned = raw.replace(/\s+/g, '');
  if (!cleaned) return null;
  if (/^\+233\d{9}$/.test(cleaned)) return cleaned;
  if (/^0\d{9}$/.test(cleaned)) return `+233${cleaned.slice(1)}`;
  return null;
}

type BannerState =
  | { kind: 'error'; message: string }
  | { kind: 'unverified'; email: string }
  | { kind: 'suspended'; message: string };

export const AuthFlowPage: React.FC<Props> = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { showToast } = useToast();
  const { available: googleOAuthAvailable } = useGoogleOAuthAvailability();
  const {
    session,
    loading: authLoading,
    becomeOwner,
    provisionAccount,
    refreshSessionContext,
    sessionExpired,
    clearSessionExpired,
    signOut,
  } = useAuth();

  const roleParam = (searchParams.get('role') ?? searchParams.get('portal') ?? '')
    .trim()
    .toLowerCase();
  const [selectedRole, setSelectedRole] = useState<'GUEST' | 'OWNER'>(() =>
    roleParam === 'owner' ? 'OWNER' : 'GUEST',
  );
  const accountType: 'GUEST' | 'OWNER' = selectedRole;

  const redirectParam = searchParams.get('redirect');
  const safeRedirect =
    redirectParam && redirectParam.startsWith('/') && !redirectParam.startsWith('//')
      ? redirectParam
      : null;
  const emailParam = (searchParams.get('email') ?? '').trim().toLowerCase();
  const isStaffInvite =
    roleParam === 'staff' || Boolean(safeRedirect?.startsWith('/owner/invitations/'));

  const [knownAccounts, setKnownAccounts] = useState<KnownAccount[]>(() =>
    loadKnownAccounts(),
  );
  const [matchedAccount, setMatchedAccount] = useState<KnownAccount | null>(null);
  const [step, setStep] = useState<AuthStep>(() => {
    if (sessionExpired) return 'sign-in';
    if (isStaffInvite && location.pathname.includes('/sign-up')) return 'sign-up';
    return 'email';
  });
  const [roleModalOpen, setRoleModalOpen] = useState(false);
  const [signUpStage, setSignUpStage] = useState<1 | 2 | 3 | 4>(1);
  const [entryMethod, setEntryMethod] = useState<'email' | 'phone'>('email');
  const [email, setEmail] = useState(() => emailParam);
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', '']);
  const otpRefs = useRef<(HTMLInputElement | null)[]>([]);
  const otp = otpDigits.join('');
  const [otpCooldown, setOtpCooldown] = useState(0);
  const [otpSentEmail, setOtpSentEmail] = useState<string | null>(null);
  const [verifiedToken, setVerifiedToken] = useState<string | null>(null);
  const [entryPhone, setEntryPhone] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const { panelDirection, panelExiting, isTransitioning, transitionTo } = useAuthPanelTransition();
  const [lookupLoading, setLookupLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [oauthLoading, setOauthLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [sendingReset, setSendingReset] = useState(false);
  const [banner, setBanner] = useState<BannerState | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (otpCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setOtpCooldown((c) => (c > 0 ? c - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [otpCooldown]);

  useEffect(() => {
    const state = location.state as { oauthError?: string } | null;
    if (state?.oauthError) {
      setBanner({ kind: 'error', message: state.oauthError });
      navigate(location.pathname + location.search, { replace: true, state: null });
    }
  }, [location.pathname, location.search, location.state, navigate]);

  const passwordChecks = useMemo(
    () => ({
      length: password.length >= 8,
      caseMix: /[A-Z]/.test(password) && /[a-z]/.test(password),
      digit: /\d/.test(password),
    }),
    [password],
  );
  const passwordValid =
    passwordChecks.length && passwordChecks.caseMix && passwordChecks.digit;

  const sendSignUpOtp = async (
    targetEmail: string,
    explicitRole: 'GUEST' | 'OWNER' = accountType,
  ): Promise<boolean> => {
    if (!supabase) {
      setBanner({
        kind: 'error',
        message: 'Account verification is temporarily unavailable. Please try again later.',
      });
      return false;
    }

    if (otpSentEmail === targetEmail && otpCooldown > 0) {
      return true;
    }

    const callbackUrl =
      explicitRole === 'OWNER'
        ? `${window.location.origin}/auth/callback?role=owner`
        : `${window.location.origin}/auth/callback`;

    try {
      const { error } = await supabase.auth.signInWithOtp({
        email: targetEmail,
        options: {
          shouldCreateUser: true,
          emailRedirectTo: callbackUrl,
          data: {
            role: explicitRole,
            account_type: explicitRole,
            portal: explicitRole === 'OWNER' ? 'owner' : 'guest',
          },
        },
      });

      if (error) {
        setBanner({
          kind: 'error',
          message: getSafeErrorMessage(error, 'Could not send your verification code. Please try again.'),
        });
        return false;
      }

      setOtpDigits(['', '', '', '', '', '']);
      setOtpSentEmail(targetEmail);
      setOtpCooldown(60);
      setVerifiedToken(null);
      showToast({
        variant: 'success',
        title: 'Verification code sent',
        message: `Enter the 6-digit code sent to ${targetEmail}.`,
      });
      return true;
    } catch (error) {
      setBanner({
        kind: 'error',
        message: getSafeErrorMessage(error, 'Could not send your verification code. Please try again.'),
      });
      return false;
    }
  };

  const handleContinueEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);

    if (entryMethod === 'phone') {
      const digits = entryPhone.replace(/\D/g, '');
      if (!/^0\d{9}$/.test(digits)) {
        setFieldErrors({
          phone: 'Please enter a valid 10-digit Ghana phone number (e.g. 024 000 0000).',
        });
        return;
      }
      setFieldErrors({});
      setPhone(entryPhone);
      showToast({
        variant: 'info',
        title: 'Continue with email',
        message: 'SMS sign-in is not available yet. Please continue with your email address.',
      });
      return;
    }

    const trimmedEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setFieldErrors({ email: 'Please enter a valid email address.' });
      return;
    }

    setEmail(trimmedEmail);
    setFieldErrors({});
    setLookupLoading(true);

    const minDelay = new Promise<void>((resolve) => {
      window.setTimeout(resolve, 350);
    });

    try {
      const [result] = await Promise.all([
        apiFetch<LookupResponse>('/auth/lookup', {
          method: 'POST',
          body: JSON.stringify({ email: trimmedEmail }),
        }),
        minDelay,
      ]);

      if (result.exists) {
        const displayName =
          result.displayName?.trim() || trimmedEmail.split('@')[0] || trimmedEmail;
        setMatchedAccount({ email: trimmedEmail, displayName });
        transitionTo('forward', () => setStep('sign-in'));
      } else if (isStaffInvite) {
        setMatchedAccount(null);
        const sent = await sendSignUpOtp(trimmedEmail, 'GUEST');
        if (sent) {
          transitionTo('forward', () => {
            setSignUpStage(2);
            setStep('sign-up');
          });
        }
      } else {
        setMatchedAccount(null);
        transitionTo('forward', () => setStep('no-account'));
      }
    } catch {
      await minDelay;
      setBanner({
        kind: 'error',
        message: 'Unable to check your account right now. Please try again.',
      });
    } finally {
      setLookupLoading(false);
    }
  };

  const handleRoleChoiceContinue = async (choice: FindStayRoleChoice) => {
    const nextRole: 'GUEST' | 'OWNER' = choice === 'host' ? 'OWNER' : 'GUEST';
    setSelectedRole(nextRole);
    setRoleModalOpen(false);
    setBanner(null);

    const trimmedEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      transitionTo('backward', () => setStep('email'));
      return;
    }

    setLookupLoading(true);
    try {
      const sent = await sendSignUpOtp(trimmedEmail, nextRole);
      if (sent) {
        transitionTo('forward', () => {
          setSignUpStage(2);
          setStep('sign-up');
        });
      }
    } finally {
      setLookupLoading(false);
    }
  };

  const handleGoogleAuth = async () => {
    setBanner(null);
    setOauthLoading(true);
    const result = await startGoogleOAuth({
      roleIntent: accountType === 'OWNER' ? 'owner' : 'guest',
    });
    if (!result.ok) {
      setOauthLoading(false);
      setBanner({ kind: 'error', message: result.userMessage });
    }
  };

  const handleForgotPassword = async () => {
    if (sendingReset || submitting) return;
    const trimmedEmail = email.trim().toLowerCase();
    setBanner(null);

    if (!supabase) {
      setBanner({
        kind: 'error',
        message: 'Password recovery is temporarily unavailable. Please try again later.',
      });
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      navigate('/auth/forgot-password', { state: { email: trimmedEmail } });
      return;
    }

    setSendingReset(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(trimmedEmail);
      if (error) {
        setBanner({ kind: 'error', message: getSafeErrorMessage(error, 'Something went wrong. Please try again.') });
        return;
      }
      showToast({
        variant: 'success',
        title: 'Verification code sent',
        message: `Check ${trimmedEmail} for your 6-digit reset code.`,
      });
      navigate('/auth/forgot-password', {
        state: { email: trimmedEmail, codeSent: true },
      });
    } catch (error) {
      setBanner({
        kind: 'error',
        message: getSafeErrorMessage(error, 'Could not send a password reset code. Please try again.'),
      });
    } finally {
      setSendingReset(false);
    }
  };

  const handleResendVerification = async (targetEmail: string) => {
    if (!supabase || resending) return;
    setResending(true);
    try {
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email: targetEmail,
        options: {
          emailRedirectTo: `${window.location.origin}/auth/callback`,
        },
      });
      if (error) {
        showToast({ variant: 'error', title: 'Could not resend', message: getSafeErrorMessage(error, 'Something went wrong. Please try again.') });
      } else {
        showToast({
          variant: 'success',
          title: 'Verification email sent',
          message: `Check ${targetEmail} for your confirmation link.`,
        });
      }
    } catch (error) {
      showToast({
        variant: 'error',
        title: 'Could not resend',
        message: getSafeErrorMessage(error, 'Could not resend the verification email. Please try again.'),
      });
    } finally {
      setResending(false);
    }
  };

  const validateCredentials = (mode: 'sign-in' | 'sign-up'): boolean => {
    const errors: Record<string, string> = {};
    const trimmedEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      errors.email = 'Please enter a valid email address.';
    }
    if (mode === 'sign-up') {
      const trimmedName = fullName.trim();
      if (trimmedName.length < 2 || trimmedName.length > 100) {
        errors.fullName = 'Please enter your full name (2–100 characters).';
      }
      if (phone.trim() && !normalizeGhanaPhone(phone)) {
        errors.phone = 'Use a Ghana number like +233241234567 or 0241234567.';
      }
      if (!passwordValid) {
        errors.password = 'Password must meet all requirements below.';
      }
      if (!acceptedTerms) {
        errors.terms =
          'You must agree to the privacy notice and terms to create an account.';
      }
    } else if (!password) {
      errors.password = 'Please enter your password.';
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSignInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);
    clearSessionExpired();

    if (!validateCredentials('sign-in')) return;

    if (!supabase) {
      setBanner({
        kind: 'error',
        message: 'Sign-in is temporarily unavailable. Please try again later.',
      });
      return;
    }

    if (!turnstileToken) {
      setBanner({
        kind: 'error',
        message: 'Please complete the verification check before continuing.',
      });
      return;
    }

    setSubmitting(true);
    try {
      const normalizedEmail = email.trim().toLowerCase();
      const { data, error } = await supabase.auth.signInWithPassword({
        email: normalizedEmail,
        password,
        options: {
          captchaToken: TURNSTILE_SITE_KEY ? turnstileToken : undefined,
        },
      });

      if (error) {
        const safeMessage = getSafeErrorMessage(error, 'Something went wrong. Please try again.');
        if (
          error.code === 'email_not_confirmed' ||
          safeMessage.toLowerCase().includes('confirm your email')
        ) {
          setBanner({ kind: 'unverified', email: normalizedEmail });
        } else {
          setBanner({
            kind: 'error',
            message: 'Invalid email or password. Please try again.',
          });
        }
        return;
      }

      const token = data.session?.access_token;
      if (!token) {
        setBanner({
          kind: 'error',
          message: 'Sign-in did not return a session. Please try again.',
        });
        return;
      }

      let homeRoute = '/';
      let displayName = normalizedEmail.split('@')[0] || normalizedEmail;
      try {
        const ctx = await refreshSessionContext(token);
        if (
          roleParam === 'owner' &&
          ctx &&
          !canAccessOwnerPortal(ctx) &&
          !canAccessAdminPortal(ctx)
        ) {
          homeRoute = '/become-owner';
        } else {
          homeRoute = resolveHomeRoute(ctx);
        }
        if (ctx?.profile.fullName) {
          displayName = ctx.profile.fullName;
        }
      } catch (apiErr) {
        if (apiErr instanceof ApiClientError && apiErr.status === 403) {
          throw apiErr;
        }
      }
      saveKnownAccount({ email: normalizedEmail, displayName });
      showToast({ variant: 'success', title: 'Signed in' });
      navigate(safeRedirect ?? homeRoute, { replace: true });
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 403) {
        await signOut();
        setBanner({
          kind: 'suspended',
          message:
            'This account has been suspended by an administrator. Please contact support.',
        });
      } else {
        setBanner({
          kind: 'error',
          message:
            getSafeErrorMessage(err, 'Unable to sign in. Please try again.'),
        });
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifySignUpOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);
    if (otp.length !== 6 || submitting) return;

    if (!supabase) {
      setBanner({
        kind: 'error',
        message: 'Account verification is temporarily unavailable. Please try again later.',
      });
      return;
    }

    setSubmitting(true);
    try {
      const normalizedEmail = email.trim().toLowerCase();
      const { data, error } = await supabase.auth.verifyOtp({
        email: normalizedEmail,
        token: otp,
        type: 'email',
      });
      if (error) {
        setBanner({ kind: 'error', message: getSafeErrorMessage(error, 'Something went wrong. Please try again.') });
        return;
      }

      let accessToken = data.session?.access_token;
      if (!accessToken) {
        const { data: sessionData } = await supabase.auth.getSession();
        accessToken = sessionData.session?.access_token;
      }
      if (!accessToken) {
        setBanner({
          kind: 'error',
          message: 'Verification succeeded, but no session was returned. Please try again.',
        });
        return;
      }

      try {
        await provisionAccount(accessToken);
      } catch (apiErr) {
        if (apiErr instanceof ApiClientError && apiErr.status === 403) {
          await signOut();
          setBanner({
            kind: 'suspended',
            message:
              'This account has been suspended by an administrator. Please contact support.',
          });
          return;
        }
        throw apiErr;
      }

      const isOwnerAccount = accountType === 'OWNER';
      setVerifiedToken(accessToken);
      showToast({
        variant: 'success',
        title: 'Email verified',
        message: isOwnerAccount
          ? 'Add your details and password to complete your account.'
          : 'Set a password to finish creating your account.',
      });
      transitionTo('forward', () => setSignUpStage(isOwnerAccount ? 3 : 4));
    } catch (err) {
      setBanner({
        kind: 'error',
        message:
          getSafeErrorMessage(err, 'Unable to verify your code right now. Please try again.'),
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendSignUpOtp = async () => {
    if (otpCooldown > 0 || resending) return;
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail) return;
    setResending(true);
    setBanner(null);
    try {
      await sendSignUpOtp(normalizedEmail);
    } finally {
      setResending(false);
    }
  };

  const handleCompleteAccountSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);

    const isOwnerAccount = accountType === 'OWNER';
    const errors: Record<string, string> = {};
    const trimmedName = fullName.trim();
    if (isOwnerAccount && (trimmedName.length < 2 || trimmedName.length > 100)) {
      errors.fullName = 'Please enter your full name (2–100 characters).';
    }
    if (isOwnerAccount && phone.trim() && !normalizeGhanaPhone(phone)) {
      errors.phone = 'Use a Ghana number like +233241234567 or 0241234567.';
    }
    if (!passwordValid) {
      errors.password = 'Password must meet all requirements.';
    }
    if (password !== confirmPassword) {
      errors.confirmPassword = 'Passwords do not match.';
    }
    if (!acceptedTerms) {
      errors.terms =
        'You must agree to the privacy notice and terms to complete your account.';
    }
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    if (!supabase) {
      setBanner({
        kind: 'error',
        message: 'Account setup is temporarily unavailable. Please try again later.',
      });
      return;
    }

    if (!turnstileToken) {
      setBanner({
        kind: 'error',
        message: 'Please complete the verification check before continuing.',
      });
      return;
    }

    setSubmitting(true);
    try {
      const normalizedEmail = email.trim().toLowerCase();
      const normalizedPhone = isOwnerAccount ? normalizeGhanaPhone(phone) : null;
      const resolvedDisplayName =
        trimmedName || normalizedEmail.split('@')[0] || normalizedEmail;

      const { error: updateErr } = await supabase.auth.updateUser({
        password,
        data: {
          ...(trimmedName ? { full_name: trimmedName } : {}),
          role: accountType,
          account_type: accountType,
          portal: isOwnerAccount ? 'owner' : 'guest',
          ...(normalizedPhone ? { phone: normalizedPhone } : {}),
        },
      });
      if (updateErr) {
        setBanner({ kind: 'error', message: getSafeErrorMessage(updateErr, 'Something went wrong. Please try again.') });
        return;
      }

      let accessToken = verifiedToken ?? session?.access_token;
      if (!accessToken) {
        const { data: sessionData } = await supabase.auth.getSession();
        accessToken = sessionData.session?.access_token;
      }

      let homeRoute = isOwnerAccount ? '/owner' : '/';
      if (accessToken) {
        try {
          if (trimmedName || normalizedPhone) {
            await apiFetch('/me', {
              method: 'PATCH',
              accessToken,
              body: JSON.stringify({
                ...(trimmedName ? { fullName: trimmedName } : {}),
                ...(normalizedPhone ? { phone: normalizedPhone } : {}),
              }),
            });
          }
          let ctx = await refreshSessionContext(accessToken);
          if (
            isOwnerAccount &&
            ctx &&
            !canAccessOwnerPortal(ctx) &&
            !canAccessAdminPortal(ctx)
          ) {
            ctx = await becomeOwner(accessToken);
          }
          if (
            isOwnerAccount &&
            canAccessOwnerPortal(ctx) &&
            (trimmedName || normalizedPhone)
          ) {
            await apiFetch('/owner/org', {
              method: 'PATCH',
              accessToken,
              body: JSON.stringify({
                ...(trimmedName
                  ? {
                      name: trimmedName.slice(0, 120),
                      displayName: trimmedName.slice(0, 80),
                    }
                  : {}),
                ...(normalizedPhone ? { contactPhone: normalizedPhone } : {}),
              }),
            });
            ctx = await refreshSessionContext(accessToken);
          }
          homeRoute =
            isOwnerAccount && canAccessOwnerPortal(ctx)
              ? '/owner'
              : resolveHomeRoute(ctx);
        } catch (apiErr) {
          if (apiErr instanceof ApiClientError && apiErr.status === 403) {
            await signOut();
            setBanner({
              kind: 'suspended',
              message:
                'This account has been suspended by an administrator. Please contact support.',
            });
            return;
          }
        }
      }

      saveKnownAccount({ email: normalizedEmail, displayName: resolvedDisplayName });
      showToast({ variant: 'success', title: 'Welcome to FindStay!' });
      const postSignUpDestination =
        safeRedirect && safeRedirect.startsWith('/owner/invitations/')
          ? `${safeRedirect}${safeRedirect.includes('?') ? '&' : '?'}autoAccept=1`
          : safeRedirect ?? homeRoute;
      navigate(postSignUpDestination, { replace: true });
    } catch (err) {
      setBanner({
        kind: 'error',
        message:
          getSafeErrorMessage(err, 'Could not save your details. Please try again.'),
      });
    } finally {
      setSubmitting(false);
    }
  };

  const heading =
    step === 'choose-account'
      ? 'Welcome back'
      : step === 'no-account'
        ? 'No account found'
        : step === 'sign-in'
          ? matchedAccount
            ? 'Enter your password'
            : 'Welcome to FindStay'
          : step === 'sign-up'
            ? signUpStage === 2
              ? 'Verify your email'
              : signUpStage === 3
                ? 'Add your details'
                : signUpStage === 4
                  ? 'Set your password'
                  : isStaffInvite
                    ? 'Create your staff account'
                    : accountType === 'OWNER'
                      ? 'List your property'
                      : 'Create your account'
            : accountType === 'OWNER'
              ? 'Owner Sign In'
              : 'Welcome to FindStay';

  const subtitle =
    step === 'choose-account'
      ? 'Choose an account to continue to FindStay'
      : step === 'no-account'
        ? 'There is no FindStay account for this email yet. Create an account to continue.'
        : step === 'sign-in'
          ? matchedAccount
            ? 'We found an existing account for this email.'
            : 'Enter your email and password to sign in.'
          : step === 'sign-up'
            ? signUpStage === 1
              ? isStaffInvite
                ? 'Confirm your invited email address to create your Staff account.'
                : accountType === 'OWNER'
                  ? 'Create your Property Owner account to manage your stays.'
                  : 'Enter your email address to get started.'
              : signUpStage === 2
                ? `Enter the 6-digit verification code sent to ${email}.`
                : signUpStage === 3
                  ? 'Enter your name and phone number to complete your profile.'
                  : 'Create a strong password and agree to continue to FindStay.'
            : roleParam === 'owner'
              ? 'Continue as a Property Owner to list and manage stays.'
              : 'Enter your email address to log in or create an account.';

  const emailStepBusy = lookupLoading || oauthLoading || isTransitioning;
  const emailPrimaryLoading = lookupLoading;

  const legalNoticeFooter = (
    <p className="text-caption leading-relaxed text-earth/65">
      By continuing, you agree with Findstay{' '}
      <span className="font-medium text-status-info-fg">terms of service</span> and{' '}
      <Link
        to="/privacy"
        className="font-medium text-status-info-fg underline-offset-2 hover:underline"
      >
        privacy
      </Link>
    </p>
  );

  return (
    <AuthShell
      icon={
        step === 'sign-up' && signUpStage === 2 ? (
          <MailCheck className="h-6 w-6 text-status-info-fg" weight="duotone" aria-hidden="true" />
        ) : undefined
      }
      title={heading}
      subtitle={subtitle}
      panelKey={`${step}-${signUpStage}`}
      panelDirection={panelDirection}
      panelExiting={panelExiting}
      belowCard={step !== 'sign-up' || signUpStage === 1 ? legalNoticeFooter : undefined}
    >

        {sessionExpired ? (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-status-warning-border bg-status-warning-bg px-4 py-3 text-left text-body-2 text-status-warning-fg"
          >
            Your session has expired for your security. Please sign in again to continue.
          </div>
        ) : null}

        {banner?.kind === 'error' || banner?.kind === 'suspended' ? (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-status-error-border bg-status-error-bg px-4 py-3 text-left text-body-2 text-status-error-fg"
          >
            {banner.message}
          </div>
        ) : null}

        {banner?.kind === 'unverified' ? (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-status-warning-border bg-status-warning-bg px-4 py-3 text-left text-body-2 text-status-warning-fg"
          >
            <p>Your email has not been verified yet. Check your inbox to activate your account.</p>
            <button
              type="button"
              onClick={() => handleResendVerification(banner.email)}
              disabled={resending}
              className="mt-2 font-semibold underline hover:opacity-80 disabled:opacity-50"
            >
              {resending ? 'Sending...' : 'Resend verification email'}
            </button>
          </div>
        ) : null}

        {step === 'no-account' ? (
          <div className="mt-6 space-y-3.5 text-left">
            <div className="flex items-center justify-center gap-2 rounded-full border border-status-info-border/45 bg-status-info-bg/45 px-4 py-3 text-body-2">
              <Mail className="h-5 w-5 shrink-0 text-status-info-fg" weight="fill" aria-hidden="true" />
              <span className="truncate font-medium text-earth">{email}</span>
            </div>

            <button
              type="button"
              disabled={lookupLoading || isTransitioning}
              aria-busy={lookupLoading}
              onClick={() => {
                setBanner(null);
                setRoleModalOpen(true);
              }}
              className="inline-flex min-h-touch w-full items-center justify-center rounded-full bg-status-info-fg px-6 py-3 text-body-2 font-semibold text-on-brand shadow-sm transition-colors hover:bg-status-info-fg/90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {lookupLoading ? (
                <Loader className="h-5 w-5 animate-spin" aria-label="Preparing account" />
              ) : (
                'Create account'
              )}
            </button>

            <button
              type="button"
              disabled={lookupLoading || isTransitioning}
              onClick={() => {
                transitionTo('backward', () => {
                  setBanner(null);
                  setFieldErrors({});
                  setSelectedRole(roleParam === 'owner' ? 'OWNER' : 'GUEST');
                  setStep('email');
                });
              }}
              className="inline-flex min-h-touch w-full items-center justify-center gap-1.5 rounded-full border border-border-subtle bg-surface-card px-6 py-3 text-body-2 font-medium text-earth transition-colors hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-50"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              <span>Use a different email</span>
            </button>
          </div>
        ) : null}

        {step === 'choose-account' ? (
          <div
            className={`mt-7 transition-opacity ${
              authLoading ? 'pointer-events-none opacity-50' : ''
            }`}
            aria-busy={authLoading}
          >
            <div className="space-y-2.5">
              {(matchedAccount ? [matchedAccount] : knownAccounts).map((account) => (
                <div
                  key={account.email}
                  className="flex items-center justify-between rounded-full border border-status-info-border/45 bg-status-info-bg/50 py-2 pl-2.5 pr-3 text-left shadow-sm transition-all hover:border-status-info-border hover:bg-status-info-bg"
                >
                  <button
                    type="button"
                    disabled={isTransitioning}
                    onClick={() => {
                      transitionTo('forward', () => {
                        setBanner(null);
                        setFieldErrors({});
                        setPassword('');
                        setEmail(account.email);
                        setStep('sign-in');
                      });
                    }}
                    className="flex min-w-0 flex-1 items-center gap-3 text-left"
                  >
                    <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-status-info-fg text-caption font-semibold text-on-brand">
                      {getInitials(account.displayName || account.email)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-body-2 font-semibold text-earth">
                        Continue as {account.displayName}
                      </span>
                      <span className="block truncate text-caption text-earth/70">
                        {account.email}
                      </span>
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={isTransitioning}
                    aria-label={`Remove ${account.email}`}
                    onClick={() => {
                      const next = removeKnownAccount(account.email);
                      if (next.length === 0 || matchedAccount?.email === account.email) {
                        transitionTo('backward', () => {
                          setKnownAccounts(next);
                          setMatchedAccount(null);
                          setEmail('');
                          setStep('email');
                        });
                      } else {
                        setKnownAccounts(next);
                      }
                    }}
                    className="ml-2 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-earth/55 transition-colors hover:bg-surface-card hover:text-status-error-fg"
                  >
                    <X className="h-4 w-4" weight="regular" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>

            <AuthDottedDivider label="OR" />

            <div className="space-y-3">
              <button
                type="button"
                disabled={isTransitioning}
                onClick={() => {
                  transitionTo('forward', () => {
                    setBanner(null);
                    setFieldErrors({});
                    setMatchedAccount(null);
                    setEmail('');
                    setStep('email');
                  });
                }}
                className="inline-flex min-h-touch w-full items-center justify-center gap-2 rounded-full border border-status-success-border/45 bg-status-success-bg/55 px-6 py-3 text-body-2 font-medium text-earth shadow-sm transition-all hover:border-status-success-border hover:bg-status-success-bg disabled:opacity-60"
              >
                <Mail className="h-5 w-5 text-status-success-fg" weight="fill" aria-hidden="true" />
                <span>Use another account</span>
              </button>

              <button
                type="button"
                disabled={isTransitioning}
                onClick={() => {
                  transitionTo('forward', () => {
                    setBanner(null);
                    setFieldErrors({});
                    setMatchedAccount(null);
                    setEmail('');
                    setSignUpStage(1);
                    setStep('sign-up');
                  });
                }}
                className="inline-flex min-h-touch w-full items-center justify-center rounded-full bg-status-info-fg px-6 py-3 text-body-2 font-semibold text-on-brand shadow-sm transition-colors hover:bg-status-info-fg/90 disabled:opacity-60"
              >
                Create account
              </button>
            </div>
          </div>
        ) : null}

        {step === 'email' ? (
          <div className="mt-7">
            <form onSubmit={handleContinueEmail} noValidate className="space-y-3.5 text-left">
              {entryMethod === 'email' ? (
                <div>
                  <label htmlFor="auth-email" className="sr-only">
                    Email address
                  </label>
                  <AuthInputRow icon={<Mail className="h-5 w-5 text-status-info-fg" weight="fill" />}>
                    <input
                      id="auth-email"
                      type="email"
                      inputMode="email"
                      autoComplete="email"
                      required
                      disabled={emailStepBusy}
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="Email address"
                      aria-invalid={fieldErrors.email ? 'true' : undefined}
                      className={authInputClass({ hasError: Boolean(fieldErrors.email) })}
                    />
                  </AuthInputRow>
                  <InlineError id="auth-email-error" message={fieldErrors.email} />
                </div>
              ) : (
                <div>
                  <label htmlFor="auth-phone" className="sr-only">
                    Phone number
                  </label>
                  <AuthInputRow icon={<Phone className="h-5 w-5 text-status-success-fg" weight="fill" />}>
                    <input
                      id="auth-phone"
                      type="tel"
                      inputMode="numeric"
                      autoComplete="tel"
                      maxLength={12}
                      required
                      disabled={emailStepBusy}
                      value={entryPhone}
                      onChange={(e) => {
                        const digits = e.target.value.replace(/\D/g, '').slice(0, 10);
                        const formatted =
                          digits.length <= 3
                            ? digits
                            : digits.length <= 6
                              ? `${digits.slice(0, 3)} ${digits.slice(3)}`
                              : `${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6)}`;
                        setEntryPhone(formatted);
                      }}
                      placeholder="024 000 0000"
                      aria-invalid={fieldErrors.phone ? 'true' : undefined}
                      className={authInputClass({ hasError: Boolean(fieldErrors.phone) })}
                    />
                  </AuthInputRow>
                  <InlineError id="auth-phone-error" message={fieldErrors.phone} />
                </div>
              )}

              <button
                type="submit"
                disabled={emailStepBusy}
                aria-busy={emailPrimaryLoading}
                className="inline-flex min-h-touch w-full items-center justify-center rounded-full bg-status-info-fg px-6 py-3 text-body-2 font-semibold text-on-brand shadow-sm transition-colors hover:bg-status-info-fg/90 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {emailPrimaryLoading ? (
                  <Loader
                    className="h-5 w-5 animate-spin"
                    aria-label="Checking account"
                  />
                ) : (
                  'Continue'
                )}
              </button>
            </form>

            <AuthDottedDivider label="Or continue with" dimmed={emailStepBusy} />

            <div className={`grid gap-3 ${googleOAuthAvailable ? 'grid-cols-2' : 'grid-cols-1'}`}>
              {googleOAuthAvailable ? (
                <GoogleProviderTile
                  onClick={handleGoogleAuth}
                  disabled={emailStepBusy}
                  loading={oauthLoading}
                />
              ) : null}

              <button
                type="button"
                disabled={emailStepBusy}
                onClick={() => {
                  setBanner(null);
                  setFieldErrors({});
                  setEmail('');
                  setEntryPhone('');
                  setEntryMethod((prev) => (prev === 'email' ? 'phone' : 'email'));
                }}
                aria-label={entryMethod === 'email' ? 'Continue with Phone' : 'Continue with Email'}
                className="inline-flex min-h-touch items-center justify-center gap-2 rounded-full border border-status-success-border/45 bg-status-success-bg/55 px-5 py-3 text-body-2 font-medium text-earth shadow-sm transition-all hover:border-status-success-border hover:bg-status-success-bg disabled:cursor-not-allowed disabled:opacity-50"
              >
                {entryMethod === 'email' ? (
                  <>
                    <Phone
                      className="h-5 w-5 text-status-success-fg"
                      weight="fill"
                      aria-hidden="true"
                    />
                    <span>Phone</span>
                  </>
                ) : (
                  <>
                    <Mail
                      className="h-5 w-5 text-status-info-fg"
                      weight="fill"
                      aria-hidden="true"
                    />
                    <span>Email</span>
                  </>
                )}
              </button>
            </div>
          </div>
        ) : null}

        {step === 'sign-in' ? (
          <form onSubmit={handleSignInSubmit} noValidate className="mt-6 space-y-3.5 text-left">
            {sessionExpired || !matchedAccount ? (
              <div>
                <label htmlFor="auth-email-edit" className="sr-only">
                  Email address
                </label>
                <AuthInputRow icon={<Mail className="h-5 w-5 text-status-info-fg" weight="fill" />}>
                  <input
                    id="auth-email-edit"
                    type="email"
                    inputMode="email"
                    autoComplete="username"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Email address"
                    aria-invalid={fieldErrors.email ? 'true' : undefined}
                    className={authInputClass({ hasError: Boolean(fieldErrors.email) })}
                  />
                </AuthInputRow>
                <InlineError id="auth-email-edit-error" message={fieldErrors.email} />
              </div>
            ) : (
              <div className="flex items-center justify-center gap-2 rounded-full border border-status-success-border/45 bg-status-success-bg/55 px-4 py-3 text-body-2">
                <CheckCircle2
                  className="h-5 w-5 shrink-0 text-status-success-fg"
                  weight="duotone"
                  aria-hidden="true"
                />
                <span className="truncate font-medium text-earth">{email}</span>
              </div>
            )}

            <div>
              <label htmlFor="signin-password" className="sr-only">
                Password
              </label>
              <AuthInputRow
                icon={<Lock className="h-5 w-5 text-status-info-fg" weight="fill" />}
                trailing={
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-1.5 top-1/2 inline-flex min-h-touch min-w-touch -translate-y-1/2 items-center justify-center rounded-lg text-earth/55 hover:text-status-info-fg"
                  >
                    {showPassword ? (
                      <EyeOff className="h-5 w-5" weight="fill" />
                    ) : (
                      <Eye className="h-5 w-5" weight="fill" />
                    )}
                  </button>
                }
              >
                <input
                  id="signin-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  autoFocus
                  required
                  disabled={submitting}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Password"
                  aria-invalid={fieldErrors.password ? 'true' : undefined}
                  className={authInputClass({
                    hasError: Boolean(fieldErrors.password),
                    hasTrailing: true,
                  })}
                />
              </AuthInputRow>
              <InlineError id="signin-password-error" message={fieldErrors.password} />

              <div className="mt-1.5 flex justify-end">
                <button
                  type="button"
                  disabled={submitting || sendingReset}
                  onClick={() => void handleForgotPassword()}
                  className="text-caption font-medium text-status-info-fg hover:underline disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {sendingReset ? 'Sending code...' : 'Forgot password?'}
                </button>
              </div>
            </div>

            <TurnstileWidget
              onVerify={setTurnstileToken}
              onExpire={() => setTurnstileToken(null)}
            />

            <button
              type="submit"
              disabled={submitting || sendingReset || !turnstileToken || !password}
              aria-busy={submitting}
              className="inline-flex min-h-touch w-full items-center justify-center rounded-full bg-status-info-fg px-6 py-3 text-body-2 font-semibold text-on-brand shadow-sm transition-colors hover:bg-status-info-fg/90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? (
                <Loader className="h-5 w-5 animate-spin" aria-label="Signing in" />
              ) : (
                'Continue'
              )}
            </button>

            <button
              type="button"
              disabled={submitting || sendingReset || isTransitioning}
              onClick={() => {
                if (!sessionExpired) {
                  transitionTo('backward', () => {
                    setBanner(null);
                    setFieldErrors({});
                    setPassword('');
                    setMatchedAccount(null);
                    clearSessionExpired();
                    setStep('email');
                  });
                } else {
                  setBanner(null);
                  setFieldErrors({});
                  setPassword('');
                  clearSessionExpired();
                  navigate('/');
                }
              }}
              className="inline-flex min-h-touch w-full items-center justify-center rounded-full border border-border-subtle bg-surface-card px-6 py-3 text-body-2 font-medium text-earth transition-colors hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-50"
            >
              <span>{!sessionExpired ? 'Use a different account' : 'Back to home'}</span>
            </button>
          </form>
        ) : null}

        {step === 'sign-up' ? (
          signUpStage === 2 ? (
            <div className="mt-6">
              <form onSubmit={handleVerifySignUpOtp} className="space-y-4">
                <div className="grid grid-cols-6 gap-2.5" aria-label="6-digit verification code">
                  {otpDigits.map((digit, idx) => (
                    <input
                      key={idx}
                      ref={(el) => {
                        otpRefs.current[idx] = el;
                      }}
                      type="text"
                      inputMode="numeric"
                      autoComplete={idx === 0 ? 'one-time-code' : 'off'}
                      maxLength={1}
                      value={digit}
                      aria-label={`Verification digit ${idx + 1}`}
                      onChange={(e) => {
                        const val = e.target.value.replace(/\D/g, '').slice(-1);
                        const next = [...otpDigits];
                        next[idx] = val;
                        setOtpDigits(next);
                        if (val && idx < 5) {
                          otpRefs.current[idx + 1]?.focus();
                        }
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Backspace' && !otpDigits[idx] && idx > 0) {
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
                  aria-busy={submitting}
                  className="inline-flex min-h-touch w-full items-center justify-center rounded-full bg-status-info-fg px-6 py-3 text-body-2 font-semibold text-on-brand shadow-sm transition-colors hover:bg-status-info-fg/90 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {submitting ? (
                    <Loader className="h-5 w-5 animate-spin" aria-label="Verifying code" />
                  ) : (
                    'Verify code'
                  )}
                </button>
              </form>

              <p className="mt-5 text-body-2 text-earth/70">
                Didn&apos;t receive code?{' '}
                <button
                  type="button"
                  onClick={() => void handleResendSignUpOtp()}
                  disabled={otpCooldown > 0 || resending}
                  className="font-semibold text-status-info-fg hover:underline disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {resending
                    ? 'Sending...'
                    : otpCooldown > 0
                      ? `Resend (${otpCooldown}s)`
                      : 'Resend'}
                </button>
              </p>

              <div className="mt-3">
                <button
                  type="button"
                  disabled={submitting || isTransitioning}
                  onClick={() => {
                    transitionTo('backward', () => {
                      setBanner(null);
                      setFieldErrors({});
                      setStep('no-account');
                    });
                  }}
                  className="inline-flex min-h-touch w-full items-center justify-center gap-1.5 rounded-full border border-border-subtle text-body-2 font-medium text-earth/75 transition-colors hover:bg-surface-muted/70 hover:text-earth disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <ChevronLeft className="h-4 w-4" weight="regular" aria-hidden="true" />
                  <span>Back</span>
                </button>
              </div>
            </div>
          ) : (
            <form
              onSubmit={(e) => {
                if (signUpStage === 1) {
                  e.preventDefault();
                  setBanner(null);
                  setFieldErrors({});
                  const trimmedEmail = email.trim().toLowerCase();
                  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
                    setFieldErrors({ email: 'Please enter a valid email address.' });
                    return;
                  }
                  setEmail(trimmedEmail);
                  setLookupLoading(true);
                  void (async () => {
                    try {
                      const result = await apiFetch<LookupResponse>('/auth/lookup', {
                        method: 'POST',
                        body: JSON.stringify({ email: trimmedEmail }),
                      });
                      if (result.exists) {
                        const displayName =
                          result.displayName?.trim() || trimmedEmail.split('@')[0] || trimmedEmail;
                        setMatchedAccount({ email: trimmedEmail, displayName });
                        transitionTo('forward', () => setStep('sign-in'));
                        return;
                      }
                      const sent = await sendSignUpOtp(trimmedEmail);
                      if (sent) {
                        transitionTo('forward', () => setSignUpStage(2));
                      }
                    } catch {
                      setBanner({
                        kind: 'error',
                        message: 'Unable to send your verification code right now. Please try again.',
                      });
                    } finally {
                      setLookupLoading(false);
                    }
                  })();
                  return;
                }

                if (signUpStage === 3) {
                  e.preventDefault();
                  setBanner(null);
                  const errors: Record<string, string> = {};
                  const trimmedName = fullName.trim();
                  if (trimmedName.length < 2 || trimmedName.length > 100) {
                    errors.fullName = 'Please enter your full name (2–100 characters).';
                  }
                  if (phone.trim() && !normalizeGhanaPhone(phone)) {
                    errors.phone = 'Use a Ghana number like +233241234567 or 0241234567.';
                  }
                  setFieldErrors(errors);
                  if (Object.keys(errors).length > 0) return;
                  transitionTo('forward', () => setSignUpStage(4));
                  return;
                }

                void handleCompleteAccountSetup(e);
              }}
              noValidate
              className="mt-6 space-y-4 text-left"
            >
              {signUpStage === 1 ? (
                <div className="space-y-4">
                  {accountType === 'OWNER' ? (
                    <p className="text-center text-micro text-earth/65">
                      Verify your Ghana Card &amp; property in the Owner Portal to publish.
                    </p>
                  ) : null}

                  <div>
                    <label htmlFor="signup-email" className="sr-only">
                      Email address
                    </label>
                    <AuthInputRow icon={<Mail className="h-5 w-5 text-status-info-fg" weight="fill" />}>
                      <input
                        id="signup-email"
                        type="email"
                        inputMode="email"
                        autoComplete="email"
                        aria-label="Email address"
                        required
                        disabled={lookupLoading}
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="Email address"
                        aria-invalid={fieldErrors.email ? 'true' : undefined}
                        className={authInputClass({ hasError: Boolean(fieldErrors.email) })}
                      />
                    </AuthInputRow>
                    <InlineError id="signup-email-error" message={fieldErrors.email} />
                  </div>
                </div>
              ) : null}

              {signUpStage === 3 ? (
                <div className="space-y-3.5">
                  <div>
                    <label htmlFor="signup-full-name" className="sr-only">
                      Full name
                    </label>
                    <AuthInputRow icon={<User className="h-5 w-5 text-status-info-fg" weight="fill" />}>
                      <input
                        id="signup-full-name"
                        type="text"
                        autoComplete="name"
                        aria-label="Full name"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Full name (e.g. Ama Mensah)"
                        aria-invalid={fieldErrors.fullName ? 'true' : undefined}
                        className={authInputClass({ hasError: Boolean(fieldErrors.fullName) })}
                      />
                    </AuthInputRow>
                    <InlineError id="signup-full-name-error" message={fieldErrors.fullName} />
                  </div>

                  <div>
                    <label htmlFor="signup-phone" className="sr-only">
                      Phone number (optional)
                    </label>
                    <AuthInputRow icon={<Phone className="h-5 w-5 text-status-success-fg" weight="fill" />}>
                      <input
                        id="signup-phone"
                        type="tel"
                        inputMode="numeric"
                        autoComplete="tel"
                        aria-label="Phone number (optional)"
                        maxLength={12}
                        value={phone}
                        onChange={(e) => {
                          const digits = e.target.value.replace(/\D/g, '').slice(0, 10);
                          const formatted =
                            digits.length <= 3
                              ? digits
                              : digits.length <= 6
                                ? `${digits.slice(0, 3)} ${digits.slice(3)}`
                                : `${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6)}`;
                          setPhone(formatted);
                        }}
                        placeholder="024 000 0000 (optional)"
                        aria-invalid={fieldErrors.phone ? 'true' : undefined}
                        className={authInputClass({ hasError: Boolean(fieldErrors.phone) })}
                      />
                    </AuthInputRow>
                    <InlineError id="signup-phone-error" message={fieldErrors.phone} />
                  </div>
                </div>
              ) : null}

              {signUpStage === 4 ? (
                <div className="space-y-3.5">
                  <div>
                    <AuthInputRow
                      icon={<Lock className="h-5 w-5 text-status-info-fg" weight="fill" />}
                      trailing={
                        <button
                          type="button"
                          onClick={() => setShowPassword((v) => !v)}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-1.5 top-1/2 inline-flex min-h-touch min-w-touch -translate-y-1/2 items-center justify-center rounded-lg text-earth/55 hover:text-status-info-fg"
                        >
                          {showPassword ? (
                            <EyeOff className="h-5 w-5" weight="fill" />
                          ) : (
                            <Eye className="h-5 w-5" weight="fill" />
                          )}
                        </button>
                      }
                    >
                      <input
                        id="signup-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        aria-label="Password"
                        placeholder="Create a strong password"
                        required
                        disabled={submitting}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        aria-invalid={fieldErrors.password ? 'true' : undefined}
                        aria-describedby="signup-password-requirements"
                        className={authInputClass({
                          hasError: Boolean(fieldErrors.password),
                          hasTrailing: true,
                        })}
                      />
                    </AuthInputRow>
                    <InlineError id="signup-password-error" message={fieldErrors.password} />
                    <PasswordRequirements id="signup-password-requirements" checks={passwordChecks} />

                    <div className="mt-3">
                      <AuthInputRow icon={<Lock className="h-5 w-5 text-status-info-fg" weight="fill" />}>
                        <input
                          id="signup-confirm-password"
                          type={showPassword ? 'text' : 'password'}
                          autoComplete="new-password"
                          aria-label="Confirm password"
                          placeholder="Confirm your password"
                          required
                          disabled={submitting}
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          aria-invalid={fieldErrors.confirmPassword ? 'true' : undefined}
                          className={authInputClass({
                            hasError: Boolean(fieldErrors.confirmPassword),
                          })}
                        />
                      </AuthInputRow>
                      <InlineError
                        id="signup-confirm-password-error"
                        message={fieldErrors.confirmPassword}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="flex cursor-pointer items-center gap-2.5 text-caption text-earth/80">
                      <input
                        type="checkbox"
                        checked={acceptedTerms}
                        onChange={(e) => setAcceptedTerms(e.target.checked)}
                        className="h-4 w-4 shrink-0 rounded border-border-subtle accent-status-info-fg"
                      />
                      <span>
                        I agree with Findstay{' '}
                        <span className="font-medium text-status-info-fg">terms of service</span> and{' '}
                        <Link
                          to="/privacy"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-medium text-status-info-fg underline-offset-2 hover:underline"
                        >
                          privacy
                        </Link>
                      </span>
                    </label>
                    <InlineError id="signup-terms-error" message={fieldErrors.terms} />
                  </div>

                  <TurnstileWidget
                    onVerify={setTurnstileToken}
                    onExpire={() => setTurnstileToken(null)}
                  />
                </div>
              ) : null}

              <button
                type="submit"
                disabled={
                  (signUpStage === 1 && (lookupLoading || isTransitioning)) ||
                  (signUpStage === 4 && (submitting || !turnstileToken))
                }
                aria-busy={submitting || (signUpStage === 1 && lookupLoading)}
                className="inline-flex min-h-touch w-full items-center justify-center rounded-full bg-status-info-fg px-6 py-3 text-body-2 font-semibold text-on-brand shadow-sm transition-colors hover:bg-status-info-fg/90 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {submitting || (signUpStage === 1 && lookupLoading) ? (
                  <Loader
                    className="h-5 w-5 animate-spin"
                    aria-label={signUpStage === 1 ? 'Sending verification code' : 'Saving account'}
                  />
                ) : signUpStage === 4 ? (
                  isStaffInvite
                    ? 'Create account & accept invite'
                    : accountType === 'OWNER'
                      ? 'Continue to dashboard'
                      : 'Continue to marketplace'
                ) : (
                  'Continue'
                )}
              </button>

              {signUpStage === 1 || (signUpStage === 4 && accountType === 'OWNER') ? (
                <button
                  type="button"
                  disabled={submitting || lookupLoading || isTransitioning}
                  onClick={() => {
                    transitionTo('backward', () => {
                      setBanner(null);
                      setFieldErrors({});
                      if (signUpStage === 4) {
                        setSignUpStage(3);
                      } else {
                        setMatchedAccount(null);
                        setStep('email');
                      }
                    });
                  }}
                  className="inline-flex min-h-touch w-full items-center justify-center gap-1.5 rounded-full border border-border-subtle text-body-2 font-medium text-earth/75 transition-colors hover:bg-surface-muted/70 hover:text-earth disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <ChevronLeft className="h-4 w-4" weight="regular" aria-hidden="true" />
                  <span>Back</span>
                </button>
              ) : null}

              {signUpStage === 1 ? (
                <p className="pt-1 text-center text-body-2 text-earth/70">
                  Already have an account?{' '}
                  <button
                    type="button"
                    disabled={isTransitioning}
                    onClick={() => {
                      transitionTo('backward', () => {
                        setBanner(null);
                        setFieldErrors({});
                        setStep('email');
                      });
                    }}
                    className="font-semibold text-status-info-fg hover:underline"
                  >
                    Log in
                  </button>
                </p>
              ) : null}
            </form>
          )
        ) : null}
    <RoleSelectModal
      open={roleModalOpen}
      isSignedIn={Boolean(session)}
      initialRole={roleParam === 'owner' ? 'host' : 'guest'}
      onClose={() => setRoleModalOpen(false)}
      onContinue={(choice) => {
        void handleRoleChoiceContinue(choice);
      }}
    />
    </AuthShell>
  );
};
