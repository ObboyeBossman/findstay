import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Building2,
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
import type { PlatformRole, Profile } from './types';

type ProfileTab =
  | 'profile'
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
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'organisation', label: 'Organisation', icon: Building2 },
  { id: 'security', label: 'Security', icon: KeyRound },
  { id: 'privacy', label: 'Privacy & Consent', icon: Shield },
];

function getInitials(name: string): string {
  if (!name) return 'FS';
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }
  return name.slice(0, 2).toUpperCase();
}

function normalizeTabParam(raw: string | null): ProfileTab {
  if (raw === 'notifications' || raw === 'organisation' || raw === 'security' || raw === 'privacy') {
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
      setPhone(sessionContext.profile.phone || parsedLocal?.phone || '');
      setPreferredLanguage(sessionContext.profile.preferredLanguage || 'en');
      setAvatarUrl(savedAvatar || sessionContext.profile.avatarUrl || '');
    } else {
      setFullName(parsedLocal?.fullName || 'FindStay Member');
      setPhone(parsedLocal?.phone || '+233241234567');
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
    if (!val || val.trim() === '') {
      setPhoneError(null);
      return true;
    }
    if (!GHANA_PHONE_REGEX.test(val.trim())) {
      setPhoneError('Must be a Ghana E.164 number (e.g. +233241234567)');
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

    setSaving(true);
    try {
      localStorage.setItem(
        LOCAL_PROFILE_KEY,
        JSON.stringify({ fullName: trimmedFullName, phone: phone.trim() }),
      );

      if (session?.access_token) {
        await apiFetch<Profile>('/me', {
          method: 'PATCH',
          accessToken: session.access_token,
          body: JSON.stringify({
            fullName: trimmedFullName,
            phone: phone.trim() ? phone.trim() : null,
            avatarUrl: avatarUrl.trim() ? avatarUrl.trim() : null,
            preferredLanguage: preferredLanguage.trim() || 'en',
          }),
        });
        await refreshSessionContext();
      }

      showToast({
        variant: 'success',
        title: 'Account updated',
        message: 'Your FindStay account details have been saved.',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to update account';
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
          err instanceof Error
            ? err.message
            : 'Unable to upgrade your account right now. Please try again.',
      });
    } finally {
      setUpgradingToOwner(false);
    }
  };

  const handleSendPasswordReset = async () => {
    if (!activeEmail || resetLoading) return;
    setResetError(null);
    setResetLoading(true);
    try {
      if (supabase) {
        const { error } = await supabase.auth.resetPasswordForEmail(activeEmail);
        if (error) throw error;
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
      const msg = err instanceof Error ? err.message : 'Could not send reset code';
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
    setResetLoading(true);
    try {
      if (supabase && activeEmail) {
        const { error } = await supabase.auth.verifyOtp({
          email: activeEmail,
          token: resetOtp,
          type: 'recovery',
        });
        if (error) {
          setResetError(error.message);
          showToast({ variant: 'error', title: 'Invalid code', message: error.message });
          return;
        }
      }
      setPasswordErrors({});
      setResetStage('new-password');
      showToast({
        variant: 'success',
        title: 'Code verified',
        message: 'Enter and confirm your new password.',
      });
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

    setResetLoading(true);
    setResetError(null);
    try {
      if (supabase) {
        const { error } = await supabase.auth.updateUser({ password: newPassword });
        if (error) {
          setPasswordErrors({ password: error.message });
          return;
        }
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
    } finally {
      setResetLoading(false);
    }
  };

  const inputClass =
    'min-h-touch w-full rounded-xl border border-border-subtle bg-canvas px-3.5 py-2.5 text-body-2 text-earth placeholder:text-earth/45 focus:border-status-info-border focus:outline-none focus:ring-2 focus:ring-status-info-border/25';

  const activeNavTitle = SETTINGS_NAV.find((item) => item.id === activeTab)?.label ?? 'Account';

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

      <div className="overflow-hidden rounded-2xl border border-border-subtle bg-surface-card shadow-sm sm:rounded-3xl">
        <div className={inPortalShell ? 'block' : 'grid grid-cols-1 lg:grid-cols-12'}>
          {/* Left Secondary Settings Rail (only when standalone outside PortalShell) */}
          {!inPortalShell ? (
            <aside
              aria-label="Settings sections"
              className="border-b border-border-subtle bg-ivory/75 p-4 sm:p-5 lg:col-span-3 lg:border-b-0 lg:border-r"
            >
              <h1 className="px-3 pb-3 font-display text-heading-5 font-semibold tracking-tight text-earth">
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
                    className="inline-flex min-h-touch w-full items-center justify-between rounded-xl border border-border-subtle bg-surface-card px-3 py-2 text-caption font-semibold text-earth transition-colors hover:border-earth/40 hover:bg-surface-hover"
                  >
                    <span>{isAdmin ? 'Admin Portal' : 'Owner Portal'}</span>
                    <ExternalLink className="h-3.5 w-3.5 text-earth/60" aria-hidden="true" />
                  </Link>
                </div>
              ) : null}
            </aside>
          ) : null}

          {/* Right Account / Settings Pane */}
          <div className={`min-w-0 bg-surface-card ${inPortalShell ? '' : 'lg:col-span-9'}`}>
            {/* Clean Top Header Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle px-4 py-3 sm:gap-3 sm:px-8 sm:py-4">
              <h2 className="font-display text-body-1 font-semibold text-earth sm:text-heading-5">
                {activeNavTitle}
              </h2>
              <StatusBadge variant="info" label={`${activeRole} Member`} />
            </div>

            {activeTab === 'profile' ? (
              <form onSubmit={handleSaveProfile} className="space-y-5 p-4 sm:space-y-8 sm:p-8">
                {/* Circular Profile Picture Upload Block */}
                <div className="flex items-center gap-3.5 sm:gap-5">
                  {avatarUrl ? (
                    <img
                      src={avatarUrl}
                      alt={trimmedFullName}
                      className="h-14 w-14 shrink-0 rounded-full border border-border-subtle object-cover shadow-sm sm:h-20 sm:w-20"
                    />
                  ) : (
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-olive font-display text-body-1 font-bold text-on-brand shadow-sm sm:h-20 sm:w-20 sm:text-heading-5">
                      {getInitials(trimmedFullName)}
                    </div>
                  )}

                  <div className="min-w-0 flex-1 space-y-1.5 sm:space-y-2">
                    <p className="text-caption font-semibold text-earth sm:text-body-2">Profile Picture</p>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 rounded-full bg-status-info-border px-3 py-1.5 text-micro font-semibold text-earth shadow-sm transition-colors hover:bg-status-info-fg hover:text-on-brand sm:px-3.5 sm:text-caption"
                      >
                        <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Upload</span>
                      </button>
                      <button
                        type="button"
                        disabled={!avatarUrl}
                        onClick={handleRemovePhoto}
                        className="inline-flex items-center gap-1.5 rounded-full border border-border-subtle bg-canvas px-3 py-1.5 text-micro font-semibold text-earth transition-colors hover:border-earth/40 hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-45 sm:px-3.5 sm:text-caption"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Remove</span>
                      </button>
                    </div>
                    <p className="text-nano text-earth/60 sm:text-caption">
                      PNG, JPEG or WebP under 5MB.
                    </p>
                  </div>
                </div>

                {/* Stacked single-column fields */}
                <div className="space-y-4 border-t border-border-subtle/75 pt-5 sm:space-y-7 sm:pt-7">
                  <div>
                    <label
                      htmlFor="account-full-name"
                      className="mb-2 block text-caption font-semibold text-earth"
                    >
                      Full Name
                    </label>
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

                  <div>
                    <label className="mb-2 block text-caption font-semibold text-earth">
                      Email
                    </label>
                    <div className="flex min-h-touch flex-wrap items-center justify-between gap-2 rounded-xl border border-border-subtle bg-ivory/70 px-3 py-2 sm:px-3.5">
                      <span className="min-w-0 truncate font-mono text-caption text-earth sm:text-body-2">
                        {activeEmail}
                      </span>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <StatusBadge variant="success" label="Verified" icon={CheckCircle2} />
                        <Lock className="h-3.5 w-3.5 text-earth/45" aria-hidden="true" />
                      </div>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="account-phone"
                      className="mb-2 block text-caption font-semibold text-earth"
                    >
                      Ghana Phone Number
                    </label>
                    <input
                      id="account-phone"
                      type="tel"
                      value={phone}
                      onChange={(e) => {
                        setPhone(e.target.value);
                        if (phoneError) validatePhone(e.target.value);
                      }}
                      placeholder="+233241234567"
                      aria-invalid={phoneError ? 'true' : undefined}
                      className={`${inputClass} font-mono`}
                    />
                    <InlineError id="account-phone-error" message={phoneError ?? undefined} />
                  </div>

                  <div>
                    <label
                      htmlFor="account-language"
                      className="mb-2 block text-caption font-semibold text-earth"
                    >
                      Preferred Language
                    </label>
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

                  <div>
                    <label className="mb-2 block text-caption font-semibold text-earth">
                      Currency &amp; Region
                    </label>
                    <div className="flex min-h-touch items-center justify-between rounded-xl border border-border-subtle bg-ivory/70 px-3.5 py-2 text-body-2 text-earth">
                      <span>Ghana Cedis (GH₵)</span>
                      <span className="text-micro font-semibold text-earth/60">Africa/Accra</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2.5 border-t border-border-subtle/75 pt-5">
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
                    className="inline-flex items-center justify-center rounded-full bg-status-info-border px-4 py-1.5 text-caption font-semibold text-earth shadow-sm transition-colors hover:bg-status-info-fg hover:text-on-brand disabled:opacity-50"
                  >
                    {saving ? 'Saving...' : 'Save'}
                  </button>
                </div>
              </form>
            ) : null}

            {activeTab === 'notifications' ? (
              <section className="divide-y divide-border-subtle/75 p-4 sm:p-8">
                <div className="flex items-center justify-between gap-4 pb-5">
                  <div>
                    <p className="text-body-2 font-semibold text-earth">Email Notifications</p>
                    <p className="mt-0.5 text-caption text-earth/65">
                      Receive booking confirmations, payment receipts, and lease summaries.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    aria-label="Email Notifications"
                    checked={emailAlerts}
                    onChange={(e) => setEmailAlerts(e.target.checked)}
                    className="h-4 w-4 shrink-0 rounded border-border-subtle accent-status-info-fg"
                  />
                </div>

                <div className="flex items-center justify-between gap-4 py-5">
                  <div>
                    <p className="text-body-2 font-semibold text-earth">SMS Check-In Alerts</p>
                    <p className="mt-0.5 text-caption text-earth/65">
                      Urgent arrival codes and reservation updates sent to your Ghana number.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    aria-label="SMS Check-In Alerts"
                    checked={smsAlerts}
                    onChange={(e) => setSmsAlerts(e.target.checked)}
                    className="h-4 w-4 shrink-0 rounded border-border-subtle accent-status-info-fg"
                  />
                </div>

                <div className="flex items-center justify-between gap-4 pt-5">
                  <div>
                    <p className="text-body-2 font-semibold text-earth">In-App Inbox Alerts</p>
                    <p className="mt-0.5 text-caption text-earth/65">
                      Keep live updates and unread badges visible inside FindStay.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    aria-label="In-App Inbox Alerts"
                    checked={inAppAlerts}
                    onChange={(e) => setInAppAlerts(e.target.checked)}
                    className="h-4 w-4 shrink-0 rounded border-border-subtle accent-status-info-fg"
                  />
                </div>
              </section>
            ) : null}

            {activeTab === 'organisation' ? (
              <section className="space-y-5 p-4 sm:space-y-6 sm:p-8">
                <div className="rounded-2xl border border-border-subtle bg-ivory/60 p-5">
                  <p className="text-caption font-semibold text-earth/60">Current Workspace</p>
                  <p className="mt-1 font-display text-heading-5 font-semibold text-earth">
                    {orgName}
                  </p>
                  <p className="mt-1 text-caption text-earth/70">
                    {isOwnerOrStaff
                      ? 'Full access to property listings, availability calendars, and team staff invitations.'
                      : 'Personal Guest Account — browse and book verified homes across Ghana.'}
                  </p>
                </div>

                {canUpgradeToOwner ? (
                  <div className="flex flex-col gap-4 rounded-2xl border border-status-info-border/50 bg-status-info-bg/40 p-5 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="text-body-2 font-semibold text-earth">
                        Activate Property Owner Workspace
                      </p>
                      <p className="mt-0.5 text-caption text-earth/75">
                        Create your owner organisation, verify your Ghana Card, and list properties.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={upgradingToOwner}
                      aria-busy={upgradingToOwner}
                      onClick={() => void handleBecomeOwner()}
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-status-info-border px-3.5 py-1.5 text-caption font-semibold text-earth shadow-sm transition-colors hover:bg-status-info-fg hover:text-on-brand disabled:opacity-50"
                    >
                      <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {upgradingToOwner ? 'Activating…' : 'Become owner'}
                      </span>
                    </button>
                  </div>
                ) : null}

                <div className="flex flex-wrap gap-2">
                  <Link
                    to="/"
                    className="inline-flex items-center gap-1.5 rounded-full border border-border-subtle bg-canvas px-3.5 py-1.5 text-caption font-semibold text-earth transition-colors hover:border-earth/40 hover:bg-surface-hover"
                  >
                    <span>Marketplace</span>
                    <ExternalLink className="h-3.5 w-3.5 text-earth/60" aria-hidden="true" />
                  </Link>
                  {isOwnerOrStaff ? (
                    <Link
                      to="/owner"
                      className="inline-flex items-center gap-1.5 rounded-full border border-border-subtle bg-canvas px-3.5 py-1.5 text-caption font-semibold text-earth transition-colors hover:border-earth/40 hover:bg-surface-hover"
                    >
                      <span>Owner</span>
                      <ExternalLink className="h-3.5 w-3.5 text-earth/60" aria-hidden="true" />
                    </Link>
                  ) : null}
                  {isAdmin ? (
                    <Link
                      to="/admin"
                      className="inline-flex items-center gap-1.5 rounded-full border border-border-subtle bg-canvas px-3.5 py-1.5 text-caption font-semibold text-earth transition-colors hover:border-earth/40 hover:bg-surface-hover"
                    >
                      <span>Admin</span>
                      <ExternalLink className="h-3.5 w-3.5 text-earth/60" aria-hidden="true" />
                    </Link>
                  ) : null}
                </div>
              </section>
            ) : null}

            {activeTab === 'security' ? (
              <section className="space-y-5 p-4 sm:space-y-6 sm:p-8">
                <div>
                  <h3 className="font-display text-body-1 font-semibold text-earth">
                    Password
                  </h3>
                  <p className="mt-0.5 text-caption text-earth/65">
                    Verify a 6-digit OTP sent to{' '}
                    <span className="font-medium text-earth">{activeEmail}</span> to change your
                    password.
                  </p>
                </div>

                {resetError ? <InlineError id="security-reset-error" message={resetError} /> : null}

                {resetStage === 'idle' ? (
                  <div className="flex flex-col gap-4 rounded-2xl border border-border-subtle bg-ivory/60 p-5 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="text-body-2 font-semibold text-earth">Account password</p>
                      <p className="mt-0.5 text-caption text-earth/65">
                        We will email a single-use 6-digit verification code before updating.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={resetLoading}
                      onClick={() => void handleSendPasswordReset()}
                      className="inline-flex min-h-touch shrink-0 items-center gap-2 rounded-full bg-status-info-border px-5 py-2 text-caption font-semibold text-earth shadow-sm transition-colors hover:bg-status-info-fg hover:text-on-brand disabled:opacity-50"
                    >
                      <KeyRound className="h-4 w-4" aria-hidden="true" />
                      <span>{resetLoading ? 'Sending code...' : 'Change Password'}</span>
                    </button>
                  </div>
                ) : null}

                {resetStage === 'otp' ? (
                  <form
                    onSubmit={handleVerifyResetOtp}
                    className="max-w-md space-y-4 rounded-2xl border border-border-subtle bg-ivory/55 p-5"
                  >
                    <div>
                      <p className="text-body-2 font-semibold text-earth">
                        Enter 6-digit verification code
                      </p>
                      <p className="mt-0.5 text-caption text-earth/65">
                        Sent to <span className="font-medium text-earth">{activeEmail}</span>
                      </p>
                    </div>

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
                          className="min-h-touch w-full rounded-xl border border-border-subtle bg-canvas text-center text-body-2 font-semibold text-earth focus:border-status-info-border focus:outline-none focus:ring-2 focus:ring-status-info-border/25"
                        />
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        type="submit"
                        disabled={resetLoading || resetOtp.length !== 6}
                        className="inline-flex min-h-touch items-center justify-center rounded-full bg-status-info-border px-5 py-2 text-caption font-semibold text-earth shadow-sm transition-colors hover:bg-status-info-fg hover:text-on-brand disabled:opacity-50"
                      >
                        {resetLoading ? 'Verifying...' : 'Verify Code'}
                      </button>
                      <button
                        type="button"
                        disabled={resetCooldown > 0 || resetLoading}
                        onClick={() => void handleSendPasswordReset()}
                        className="inline-flex min-h-touch items-center justify-center rounded-full border border-border-subtle bg-canvas px-4 py-2 text-caption font-semibold text-earth transition-colors hover:bg-surface-hover disabled:opacity-50"
                      >
                        {resetCooldown > 0 ? `Resend (${resetCooldown}s)` : 'Resend code'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setResetStage('idle');
                          setResetError(null);
                        }}
                        className="inline-flex min-h-touch items-center justify-center rounded-full px-3 py-2 text-caption font-medium text-earth/70 hover:text-earth"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                ) : null}

                {resetStage === 'new-password' ? (
                  <form
                    onSubmit={handleUpdatePassword}
                    noValidate
                    className="max-w-md space-y-4 rounded-2xl border border-border-subtle bg-ivory/55 p-5"
                  >
                    <div>
                      <p className="text-body-2 font-semibold text-earth">Set a new password</p>
                      <p className="mt-0.5 text-caption text-earth/65">
                        At least 8 characters with uppercase, lowercase, and a number.
                      </p>
                    </div>

                    <div>
                      <label
                        htmlFor="security-new-password"
                        className="mb-1.5 block text-caption font-semibold text-earth"
                      >
                        New Password
                      </label>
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
                          className={`${inputClass} pr-11`}
                        />
                        <button
                          type="button"
                          onClick={() => setShowNewPassword((v) => !v)}
                          aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-1.5 top-1/2 inline-flex min-h-touch min-w-touch -translate-y-1/2 items-center justify-center rounded-lg text-earth/60 hover:text-earth"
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

                    <div>
                      <label
                        htmlFor="security-confirm-password"
                        className="mb-1.5 block text-caption font-semibold text-earth"
                      >
                        Confirm New Password
                      </label>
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

                    <div className="flex flex-wrap items-center gap-2.5 pt-1">
                      <button
                        type="submit"
                        disabled={resetLoading}
                        className="inline-flex min-h-touch items-center justify-center rounded-full bg-status-info-border px-5 py-2 text-caption font-semibold text-earth shadow-sm transition-colors hover:bg-status-info-fg hover:text-on-brand disabled:opacity-50"
                      >
                        {resetLoading ? 'Updating...' : 'Update Password'}
                      </button>
                      <button
                        type="button"
                        disabled={resetLoading}
                        onClick={() => {
                          setResetStage('idle');
                          setNewPassword('');
                          setConfirmNewPassword('');
                          setPasswordErrors({});
                        }}
                        className="inline-flex min-h-touch items-center justify-center rounded-full px-3 py-2 text-caption font-medium text-earth/70 hover:text-earth"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                ) : null}
              </section>
            ) : null}

            {activeTab === 'privacy' ? (
              <section className="divide-y divide-border-subtle/75 p-6 sm:p-8">
                <div className="pb-5">
                  <div className="flex items-center gap-2 text-body-2 font-semibold text-earth">
                    <Check className="h-4 w-4 text-status-success-fg" aria-hidden="true" />
                    <span>Policy Version 1.0 Accepted</span>
                  </div>
                  <p className="mt-1 text-caption text-earth/65">
                    Consent recorded under the Ghana Data Protection Act 2012 (Act 843).
                  </p>
                </div>

                <div className="py-5">
                  <div className="flex items-center gap-2 text-body-2 font-semibold text-earth">
                    <Globe className="h-4 w-4 text-status-info-fg" aria-hidden="true" />
                    <span>Data Residency: Africa/Accra</span>
                  </div>
                  <p className="mt-1 text-caption text-earth/65">
                    Verification documents are encrypted and restricted to authorised platform
                    reviewers.
                  </p>
                </div>

                <div className="pt-5">
                  <Link
                    to="/privacy"
                    className="inline-flex items-center gap-1.5 text-body-2 font-semibold text-status-info-fg hover:underline"
                  >
                    <span>Read full FindStay Privacy Notice</span>
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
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
