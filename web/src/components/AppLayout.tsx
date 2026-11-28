import React, { useState } from 'react';
import {
  Building2,
  LogOut,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import { Link, NavLink, Outlet, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../features/identity';
import { NotificationBell } from '../features/notification';
import { BrandMark } from './BrandMark';
import { SystemStatus } from './SystemStatus';
import { useToast } from './ui';

/**
 * Marketplace guest layout: clean Airbnb-style sticky top navigation bar with live
 * search, role-aware Owner/Admin portal links, notification bell, account controls,
 * and customer-ready footer.
 */
export const AppLayout: React.FC = () => {
  const { showToast } = useToast();
  const {
    session,
    sessionContext,
    canAccessOwnerPortal,
    canAccessAdminPortal,
    signOut,
  } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [searchText, setSearchText] = useState(() => searchParams.get('q') ?? '');

  React.useEffect(() => {
    setSearchText(searchParams.get('q') ?? '');
  }, [searchParams]);

  const [cachedAvatar, setCachedAvatar] = React.useState<string>(() => {
    return localStorage.getItem('findstay_profile_avatar') || '';
  });

  React.useEffect(() => {
    const handleAvatarChange = () => {
      setCachedAvatar(
        localStorage.getItem('findstay_profile_avatar') ||
          sessionContext?.profile.avatarUrl ||
          '',
      );
    };
    window.addEventListener('findstay-avatar-changed', handleAvatarChange);
    return () =>
      window.removeEventListener('findstay-avatar-changed', handleAvatarChange);
  }, [sessionContext]);

  const handleSignOut = async () => {
    await signOut();
    showToast({ variant: 'info', title: 'Signed out' });
    navigate('/');
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = searchText.trim();
    if (trimmed) {
      navigate(`/?q=${encodeURIComponent(trimmed)}`);
    } else {
      navigate('/');
    }
  };

  const clearSearch = () => {
    setSearchText('');
    navigate('/');
  };

  const displayName =
    sessionContext?.profile.fullName ||
    session?.user.email?.split('@')[0] ||
    'Account';

  return (
    <div className="flex min-h-screen w-full flex-col overflow-x-hidden bg-canvas text-earth">
      {/* Sticky Airbnb-style Marketplace Header */}
      <header className="sticky top-0 z-sticky border-b border-border-subtle bg-surface-card/95 backdrop-blur">
        <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:flex-nowrap lg:gap-6">
          {/* Brand */}
          <div className="shrink-0">
            <BrandMark />
          </div>

          {/* Interactive Search Pill */}
          <form
            onSubmit={handleSearchSubmit}
            role="search"
            aria-label="Search Takoradi stays"
            className="order-3 flex w-full items-center gap-2 rounded-full border border-border-subtle bg-surface-card p-1.5 pl-4 shadow-sm transition-shadow focus-within:border-olive focus-within:shadow-md lg:order-2 lg:max-w-xl"
          >
            <input
              type="search"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Search Takoradi areas, villas, apartments, Wi-Fi..."
              aria-label="Search stays by name, Takoradi area, or amenity"
              className="min-w-0 flex-1 bg-surface-card text-caption text-earth placeholder:text-earth/55 focus:outline-none sm:text-body-2"
            />
            {searchText ? (
              <button
                type="button"
                onClick={clearSearch}
                aria-label="Clear search"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full text-earth/60 transition-colors hover:bg-surface-hover hover:text-earth"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : null}
            <button
              type="submit"
              aria-label="Search stays"
              className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-olive px-4 text-caption font-semibold text-on-brand transition-colors hover:bg-olive-hover"
            >
              <Search className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Search</span>
            </button>
          </form>

          {/* Right Actions & Account */}
          <div className="order-2 flex shrink-0 items-center gap-2 lg:order-3">
            {canAccessOwnerPortal ? (
              <NavLink
                to="/owner"
                className="inline-flex min-h-touch items-center gap-1.5 rounded-full px-3.5 py-2 text-caption font-semibold text-earth transition-colors hover:bg-surface-hover"
              >
                <Building2 className="h-4 w-4 text-olive" aria-hidden="true" />
                <span className="hidden sm:inline">Switch to hosting</span>
              </NavLink>
            ) : null}

            {canAccessAdminPortal ? (
              <NavLink
                to="/admin"
                className="inline-flex min-h-touch items-center gap-1.5 rounded-full bg-ivory px-3.5 py-2 text-caption font-semibold text-earth transition-colors hover:bg-surface-muted"
              >
                <ShieldCheck className="h-4 w-4 text-terracotta-dark" aria-hidden="true" />
                <span className="hidden sm:inline">Admin</span>
              </NavLink>
            ) : null}

            {!session ? (
              <div className="flex items-center gap-2">
                <Link
                  to="/auth/sign-in"
                  className="inline-flex min-h-touch items-center rounded-full px-3.5 py-2 text-caption font-semibold text-earth transition-colors hover:bg-surface-hover"
                >
                  Log in
                </Link>
                <Link
                  to="/auth/sign-up"
                  className="inline-flex min-h-touch items-center rounded-full bg-earth px-4 py-2 text-caption font-semibold text-on-brand transition-colors hover:bg-olive"
                >
                  Sign up
                </Link>
              </div>
            ) : (
              <div className="flex items-center gap-1.5">
                <NotificationBell />

                <NavLink
                  to="/profile"
                  aria-label={`Profile for ${displayName}`}
                  className="inline-flex min-h-touch items-center gap-2 rounded-full border border-border-subtle bg-surface-card py-1 pl-1.5 pr-3 text-caption font-semibold text-earth shadow-sm transition-colors hover:bg-surface-hover"
                >
                  {cachedAvatar ? (
                    <img
                      src={cachedAvatar}
                      alt={displayName}
                      className="h-8 w-8 rounded-full object-cover"
                    />
                  ) : (
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-olive text-micro font-bold text-on-brand">
                      {displayName.slice(0, 2).toUpperCase()}
                    </span>
                  )}
                  <span className="hidden max-w-28 truncate md:inline">
                    {displayName.split(' ')[0]}
                  </span>
                </NavLink>

                <button
                  type="button"
                  onClick={handleSignOut}
                  aria-label="Sign out"
                  title="Sign out"
                  className="inline-flex min-h-touch min-w-touch items-center justify-center rounded-full text-earth/70 transition-colors hover:bg-surface-hover hover:text-earth"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:py-8">
        <Outlet />
      </main>

      <footer className="border-t border-border-subtle bg-ivory/70">
        <div className="mx-auto flex w-full max-w-7xl flex-col gap-4 px-4 py-6 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-caption text-earth/75">
            <span className="font-semibold text-earth">© 2026 FindStay Ghana</span>
            <Link to="/privacy" className="hover:text-olive hover:underline">
              Privacy Notice (Act 843)
            </Link>
            {canAccessOwnerPortal ? (
              <Link to="/owner" className="hover:text-olive hover:underline">
                Owner Portal
              </Link>
            ) : (
              <Link to="/auth/sign-up" className="hover:text-olive hover:underline">
                List your property
              </Link>
            )}
            {canAccessAdminPortal ? (
              <Link to="/admin" className="hover:text-olive hover:underline">
                Admin Portal
              </Link>
            ) : null}
          </div>
          <SystemStatus />
        </div>
      </footer>
    </div>
  );
};
