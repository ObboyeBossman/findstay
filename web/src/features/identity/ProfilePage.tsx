import { getSafeErrorMessage } from '../../lib/errorMessages';
import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Building2,
  CalendarCheck2,
  Check,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Lock,
  Shield,
  Trash2,
  Upload,
  User,
  type LucideIcon,
} from '../../components/icons';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { usePortalSubnav } from '../../components/portalSubnavStore';
import { StatusBadge } from '../../components/StatusBadge';
import { InlineError, useToast } from '../../components/ui';
import { apiFetch } from '../../lib/api';
import { supabase } from '../../lib/supabase';
import { useAuth } from './AuthContext';
import { GuestBookingHistorySection } from './GuestBookingHistorySection';
import type { PlatformRole, Profile } from './types';

type ProfileTab =
  | 'profile'
  | 'bookings'
  | 'notifications'
  | 'organisation'
  | 'security'
  | 'privacy';

type ResetStage = 'idle' | 'otp' | 'new-password';

const LOCAL_AVATAR_KEY = 'findstay_profile_avatar';
const LOCAL_PROFILE_KEY = 'findstay_profile_data';
const GHANA_PHONE_REGEX = /^\+233\d{9}$/;
const RESET_COOLDOWN_SECONDS = 60;

const SETTINGS_NAV: ReadonlyArray<{ id: ProfileTab; label: string; icon: LucideIcon }> = [
  { id: 'profile', label: 'Account', icon: User },
  { id: 'bookings', label: 'Bookings', icon: CalendarCheck2 },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'organisation', label: 'Business', icon: Building2 },
  { id: 'security', label: 'Security', icon: KeyRound },
  { id: 'privacy', label: 'Privacy', icon: Shield },
];

function normalizeGhanaPhone(raw: string): string {
  const cleaned = raw.replace(/[\s\-()]/g, '').trim();
  if (!cleaned) return '';
  if (/^0\d{9}$/.test(cleaned)) {
    return `+233${cleaned.slice(1)}`;
  }
  if (/^233\d{9}$/.test(cleaned)) {
    return `+${cleaned}`;
  }
  return cleaned;
}

function formatGhanaPhoneDisplay(raw: string): string {
  const normalized = normalizeGhanaPhone(raw);
  if (GHANA_PHONE_REGEX.test(normalized)) {
    const local = normalized.slice(4);
    return `+233 ${local.slice(0, 2)} ${local.slice(2, 5)} ${local.slice(5)}`;
  }
  return raw;
}

function getInitials(name: string): string {
  if (!name) return 'FS';
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }
  return name.slice(0, 2).toUpperCase();
}

function normalizeTabParam(raw: string | null): ProfileTab {
  if (
    raw === 'bookings' ||
    raw === 'notifications' ||
    raw === 'organisation' ||
    raw === 'security' ||
    raw === 'privacy'
  ) {
    return raw;
  }
  return 'profile';
}

/**
 * Clean Account & Settings Workspace inspired by minimalist account-details design:
 * - Left Settings navigation rail (`Account`, `Notifications`, `Organisation`, `Security`, `Privacy & Consent`)
 * - Right card with `Account` top header bar, circular Profile Picture upload/remove row,
 *   single-column Full Name, Contact & Language fields, and inline OTP password reset under Security.
 */
