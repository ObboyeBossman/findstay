import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Heart, X } from '../components/icons';
import { StayGridSkeleton } from '../components/PortalShimmers';
import { StayCard } from '../components/StayCard';
import { EmptyState, InlineError } from '../components/ui';
import { useAuth } from '../features/identity/AuthContext';
import { useWishlist } from '../features/listing/useWishlist';

const WISHLIST_INTRO_SEEN_KEY = 'findstay:wishlist-intro-seen:v1';

function hasSeenIntro(): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    return window.localStorage.getItem(WISHLIST_INTRO_SEEN_KEY) === '1';
  } catch {
    return false;
  }
}

function markIntroSeen(): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(WISHLIST_INTRO_SEEN_KEY, '1');
  } catch {
    // Ignore storage errors
  }
}

export const WishlistsPage: React.FC = () => {
  const { session } = useAuth();
  const navigate = useNavigate();
  const { items, savedIds, loading, error, toggleSaved, refresh } = useWishlist();
  const [showIntroModal, setShowIntroModal] = useState<boolean>(() => !hasSeenIntro());

  const dismissIntro = () => {
    markIntroSeen();
    setShowIntroModal(false);
  };

  useEffect(() => {
    if (session?.access_token) {
      void refresh();
    }
  }, [refresh, session?.access_token]);

  useEffect(() => {
    if (!showIntroModal || loading || items.length > 0) return;
    markIntroSeen();
  }, [showIntroModal, loading, items.length]);

  useEffect(() => {
    if (!showIntroModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') dismissIntro();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showIntroModal]);

  return (
    <div className="relative w-full min-w-0 py-6 sm:py-8">
      {/* Logged-out View */}
      {!session ? (
        <section className="mx-auto flex min-h-80 w-full max-w-md flex-col items-center justify-center px-4 text-center">
          <h1
            aria-label="Wishlists"
            className="font-display text-heading-5 font-bold tracking-tight text-earth"
          >
            W
            <span className="relative inline-block" aria-hidden="true">
              ı
              <Heart className="absolute left-1/2 top-0.5 h-2 w-2 -translate-x-1/2 fill-terracotta text-terracotta" />
            </span>
            shlists
          </h1>

          <div className="mt-4 flex w-full flex-col items-center space-y-5">
            <div className="space-y-2">
              <h2 className="font-display text-subtitle font-semibold text-earth">
                Log in to view your wishlists
              </h2>
              <p className="mx-auto max-w-sm text-body-2 leading-relaxed text-earth/70">
                You can save, view, and organize your favorite hostels, apartments, and stays
                once you&apos;re logged in.
              </p>
            </div>

            <div className="flex w-full flex-col items-center space-y-3.5">
              <Link
                to="/auth/sign-in"
                state={{ from: '/wishlists' }}
                className="inline-flex min-h-touch w-full max-w-xs items-center justify-center rounded-full bg-terracotta-dark px-8 py-3 text-body-2 font-semibold text-on-brand shadow-sm transition-colors hover:bg-earth"
              >
                Log in
              </Link>

              <p className="text-caption text-earth/70">
                Don&apos;t have an account yet?{' '}
                <Link
                  to="/auth/sign-up"
                  state={{ from: '/wishlists' }}
                  className="font-semibold text-terracotta-dark underline underline-offset-4 hover:text-earth"
                >
                  Sign up
                </Link>
              </p>
            </div>
          </div>
        </section>
      ) : (
        <section className="w-full space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-baseline gap-2.5">
              <h1
                aria-label="Wishlists"
                className="font-display text-heading-4 font-bold tracking-tight text-earth sm:text-heading-3"
              >
                Wishlists
              </h1>
              {!loading ? (
                <span className="rounded-full border border-border-subtle bg-surface-card px-2.5 py-0.5 text-micro font-semibold text-earth/75">
                  {items.length} {items.length === 1 ? 'stay' : 'stays'}
                </span>
              ) : null}
            </div>

            <Link
              to="/"
              className="inline-flex items-center gap-1.5 rounded-full border border-border-subtle bg-surface-card px-3.5 py-1.5 text-caption font-semibold text-earth shadow-sm transition-colors hover:bg-surface-hover"
            >
              <span>Explore stays</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          {error ? (
            <div className="space-y-3">
              <InlineError id="wishlists-load-error" message={error} />
              <button
                type="button"
                onClick={() => void refresh()}
                className="inline-flex items-center rounded-full border border-border-subtle bg-surface-card px-4 py-1.5 text-caption font-semibold text-earth hover:bg-surface-hover"
              >
                Retry
              </button>
            </div>
          ) : null}

          {loading ? (
            <StayGridSkeleton cards={4} />
          ) : items.length === 0 ? (
            <div className="mx-auto max-w-md py-8">
              <EmptyState
                icon={Heart}
                title="No saved stays yet"
                description="Tap the heart icon on any stay while browsing to save your favorites here."
                actionLabel="Explore stays"
                onAction={() => navigate('/')}
              />
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 md:grid-cols-3 xl:grid-cols-4">
              {items.map((stay) => (
                <StayCard
                  key={stay.propertyId}
                  stay={stay}
                  isSaved={Boolean(savedIds[stay.propertyId])}
                  onToggleSaved={(s, e) => void toggleSaved(s, e)}
                />
              ))}
            </div>
          )}
        </section>
      )}

      {/* First-visit "Save your favorites in one place" Intro Modal */}
      {showIntroModal && items.length === 0 && !loading ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="wishlist-intro-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) dismissIntro();
          }}
          className="fixed inset-0 z-overlay flex items-center justify-center bg-earth/45 p-4 backdrop-blur"
        >
          <div className="relative w-full max-w-sm rounded-3xl bg-surface-card p-6 text-center shadow-2xl sm:p-8">
            <button
              type="button"
              onClick={dismissIntro}
              aria-label="Close wishlist tip"
              className="absolute right-4 top-4 inline-flex h-8 w-8 items-center justify-center rounded-full bg-surface-hover text-earth/75 transition-colors hover:bg-surface-muted hover:text-earth"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>

            <div className="relative mx-auto mb-6 mt-2 h-28 w-28">
              <div className="h-full w-full overflow-hidden rounded-2xl border border-border-subtle bg-surface-muted shadow-md">
                <img
                  src="/stays/chapel-hill-suite.jpg"
                  alt="Saved stay preview"
                  className="h-full w-full object-cover"
                />
              </div>
              <span className="absolute -right-2 -top-2 flex h-9 w-9 items-center justify-center rounded-full bg-surface-card shadow-md">
                <Heart
                  className="h-4 w-4 fill-terracotta text-terracotta"
                  aria-hidden="true"
                />
              </span>
            </div>

            <h2
              id="wishlist-intro-title"
              className="font-display text-subtitle font-bold text-earth"
            >
              Save your favorites in one place
            </h2>

            <p className="mx-auto mt-2 max-w-xs text-caption text-earth/70">
              Tap the heart icon as you browse to save stays and experiences to a wishlist.
            </p>

            <button
              type="button"
              onClick={dismissIntro}
              className="mt-6 inline-flex min-h-touch w-full items-center justify-center rounded-xl bg-earth px-6 py-3 text-body-2 font-semibold text-on-brand shadow-sm transition-colors hover:bg-olive"
            >
              Got it
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
};
