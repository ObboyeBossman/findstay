import React, { useEffect, useState } from 'react';
import { Heart, X } from '../components/icons';
import { Link } from 'react-router-dom';
import { EmptyState } from '../components/ui';
import { useAuth } from '../features/identity';

export const WishlistsPage: React.FC = () => {
  const { session } = useAuth();
  const [showIntroModal, setShowIntroModal] = useState<boolean>(true);

  const dismissIntro = () => {
    setShowIntroModal(false);
  };

  useEffect(() => {
    if (!showIntroModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') dismissIntro();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showIntroModal]);

  return (
    <div className="relative flex min-h-96 flex-col items-center justify-center px-4 py-12 sm:py-20">
      {/* Main Wishlists Content (clean, open canvas, centered) */}
      <section className="mx-auto flex w-full max-w-md flex-col items-center text-center">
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

        {!session ? (
          <div className="mt-4 flex w-full flex-col items-center space-y-6">
            <div className="space-y-2">
              <h2 className="font-display text-subtitle font-semibold text-earth">
                Log in to view your wishlists
              </h2>
              <p className="mx-auto max-w-sm text-body-2 leading-relaxed text-earth/70">
                You can save, view, and organize your favorite hostels, apartments, and stays
                once you&apos;re logged in.
              </p>
            </div>

            <div className="flex w-full flex-col items-center space-y-4">
              <Link
                to="/auth/sign-in"
                className="inline-flex min-h-touch w-full max-w-xs items-center justify-center rounded-full bg-terracotta-dark px-8 py-3 text-body-2 font-semibold text-on-brand shadow-sm transition-colors hover:bg-earth"
              >
                Log in
              </Link>

              <p className="text-caption text-earth/70">
                Don&apos;t have an account yet?{' '}
                <Link
                  to="/auth/sign-up"
                  className="font-semibold text-terracotta-dark underline underline-offset-4 hover:text-earth"
                >
                  Sign up
                </Link>
              </p>
            </div>
          </div>
        ) : (
          <div className="mt-6 w-full">
            <EmptyState
              icon={Heart}
              title="No saved stays yet"
              description="Tap the heart icon on any stay while browsing to save your favorites here."
              actionLabel="Explore stays"
              onAction={() => {
                window.location.href = '/';
              }}
            />
          </div>
        )}
      </section>

      {/* "Save your favorites in one place" Intro Modal */}
      {showIntroModal ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="wishlist-intro-title"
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

            {/* Centered Preview Image + Floating Heart Badge */}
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