export const ProfilePage: React.FC = () => {
  const {
    session,
    sessionContext,
    role,
    canAccessOwnerPortal,
    canAccessAdminPortal,
    becomeOwner,
    refreshSessionContext,
  } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const inPortalShell = pathname.startsWith('/owner') || pathname.startsWith('/admin');

  const fileInputRef = useRef<HTMLInputElement>(null);

  const initialTabParam = searchParams.get('tab');
  const [activeTab, setActiveTab] = useState<ProfileTab>(() => normalizeTabParam(initialTabParam));

  const [saving, setSaving] = useState(false);
  const [upgradingToOwner, setUpgradingToOwner] = useState(false);

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [preferredLanguage, setPreferredLanguage] = useState('en');
  const [avatarUrl, setAvatarUrl] = useState(() => {
    return localStorage.getItem(LOCAL_AVATAR_KEY) || '';
  });
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);

  const [emailAlerts, setEmailAlerts] = useState(true);
  const [smsAlerts, setSmsAlerts] = useState(false);
  const [inAppAlerts, setInAppAlerts] = useState(true);

  // Interactive 3-step OTP password reset inside Security tab
  const [resetStage, setResetStage] = useState<ResetStage>('idle');
  const [resetOtpDigits, setResetOtpDigits] = useState<string[]>(['', '', '', '', '', '']);
  const resetOtpRefs = useRef<(HTMLInputElement | null)[]>([]);
  const resetOtp = resetOtpDigits.join('');
  const [resetCooldown, setResetCooldown] = useState(0);
  const [resetLoading, setResetLoading] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [passwordErrors, setPasswordErrors] = useState<{
    password?: string;
    confirmPassword?: string;
  }>({});

  useEffect(() => {
    if (initialTabParam) {
      setActiveTab(normalizeTabParam(initialTabParam));
    }
  }, [initialTabParam]);

  useEffect(() => {
    if (resetCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResetCooldown((c) => (c > 0 ? c - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resetCooldown]);

  const syncFormFromContext = () => {
    let parsedLocal: { fullName?: string; phone?: string } | null = null;
    try {
      const savedLocal = localStorage.getItem(LOCAL_PROFILE_KEY);
      parsedLocal = savedLocal ? JSON.parse(savedLocal) : null;
    } catch {
      // Ignore JSON parse errors
    }
    const savedAvatar = localStorage.getItem(LOCAL_AVATAR_KEY);

    if (sessionContext?.profile) {
      setFullName(sessionContext.profile.fullName || parsedLocal?.fullName || '');
      setPhone(formatGhanaPhoneDisplay(sessionContext.profile.phone || parsedLocal?.phone || ''));
      setPreferredLanguage(sessionContext.profile.preferredLanguage || 'en');
      setAvatarUrl(savedAvatar || sessionContext.profile.avatarUrl || '');
    } else {
      setFullName(parsedLocal?.fullName || 'FindStay Member');
      setPhone(formatGhanaPhoneDisplay(parsedLocal?.phone || '+233241234567'));
      if (savedAvatar) {
        setAvatarUrl(savedAvatar);
      }
    }
    setNameError(null);
    setPhoneError(null);
  };

  useEffect(() => {
    syncFormFromContext();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionContext]);

  const trimmedFullName = fullName.trim();
  const activeEmail =
    sessionContext?.profile.email ?? session?.user.email ?? 'user@findstay.com';
  const activeRole: PlatformRole = role ?? 'GUEST';
  const orgName =
    sessionContext?.memberships[0]?.organizationName ??
    (activeRole === 'ADMIN'
      ? 'Platform Administration'
      : activeRole === 'GUEST'
        ? 'Personal Guest Account'
        : 'FindStay Accommodation');

  const isOwnerOrStaff = canAccessOwnerPortal;
  const isAdmin = canAccessAdminPortal;
  const canUpgradeToOwner = Boolean(session) && !isOwnerOrStaff && !isAdmin;

  const selectTab = (tab: ProfileTab) => {
    setActiveTab(tab);
    setSearchParams(tab === 'profile' ? {} : { tab }, { replace: true });
  };

  usePortalSubnav(
    inPortalShell
      ? {
          ariaLabel: 'Settings sections',
          items: SETTINGS_NAV,
          activeId: activeTab,
          onSelect: (id) => selectTab(id as ProfileTab),
        }
      : null,
  );

  const validatePhone = (val: string): boolean => {
    const normalized = normalizeGhanaPhone(val);
    if (!normalized) {
      setPhoneError(null);
      return true;
    }
    if (!GHANA_PHONE_REGEX.test(normalized)) {
      setPhoneError('Enter a valid Ghana phone number (e.g. +233 24 123 4567).');
      return false;
    }
    setPhoneError(null);
    return true;
  };

  const validateName = (name: string): boolean => {
    const trimmed = name.trim();
    if (!trimmed) {
      setNameError('Full name is required.');
      return false;
    }
    if (trimmed.length > 100) {
      setNameError('Full name must be at most 100 characters.');
      return false;
    }
    setNameError(null);
    return true;
  };

  const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast({
        variant: 'error',
        title: 'Invalid file format',
        message: 'Please choose an image file (JPG, PNG, or WebP).',
      });
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      showToast({
        variant: 'error',
        title: 'Image too large',
        message: 'Please upload a photo under 5MB.',
      });
      return;
    }
    const reader = new FileReader();
    reader.onload = (event) => {
      const dataUrl = event.target?.result as string;
      setAvatarUrl(dataUrl);
      localStorage.setItem(LOCAL_AVATAR_KEY, dataUrl);
      window.dispatchEvent(new Event('findstay-avatar-changed'));
      showToast({
        variant: 'info',
        title: 'Photo updated',
        message: 'Click Save to sync your account changes.',
      });
    };
    reader.readAsDataURL(file);
  };

  const handleRemovePhoto = () => {
    setAvatarUrl('');
    localStorage.removeItem(LOCAL_AVATAR_KEY);
    window.dispatchEvent(new Event('findstay-avatar-changed'));
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    showToast({
      variant: 'info',
      title: 'Photo removed',
      message: 'Reverted to your initials badge.',
    });
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const isNameValid = validateName(fullName);
    const isPhoneValid = validatePhone(phone);
    if (!isNameValid || !isPhoneValid) {
      showToast({
        variant: 'error',
        title: 'Please fix validation errors',
        message: 'Review the highlighted fields before saving.',
      });
      return;
    }

    const normalizedPhone = normalizeGhanaPhone(phone);
    setSaving(true);
    try {
      localStorage.setItem(
        LOCAL_PROFILE_KEY,
        JSON.stringify({ fullName: trimmedFullName, phone: normalizedPhone }),
      );

      if (session?.access_token) {
        await apiFetch<Profile>('/me', {
          method: 'PATCH',
          accessToken: session.access_token,
          body: JSON.stringify({
            fullName: trimmedFullName,
            phone: normalizedPhone || null,
            avatarUrl: avatarUrl.trim() ? avatarUrl.trim() : null,
            preferredLanguage: preferredLanguage.trim() || 'en',
          }),
        });
        await refreshSessionContext();
      }
      setPhone(formatGhanaPhoneDisplay(normalizedPhone));

      showToast({
        variant: 'success',
        title: 'Account updated',
        message: 'Your FindStay account details have been saved.',
      });
    } catch (err) {
      const msg = getSafeErrorMessage(err, 'Failed to update account');
      showToast({
        variant: 'error',
        title: 'Update failed',
        message: msg,
      });
    } finally {
      setSaving(false);
    }
  };

  const handleBecomeOwner = async () => {
    if (!session?.access_token || upgradingToOwner) return;
    setUpgradingToOwner(true);
    try {
      await becomeOwner(session.access_token);
      showToast({
        variant: 'success',
        title: 'Property Owner account activated',
        message: 'Your company workspace is ready. Complete verification to publish listings.',
      });
      navigate('/owner/listings');
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Could not activate Owner account',
        message:
          getSafeErrorMessage(err, 'Unable to upgrade your account right now. Please try again.'),
      });
    } finally {
      setUpgradingToOwner(false);
    }
  };

  const handleSendPasswordReset = async () => {
    if (resetLoading) return;
    setResetError(null);
    if (!activeEmail) {
      setResetError('We could not find the email address for your account. Please sign in again.');
      return;
    }
    if (!supabase) {
      setResetError('Password recovery is temporarily unavailable. Please try again later.');
      return;
    }

    setResetLoading(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(activeEmail);
      if (error) {
        throw error;
      }
      setResetOtpDigits(['', '', '', '', '', '']);
      setResetCooldown(RESET_COOLDOWN_SECONDS);
      setResetStage('otp');
      showToast({
        variant: 'success',
        title: 'Verification code sent',
        message: `Enter the 6-digit code sent to ${activeEmail}.`,
      });
    } catch (err) {
      const msg = getSafeErrorMessage(err, 'Could not send reset code');
      setResetError(msg);
      showToast({
        variant: 'error',
        title: 'Reset failed',
        message: msg,
      });
    } finally {
      setResetLoading(false);
    }
  };

  const handleVerifyResetOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (resetOtp.length !== 6 || resetLoading) return;
    setResetError(null);
    if (!supabase || !activeEmail) {
      setResetError(
        !supabase
          ? 'Password recovery is temporarily unavailable. Please try again later.'
          : 'We could not find the email address for your account. Please sign in again.',
      );
      return;
    }

    setResetLoading(true);
    try {
      const { error } = await supabase.auth.verifyOtp({
        email: activeEmail,
        token: resetOtp,
        type: 'recovery',
      });
      if (error) {
        const message = getSafeErrorMessage(error, 'That code could not be verified. Check it and try again.');
        setResetError(message);
        showToast({ variant: 'error', title: 'Invalid code', message });
        return;
      }
      setPasswordErrors({});
      setResetStage('new-password');
      showToast({
        variant: 'success',
        title: 'Code verified',
        message: 'Enter and confirm your new password.',
      });
    } catch (error) {
      const message = getSafeErrorMessage(error, 'We could not verify your code right now. Please try again.');
      setResetError(message);
      showToast({ variant: 'error', title: 'Could not verify code', message });
    } finally {
      setResetLoading(false);
    }
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: { password?: string; confirmPassword?: string } = {};
    const validStrength =
      newPassword.length >= 8 &&
      /[a-z]/.test(newPassword) &&
      /[A-Z]/.test(newPassword) &&
      /\d/.test(newPassword);

    if (!validStrength) {
      errs.password = 'Password must be at least 8 characters with upper/lowercase and a number.';
    }
    if (newPassword !== confirmNewPassword) {
      errs.confirmPassword = 'Passwords do not match.';
    }
    setPasswordErrors(errs);
    if (Object.keys(errs).length > 0) return;

    if (!supabase) {
      setPasswordErrors({
        password: 'Password recovery is temporarily unavailable. Please try again later.',
      });
      return;
    }

    setResetLoading(true);
    setResetError(null);
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) {
        setPasswordErrors({
          password: getSafeErrorMessage(error, 'Could not update your password. Please try again.'),
        });
        return;
      }
      setNewPassword('');
      setConfirmNewPassword('');
      setResetOtpDigits(['', '', '', '', '', '']);
      setResetStage('idle');
      showToast({
        variant: 'success',
        title: 'Password updated',
        message: 'Your FindStay account password has been changed.',
      });
    } catch (error) {
      const message = getSafeErrorMessage(error, 'Could not update your password. Please try again.');
      setPasswordErrors({ password: message });
      setResetError(message);
    } finally {
      setResetLoading(false);
    }
  };

  const inputClass =
    'w-full rounded-xl border border-border-subtle bg-canvas px-3 py-2 text-caption text-earth placeholder:text-earth/45 focus:border-status-info-border focus:outline-none focus:ring-2 focus:ring-status-info-border/25';

  const activeNavEntry = SETTINGS_NAV.find((item) => item.id === activeTab) ?? SETTINGS_NAV[0];
  const ActiveNavIcon = activeNavEntry.icon;

  return (
    <div className="w-full">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png, image/jpeg, image/webp"
        aria-label="Upload profile photo"
        className="hidden"
        onChange={handlePhotoSelect}
      />

      <div className="overflow-hidden rounded-2xl border border-border-subtle bg-surface-card shadow-sm">
        <div className={inPortalShell ? 'block' : 'grid grid-cols-1 lg:grid-cols-12'}>
          {/* Left Secondary Settings Rail (only when standalone outside PortalShell) */}
          {!inPortalShell ? (
            <aside
              aria-label="Settings sections"
              className="border-b border-border-subtle bg-ivory/75 p-3.5 sm:p-4 lg:col-span-3 lg:border-b-0 lg:border-r"
            >
              <h1 className="px-2.5 pb-2 font-display text-body-1 font-semibold tracking-tight text-earth">
                Settings
              </h1>

              <nav aria-label="Settings navigation" className="flex flex-wrap gap-1 lg:flex-col">
                {SETTINGS_NAV.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-current={active ? 'page' : undefined}
                      onClick={() => selectTab(item.id)}
                      className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-left text-caption transition-all lg:w-full lg:text-body-2 ${
                        active
                          ? 'bg-surface-card font-semibold text-earth shadow-sm'
                          : 'font-medium text-earth/75 hover:bg-surface-card/65 hover:text-earth'
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0 text-earth/75" aria-hidden="true" />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </nav>

              {isAdmin || isOwnerOrStaff ? (
                <div className="mt-6 hidden border-t border-border-subtle pt-4 lg:block">
                  <Link
                    to={isAdmin ? '/admin' : '/owner'}
                    className="inline-flex min-h-touch w-full items-center justify-between rounded-xl border border-border-subtle bg-surface-card px-3 py-2 text-caption font-semibold text-earth transition-colors hover:border-border-subtle hover:bg-surface-hover"
                  >
                    <span>{isAdmin ? 'Admin Portal' : 'Owner Portal'}</span>
                    <ExternalLink className="h-3.5 w-3.5 text-earth/60" aria-hidden="true" />
                  </Link>
                </div>
              ) : canUpgradeToOwner ? (
                <div className="mt-6 border-t border-border-subtle pt-4">
                  <button
                    type="button"
                    disabled={upgradingToOwner}
                    aria-busy={upgradingToOwner}
                    onClick={() => void handleBecomeOwner()}
                    className="inline-flex min-h-touch w-full items-center justify-between rounded-xl bg-status-info-fg px-3.5 py-2.5 text-caption font-semibold text-on-brand shadow-sm transition-colors hover:bg-status-info-fg/90 disabled:opacity-50"
                  >
                    <span>{upgradingToOwner ? 'Activating…' : 'Become an owner'}</span>
                    <Building2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  </button>
                </div>
              ) : null}
            </aside>
          ) : null}

          {/* Right Account / Settings Pane */}
          <div className={`min-w-0 bg-surface-card p-4 sm:p-5 ${inPortalShell ? '' : 'lg:col-span-9'}`}>
            {/* Clean Top Header Bar */}
            <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle/75 pb-3">
              <div className="flex items-center gap-2">
                <ActiveNavIcon className="h-4 w-4 text-olive" weight="duotone" aria-hidden="true" />
                <h2 className="font-display text-body-1 font-bold text-earth sm:text-heading-5">
                  {activeNavEntry.label}
                </h2>
              </div>
              <StatusBadge
                variant="info"
                label={
                  activeRole === 'OWNER'
                    ? 'Owner'
                    : activeRole === 'STAFF'
                      ? 'Team Member'
                      : activeRole === 'ADMIN'
                        ? 'Admin'
                        : 'Guest'
                }
              />
            </header>

            {activeTab === 'profile' ? (
              <form onSubmit={handleSaveProfile} className="mt-1">
                <div className="divide-y divide-border-subtle/75">
                  {/* Profile Picture Row */}
                  <div className="grid grid-cols-1 gap-2 py-3 sm:grid-cols-12 sm:items-center sm:gap-4">
                    <div className="sm:col-span-4">
                      <span className="block text-caption font-semibold text-earth">
                        Profile Picture
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 sm:col-span-8">
                      {avatarUrl ? (
                        <img
                          src={avatarUrl}
                          alt={trimmedFullName}
                          className="h-11 w-11 shrink-0 rounded-full border border-border-subtle object-cover shadow-sm"
                        />
                      ) : (
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-olive font-display text-caption font-bold text-on-brand shadow-sm">
                          {getInitials(trimmedFullName)}
                        </div>
                      )}
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="inline-flex items-center gap-1.5 rounded-full border border-border-subtle bg-surface-card px-3 py-1.5 text-micro font-semibold text-earth shadow-sm transition-colors hover:bg-surface-hover"
                        >
                          <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Upload</span>
                        </button>
                        <button
                          type="button"
                          disabled={!avatarUrl}
                          onClick={handleRemovePhoto}
                          className="inline-flex items-center gap-1.5 rounded-full border border-border-subtle bg-canvas px-3 py-1.5 text-micro font-semibold text-earth/80 transition-colors hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-45"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Remove</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Full Name Row */}
                  <div className="grid grid-cols-1 gap-1.5 py-3 sm:grid-cols-12 sm:items-center sm:gap-4">
                    <div className="sm:col-span-4">
                      <label
                        htmlFor="account-full-name"
                        className="block text-caption font-semibold text-earth"
                      >
                        Full Name <span className="text-status-error-fg">*</span>
                      </label>
                    </div>
                    <div className="sm:col-span-8">
                      <input
                        id="account-full-name"
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => {
                          setFullName(e.target.value);
                          if (nameError) validateName(e.target.value);
                        }}
                        placeholder="Enter your full name"
                        aria-invalid={nameError ? 'true' : undefined}
                        className={inputClass}
                      />
                      <InlineError id="account-name-error" message={nameError ?? undefined} />
                    </div>
                  </div>

                  {/* Email Row */}
                  <div className="grid grid-cols-1 gap-1.5 py-3 sm:grid-cols-12 sm:items-center sm:gap-4">
                    <div className="sm:col-span-4">
                      <span className="block text-caption font-semibold text-earth">
                        Email Address
                      </span>
                    </div>
                    <div className="sm:col-span-8">
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border-subtle bg-ivory/70 px-3 py-2">
                        <span className="min-w-0 truncate font-mono text-caption text-earth">
                          {activeEmail}
                        </span>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <StatusBadge variant="success" label="Verified" icon={CheckCircle2} />
                          <Lock className="h-3.5 w-3.5 text-earth/45" aria-hidden="true" />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Ghana Phone Number Row */}
                  <div className="grid grid-cols-1 gap-1.5 py-3 sm:grid-cols-12 sm:items-center sm:gap-4">
                    <div className="sm:col-span-4">
                      <label
                        htmlFor="account-phone"
                        className="block text-caption font-semibold text-earth"
                      >
                        Phone Number
                      </label>
                    </div>
                    <div className="sm:col-span-8">
                      <input
                        id="account-phone"
                        type="tel"
                        value={phone}
                        onChange={(e) => {
                          setPhone(e.target.value);
                          if (phoneError) validatePhone(e.target.value);
                        }}
                        onBlur={() => setPhone((prev) => formatGhanaPhoneDisplay(prev))}
                        placeholder="+233 24 123 4567"
                        aria-invalid={phoneError ? 'true' : undefined}
                        className={inputClass}
                      />
                      <InlineError id="account-phone-error" message={phoneError ?? undefined} />
                    </div>
                  </div>

                  {/* Preferred Language Row */}
                  <div className="grid grid-cols-1 gap-1.5 py-3 sm:grid-cols-12 sm:items-center sm:gap-4">
                    <div className="sm:col-span-4">
                      <label
                        htmlFor="account-language"
                        className="block text-caption font-semibold text-earth"
                      >
                        Preferred Language
                      </label>
                    </div>
                    <div className="sm:col-span-8">
                      <select
                        id="account-language"
                        value={preferredLanguage}
                        onChange={(e) => setPreferredLanguage(e.target.value)}
                        className={inputClass}
                      >
                        <option value="en">English (GH)</option>
                        <option value="fr">French</option>
                      </select>
                    </div>
                  </div>

                  {/* Currency & Region Row */}
                  <div className="grid grid-cols-1 gap-1.5 py-3 sm:grid-cols-12 sm:items-center sm:gap-4">
                    <div className="sm:col-span-4">
                      <span className="block text-caption font-semibold text-earth">
                        Currency &amp; Region
                      </span>
                    </div>
                    <div className="sm:col-span-8">
                      <div className="flex items-center justify-between rounded-xl border border-border-subtle bg-ivory/70 px-3 py-2 text-caption text-earth">
                        <span>Ghana Cedis (GH₵)</span>
                        <span className="text-micro font-medium text-earth/60">Africa/Accra</span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 border-t border-border-subtle/75 pt-3.5">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={syncFormFromContext}
                    className="inline-flex items-center justify-center rounded-full border border-border-subtle bg-canvas px-3.5 py-1.5 text-caption font-medium text-earth transition-colors hover:bg-surface-hover disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    aria-busy={saving}
                    className="inline-flex items-center justify-center rounded-full bg-olive px-4 py-1.5 text-caption font-semibold text-ivory shadow-sm transition-colors hover:bg-olive-hover disabled:opacity-50"
                  >
                    {saving ? 'Saving…' : 'Save'}
                  </button>
                </div>
              </form>
            ) : null}

            {activeTab === 'notifications' ? (
              <section className="mt-1 divide-y divide-border-subtle/75">
                <div className="flex items-center justify-between gap-4 py-3">
                  <span className="text-caption font-semibold text-earth">Email Notifications</span>
                  <input
                    type="checkbox"
                    aria-label="Email Notifications"
                    checked={emailAlerts}
                    onChange={(e) => setEmailAlerts(e.target.checked)}
                    className="h-4 w-4 shrink-0 rounded border-border-subtle accent-olive"
                  />
                </div>

                <div className="flex items-center justify-between gap-4 py-3">
                  <span className="text-caption font-semibold text-earth">SMS Check-In Alerts</span>
                  <input
                    type="checkbox"
                    aria-label="SMS Check-In Alerts"
                    checked={smsAlerts}
                    onChange={(e) => setSmsAlerts(e.target.checked)}
                    className="h-4 w-4 shrink-0 rounded border-border-subtle accent-olive"
                  />
                </div>

                <div className="flex items-center justify-between gap-4 py-3">
                  <span className="text-caption font-semibold text-earth">In-App Inbox Alerts</span>
                  <input
                    type="checkbox"
                    aria-label="In-App Inbox Alerts"
                    checked={inAppAlerts}
                    onChange={(e) => setInAppAlerts(e.target.checked)}
                    className="h-4 w-4 shrink-0 rounded border-border-subtle accent-olive"
                  />
                </div>
              </section>
            ) : null}

            {activeTab === 'organisation' ? (
              <section className="mt-1 divide-y divide-border-subtle/75">
                <div className="grid grid-cols-1 gap-1.5 py-3 sm:grid-cols-12 sm:items-center sm:gap-4">
                  <div className="sm:col-span-4">
                    <span className="block text-caption font-semibold text-earth">
                      Active Business
                    </span>
                  </div>
                  <div className="sm:col-span-8">
                    <span className="text-body-2 font-semibold text-earth">{orgName}</span>
                  </div>
                </div>

                {canUpgradeToOwner ? (
                  <div className="grid grid-cols-1 gap-2 py-3 sm:grid-cols-12 sm:items-center sm:gap-4">
                    <div className="sm:col-span-4">
                      <span className="block text-caption font-semibold text-earth">
                        Owner Access
                      </span>
                    </div>
                    <div className="sm:col-span-8">
                      <button
                        type="button"
                        disabled={upgradingToOwner}
                        aria-busy={upgradingToOwner}
                        onClick={() => void handleBecomeOwner()}
                        className="inline-flex items-center gap-1.5 rounded-full bg-status-info-fg px-3.5 py-1.5 text-caption font-semibold text-on-brand shadow-sm transition-colors hover:bg-status-info-fg/90 disabled:opacity-50"
                      >
                        <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{upgradingToOwner ? 'Activating…' : 'Become an owner'}</span>
                      </button>
                    </div>
                  </div>
                ) : null}

                <div className="grid grid-cols-1 gap-2 py-3 sm:grid-cols-12 sm:items-center sm:gap-4">
                  <div className="sm:col-span-4">
                    <span className="block text-caption font-semibold text-earth">Shortcuts</span>
                  </div>
                  <div className="flex flex-wrap gap-2 sm:col-span-8">
                    <Link
                      to="/"
                      className="inline-flex items-center gap-1.5 rounded-full border border-border-subtle bg-canvas px-3 py-1.5 text-micro font-semibold text-earth transition-colors hover:bg-surface-hover"
                    >
                      <span>Marketplace</span>
                      <ExternalLink className="h-3.5 w-3.5 text-earth/60" aria-hidden="true" />
                    </Link>
                    {isOwnerOrStaff ? (
                      <Link
                        to="/owner/org"
                        className="inline-flex items-center gap-1.5 rounded-full border border-border-subtle bg-canvas px-3 py-1.5 text-micro font-semibold text-earth transition-colors hover:bg-surface-hover"
                      >
                        <span>My Business</span>
                        <ExternalLink className="h-3.5 w-3.5 text-earth/60" aria-hidden="true" />
                      </Link>
                    ) : null}
                    {isAdmin ? (
                      <Link
                        to="/admin"
                        className="inline-flex items-center gap-1.5 rounded-full border border-border-subtle bg-canvas px-3 py-1.5 text-micro font-semibold text-earth transition-colors hover:bg-surface-hover"
                      >
                        <span>Admin</span>
                        <ExternalLink className="h-4 w-4 text-earth/60" aria-hidden="true" />
                      </Link>
                    ) : null}
                  </div>
                </div>
              </section>
            ) : null}

            {activeTab === 'security' ? (
              <section className="mt-1 space-y-3.5">
                {resetError ? (
                  <div className="pt-2">
                    <InlineError id="security-reset-error" message={resetError} />
                  </div>
                ) : null}

                {resetStage === 'idle' ? (
                  <div className="grid grid-cols-1 gap-2 py-3 sm:grid-cols-12 sm:items-center sm:gap-4">
                    <div className="sm:col-span-4">
                      <span className="block text-caption font-semibold text-earth">Password</span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2.5 sm:col-span-8">
                      <span className="font-mono text-caption text-earth/75">{activeEmail}</span>
                      <button
                        type="button"
                        disabled={resetLoading}
                        onClick={() => void handleSendPasswordReset()}
                        className="inline-flex items-center gap-1.5 rounded-full bg-olive px-3.5 py-1.5 text-caption font-semibold text-ivory shadow-sm transition-colors hover:bg-olive-hover disabled:opacity-50"
                      >
                        <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{resetLoading ? 'Sending…' : 'Change password'}</span>
                      </button>
                    </div>
                  </div>
                ) : null}

                {resetStage === 'otp' ? (
                  <form
                    onSubmit={handleVerifyResetOtp}
                    className="mt-2 max-w-md space-y-3 rounded-2xl border border-border-subtle bg-canvas p-4"
                  >
                    <p className="text-caption font-semibold text-earth">
                      Enter 6-digit code sent to {activeEmail}
                    </p>

                    <div className="grid grid-cols-6 gap-2">
                      {resetOtpDigits.map((digit, idx) => (
                        <input
                          key={idx}
                          ref={(el) => {
                            resetOtpRefs.current[idx] = el;
                          }}
                          type="text"
                          inputMode="numeric"
                          autoComplete={idx === 0 ? 'one-time-code' : 'off'}
                          maxLength={1}
                          value={digit}
                          aria-label={`Reset code digit ${idx + 1}`}
                          onChange={(e) => {
                            const val = e.target.value.replace(/\D/g, '').slice(-1);
                            const next = [...resetOtpDigits];
                            next[idx] = val;
                            setResetOtpDigits(next);
                            if (val && idx < 5) {
                              resetOtpRefs.current[idx + 1]?.focus();
                            }
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Backspace' && !resetOtpDigits[idx] && idx > 0) {
                              resetOtpRefs.current[idx - 1]?.focus();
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
                            setResetOtpDigits(next);
                            resetOtpRefs.current[Math.min(pasted.length, 5)]?.focus();
                          }}
                          className="h-10 w-full rounded-xl border border-border-subtle bg-surface-card text-center text-body-2 font-semibold text-earth focus:border-status-info-border focus:outline-none focus:ring-2 focus:ring-status-info-border/25"
                        />
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="submit"
                        disabled={resetLoading || resetOtp.length !== 6}
                        className="inline-flex items-center justify-center rounded-full bg-olive px-3.5 py-1.5 text-caption font-semibold text-ivory shadow-sm transition-colors hover:bg-olive-hover disabled:opacity-50"
                      >
                        {resetLoading ? 'Verifying…' : 'Verify'}
                      </button>
                      <button
                        type="button"
                        disabled={resetCooldown > 0 || resetLoading}
                        onClick={() => void handleSendPasswordReset()}
                        className="inline-flex items-center justify-center rounded-full border border-border-subtle bg-surface-card px-3 py-1.5 text-micro font-semibold text-earth transition-colors hover:bg-surface-hover disabled:opacity-50"
                      >
                        {resetCooldown > 0 ? `Resend (${resetCooldown}s)` : 'Resend'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setResetStage('idle');
                          setResetError(null);
                        }}
                        className="inline-flex items-center justify-center rounded-full px-2.5 py-1.5 text-micro font-medium text-earth/70 hover:text-earth"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                ) : null}

                {resetStage === 'new-password' ? (
                  <form onSubmit={handleUpdatePassword} noValidate className="mt-1">
                    <div className="divide-y divide-border-subtle/75">
                      <div className="grid grid-cols-1 gap-1.5 py-3 sm:grid-cols-12 sm:items-center sm:gap-4">
                        <div className="sm:col-span-4">
                          <label
                            htmlFor="security-new-password"
                            className="block text-caption font-semibold text-earth"
                          >
                            New Password
                          </label>
                        </div>
                        <div className="sm:col-span-8">
                          <div className="relative">
                            <input
                              id="security-new-password"
                              type={showNewPassword ? 'text' : 'password'}
                              autoComplete="new-password"
                              required
                              disabled={resetLoading}
                              value={newPassword}
                              onChange={(e) => setNewPassword(e.target.value)}
                              placeholder="Enter new password"
                              aria-invalid={passwordErrors.password ? 'true' : undefined}
                              className={`${inputClass} pr-10`}
                            />
                            <button
                              type="button"
                              onClick={() => setShowNewPassword((v) => !v)}
                              aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                              className="absolute right-1.5 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-earth/60 hover:text-earth"
                            >
                              {showNewPassword ? (
                                <EyeOff className="h-4 w-4" aria-hidden="true" />
                              ) : (
                                <Eye className="h-4 w-4" aria-hidden="true" />
                              )}
                            </button>
                          </div>
                          <InlineError
                            id="security-new-password-error"
                            message={passwordErrors.password}
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-1.5 py-3 sm:grid-cols-12 sm:items-center sm:gap-4">
                        <div className="sm:col-span-4">
                          <label
                            htmlFor="security-confirm-password"
                            className="block text-caption font-semibold text-earth"
                          >
                            Confirm Password
                          </label>
                        </div>
                        <div className="sm:col-span-8">
                          <input
                            id="security-confirm-password"
                            type={showNewPassword ? 'text' : 'password'}
                            autoComplete="new-password"
                            required
                            disabled={resetLoading}
                            value={confirmNewPassword}
                            onChange={(e) => setConfirmNewPassword(e.target.value)}
                            placeholder="Confirm new password"
                            aria-invalid={passwordErrors.confirmPassword ? 'true' : undefined}
                            className={inputClass}
                          />
                          <InlineError
                            id="security-confirm-password-error"
                            message={passwordErrors.confirmPassword}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-2 border-t border-border-subtle/75 pt-3.5">
                      <button
                        type="button"
                        disabled={resetLoading}
                        onClick={() => {
                          setResetStage('idle');
                          setNewPassword('');
                          setConfirmNewPassword('');
                          setPasswordErrors({});
                        }}
                        className="inline-flex items-center justify-center rounded-full border border-border-subtle bg-canvas px-3.5 py-1.5 text-caption font-medium text-earth hover:bg-surface-hover"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={resetLoading}
                        className="inline-flex items-center justify-center rounded-full bg-olive px-4 py-1.5 text-caption font-semibold text-ivory shadow-sm transition-colors hover:bg-olive-hover disabled:opacity-50"
                      >
                        {resetLoading ? 'Updating…' : 'Update'}
                      </button>
                    </div>
                  </form>
                ) : null}
              </section>
            ) : null}

            {activeTab === 'bookings' ? (
              <GuestBookingHistorySection accessToken={session?.access_token} />
            ) : null}

            {activeTab === 'privacy' ? (
              <section className="mt-1 divide-y divide-border-subtle/75">
                <div className="grid grid-cols-1 gap-1.5 py-3 sm:grid-cols-12 sm:items-center sm:gap-4">
                  <div className="sm:col-span-4">
                    <span className="block text-caption font-semibold text-earth">Consent</span>
                  </div>
                  <div className="flex items-center gap-2 text-caption text-earth sm:col-span-8">
                    <Check className="h-3.5 w-3.5 text-status-success-fg" aria-hidden="true" />
                    <span>Policy Version 1.0 Accepted (Act 843)</span>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-1.5 py-3 sm:grid-cols-12 sm:items-center sm:gap-4">
                  <div className="sm:col-span-4">
                    <span className="block text-caption font-semibold text-earth">
                      Data Residency
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-caption text-earth sm:col-span-8">
                    <Globe className="h-3.5 w-3.5 text-status-info-fg" aria-hidden="true" />
                    <span>Africa/Accra</span>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-1.5 py-3 sm:grid-cols-12 sm:items-center sm:gap-4">
                  <div className="sm:col-span-4">
                    <span className="block text-caption font-semibold text-earth">
                      Privacy Notice
                    </span>
                  </div>
                  <div className="sm:col-span-8">
                    <Link
                      to="/privacy"
                      className="inline-flex items-center gap-1.5 text-caption font-semibold text-status-info-fg hover:underline"
                    >
                      <span>Read FindStay Privacy Notice</span>
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              </section>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
};

export default ProfilePage;
