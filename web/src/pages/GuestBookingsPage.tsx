import React from 'react';
import { Link } from 'react-router-dom';
import { CalendarCheck2 } from '../components/icons';
import { useAuth } from '../features/identity/AuthContext';
import { GuestBookingHistorySection } from '../features/identity/GuestBookingHistorySection';

/**
 * Top-level guest bookings / trips page (`/bookings`).
 * Separated from Account Settings so guests can track requests, escrow payments,
 * and upcoming stays directly from the main navigation.
 */
export const GuestBookingsPage: React.FC = () => {
  const { session } = useAuth();

  return (
    <div className="relative w-full min-w-0 py-6 sm:py-8">
      {!session ? (
        <section className="mx-auto flex min-h-80 w-full max-w-md flex-col items-center justify-center px-4 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-surface-muted text-earth">
            <CalendarCheck2 className="h-6 w-6" aria-hidden="true" />
          </div>

          <h1 className="mt-4 font-display text-heading-5 font-bold tracking-tight text-earth">
            Bookings
          </h1>

          <div className="mt-3 flex w-full flex-col items-center space-y-5">
            <div className="space-y-2">
              <h2 className="font-display text-subtitle font-semibold text-earth">
                Log in to view your bookings
              </h2>
              <p className="mx-auto max-w-sm text-body-2 leading-relaxed text-earth/70">
                Track booking requests, complete escrow payments, and manage your upcoming
                stays once you&apos;re logged in.
              </p>
            </div>

            <div className="flex w-full flex-col items-center space-y-3.5">
              <Link
                to="/auth/sign-in?redirect=%2Fbookings"
                className="inline-flex min-h-touch w-full max-w-xs items-center justify-center rounded-full bg-terracotta-dark px-8 py-3 text-body-2 font-semibold text-on-brand shadow-sm transition-colors hover:bg-earth"
              >
                Log in
              </Link>

              <p className="text-caption text-earth/70">
                Don&apos;t have an account yet?{' '}
                <Link
                  to="/auth/sign-up?redirect=%2Fbookings"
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
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="space-y-1">
              <h1 className="font-display text-heading-4 font-bold tracking-tight text-earth sm:text-heading-3">
                Bookings
              </h1>
              <p className="text-body-2 text-earth/70">
                Track your stay requests, escrow payments, and upcoming trips.
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-border-subtle bg-surface-card p-4 shadow-sm sm:p-6">
            <GuestBookingHistorySection accessToken={session.access_token} />
          </div>
        </section>
      )}
    </div>
  );
};
