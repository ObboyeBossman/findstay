import React from 'react';
import { usePortalRightPanel } from './portalPanelStore';

export const ShimmerBox: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div className={`fs-shimmer ${className}`} aria-hidden="true" />
);

/** Reusable right-hand Overview & Stats shimmer matching `OwnerOverviewAside`. */
export const OwnerOverviewAsideSkeleton: React.FC = () => {
  const { rightPanelOpen } = usePortalRightPanel();

  return (
    <div
      aria-hidden="true"
      className={`fs-right-panel-shell shrink-0 overflow-hidden ${
        rightPanelOpen
          ? 'w-full opacity-100 lg:ml-8 lg:w-64 lg:translate-x-0'
          : 'pointer-events-none hidden lg:ml-0 lg:block lg:w-0 lg:translate-x-4 lg:opacity-0'
      }`}
    >
      <div className="w-full rounded-3xl border border-border-subtle bg-surface-card p-5 shadow-sm lg:w-64">
        <div className="flex flex-col items-center gap-2">
          <ShimmerBox className="h-4 w-32 rounded-full" />
          <ShimmerBox className="h-3 w-24 rounded-full" />
        </div>

        <div className="mx-auto mt-4 flex h-28 w-28 items-center justify-center">
          <ShimmerBox className="h-28 w-28 rounded-full" />
        </div>

        <ShimmerBox className="mt-4 h-16 w-full rounded-2xl" />

        <div className="mt-4 space-y-2.5 border-t border-border-subtle/75 pt-4">
          <ShimmerBox className="h-8 w-full rounded-xl" />
          <ShimmerBox className="h-8 w-full rounded-xl" />
          <ShimmerBox className="h-8 w-full rounded-xl" />
          <ShimmerBox className="h-8 w-full rounded-xl" />
        </div>
      </div>
    </div>
  );
};

/** Layout shimmer matching Owner Overview (`OwnerAreaPage`). */
export const OwnerOverviewSkeleton: React.FC = () => (
  <div aria-busy="true" aria-label="Loading owner overview" className="w-full min-w-0">
    <div className="flex flex-col items-start gap-6 lg:flex-row lg:gap-0">
      <div className="flex min-h-96 w-full min-w-0 flex-1 flex-col items-center justify-center px-4 py-12 sm:py-20">
        <ShimmerBox className="h-36 w-36 rounded-full" />
        <ShimmerBox className="mt-6 h-7 w-64 rounded-full" />
        <ShimmerBox className="mt-3 h-4 w-72 rounded-full" />
        <ShimmerBox className="mt-2 h-4 w-52 rounded-full" />
        <ShimmerBox className="mt-6 h-11 w-48 rounded-full" />
      </div>
      <OwnerOverviewAsideSkeleton />
    </div>
  </div>
);

/** Layout shimmer matching Owner Listings (`OwnerListingsPage`). */
export const OwnerListingsSkeleton: React.FC = () => (
  <div aria-busy="true" aria-label="Loading owner listings" className="w-full min-w-0">
    <div className="flex flex-col items-start gap-6 lg:flex-row lg:gap-0">
      <div className="w-full min-w-0 flex-1 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <ShimmerBox className="h-4 w-56 rounded-full" />
          <div className="flex items-center gap-2.5">
            <ShimmerBox className="h-9 w-52 rounded-full" />
            <ShimmerBox className="h-9 w-28 rounded-full" />
          </div>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="overflow-hidden rounded-2xl border border-border-subtle bg-surface-card p-3 shadow-sm"
            >
              <ShimmerBox className="h-36 w-full rounded-xl" />
              <ShimmerBox className="mt-3 h-4 w-44 rounded-full" />
              <ShimmerBox className="mt-2 h-3.5 w-32 rounded-full" />
              <ShimmerBox className="mt-3 h-8 w-full rounded-xl" />
            </div>
          ))}
        </div>
      </div>
      <OwnerOverviewAsideSkeleton />
    </div>
  </div>
);

/** Layout shimmer matching Owner Availability Calendar (`OwnerCalendarPage`). */
export const OwnerCalendarSkeleton: React.FC = () => {
  const { rightPanelOpen } = usePortalRightPanel();

  return (
    <div aria-busy="true" aria-label="Loading availability calendar" className="w-full min-w-0">
      <div className="flex flex-col items-start gap-6 lg:flex-row lg:gap-0">
        <div className="w-full min-w-0 flex-1 rounded-3xl border border-border-subtle bg-surface-card p-5 shadow-sm sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <ShimmerBox className="h-6 w-40 rounded-full" />
            <div className="flex gap-2">
              <ShimmerBox className="h-9 w-24 rounded-full" />
              <ShimmerBox className="h-9 w-24 rounded-full" />
            </div>
          </div>
          <div className="mt-5 grid grid-cols-7 gap-2">
            {Array.from({ length: 28 }, (_, idx) => (
              <ShimmerBox key={idx} className="h-14 w-full rounded-xl" />
            ))}
          </div>
        </div>

        <div
          aria-hidden="true"
          className={`fs-right-panel-shell shrink-0 overflow-hidden ${
            rightPanelOpen
              ? 'w-full opacity-100 lg:ml-8 lg:w-64 lg:translate-x-0'
              : 'pointer-events-none hidden lg:ml-0 lg:block lg:w-0 lg:translate-x-4 lg:opacity-0'
          }`}
        >
          <div className="w-full space-y-4 rounded-3xl border border-border-subtle bg-surface-card p-5 shadow-sm lg:w-64">
            <ShimmerBox className="h-5 w-40 rounded-full" />
            <ShimmerBox className="h-10 w-full rounded-xl" />
            <ShimmerBox className="h-10 w-full rounded-xl" />
            <ShimmerBox className="h-10 w-full rounded-full" />
          </div>
        </div>
      </div>
    </div>
  );
};

/** Layout shimmer matching Team & Organisation (`OwnerOrganizationPage`). */
export const OwnerOrgSkeleton: React.FC = () => (
  <div aria-busy="true" aria-label="Loading team and company workspace" className="space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <ShimmerBox className="h-4 w-72 rounded-full" />
      <ShimmerBox className="h-8 w-36 rounded-full" />
    </div>
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <div className="space-y-4 rounded-2xl border border-border-subtle bg-surface-card p-6 shadow-sm lg:col-span-6">
        <ShimmerBox className="h-5 w-36 rounded-full" />
        {[0, 1, 2, 3].map((idx) => (
          <div key={idx} className="space-y-1.5">
            <ShimmerBox className="h-3.5 w-28 rounded-full" />
            <ShimmerBox className="h-10 w-full rounded-xl" />
          </div>
        ))}
        <ShimmerBox className="mt-2 h-10 w-32 rounded-lg" />
      </div>
      <div className="space-y-4 rounded-2xl border border-border-subtle bg-surface-card p-6 shadow-sm lg:col-span-6">
        <ShimmerBox className="h-5 w-40 rounded-full" />
        <ShimmerBox className="h-4 w-full rounded-full" />
        {[0, 1].map((idx) => (
          <div key={idx} className="space-y-1.5">
            <ShimmerBox className="h-3.5 w-32 rounded-full" />
            <ShimmerBox className="h-10 w-full rounded-xl" />
          </div>
        ))}
        <ShimmerBox className="mt-2 h-10 w-36 rounded-lg" />
      </div>
    </div>
  </div>
);

/** Layout shimmer matching Owner Verification (`OwnerVerificationPage`). */
export const OwnerVerificationSkeleton: React.FC = () => (
  <div aria-busy="true" aria-label="Loading owner verification" className="space-y-5">
    <div className="rounded-3xl border border-border-subtle bg-surface-card p-6 shadow-sm">
      <ShimmerBox className="h-5 w-48 rounded-full" />
      <ShimmerBox className="mt-3 h-4 w-full max-w-lg rounded-full" />
      <ShimmerBox className="mt-5 h-11 w-64 rounded-xl" />
    </div>
    <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
      {[0, 1, 2].map((idx) => (
        <div
          key={idx}
          className="space-y-3 rounded-3xl border border-border-subtle bg-surface-card p-5 shadow-sm"
        >
          <ShimmerBox className="h-5 w-36 rounded-full" />
          <ShimmerBox className="h-3.5 w-full rounded-full" />
          <ShimmerBox className="h-24 w-full rounded-2xl" />
        </div>
      ))}
    </div>
  </div>
);

/** Layout shimmer matching Notification Inbox (`NotificationsPage`). */
export const NotificationsSkeleton: React.FC<{ inPortalShell?: boolean }> = ({
  inPortalShell = true,
}) => {
  const list = (
    <div aria-busy="true" aria-label="Loading notifications" className="space-y-4">
      {[0, 1, 2, 3].map((idx) => (
        <div
          key={idx}
          className="flex flex-col gap-3 rounded-3xl border border-border-subtle bg-surface-card p-6 shadow-md sm:flex-row sm:items-start sm:justify-between sm:p-7"
        >
          <div className="w-full space-y-2">
            <div className="flex items-center gap-2">
              <ShimmerBox className="h-5 w-16 rounded-full" />
              <ShimmerBox className="h-3.5 w-28 rounded-full" />
            </div>
            <ShimmerBox className="h-5 w-56 rounded-full" />
            <ShimmerBox className="h-4 w-full max-w-md rounded-full" />
            <ShimmerBox className="h-3.5 w-32 rounded-full" />
          </div>
          <ShimmerBox className="h-10 w-28 shrink-0 rounded-full" />
        </div>
      ))}
    </div>
  );

  if (inPortalShell) {
    return list;
  }

  return (
    <div className="space-y-5">
      <div className="overflow-hidden rounded-3xl border border-border-subtle bg-surface-card shadow-md">
        <div className="grid grid-cols-1 lg:grid-cols-12">
          <aside className="bg-ivory/50 p-4 sm:p-5 lg:col-span-3">
            <div className="flex items-center justify-between gap-2 px-3 pb-3">
              <ShimmerBox className="h-5 w-28 rounded-full" />
              <ShimmerBox className="h-5 w-16 rounded-full" />
            </div>
            <div className="flex flex-wrap gap-1 lg:flex-col">
              {[0, 1, 2, 3].map((idx) => (
                <ShimmerBox key={idx} className="h-9 w-24 rounded-xl lg:w-full" />
              ))}
            </div>
            <div className="mt-4 pt-2">
              <ShimmerBox className="h-10 w-full rounded-xl" />
            </div>
          </aside>
          <div className="p-5 sm:p-6 lg:col-span-9">{list}</div>
        </div>
      </div>
    </div>
  );
};

/** Layout shimmer matching Admin KPI dashboard & audit feed. */
export const AdminDashboardSkeleton: React.FC = () => (
  <div aria-busy="true" aria-label="Loading admin dashboard" className="space-y-6">
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {[0, 1, 2, 3].map((idx) => (
        <div key={idx} className="rounded-2xl border border-border-subtle bg-surface-card p-5 shadow-sm">
          <ShimmerBox className="h-3.5 w-24 rounded-full" />
          <ShimmerBox className="mt-3 h-8 w-16 rounded-full" />
          <ShimmerBox className="mt-2 h-3 w-32 rounded-full" />
        </div>
      ))}
    </div>
    <div className="space-y-3 rounded-2xl border border-border-subtle bg-surface-card p-5 shadow-sm">
      <ShimmerBox className="h-5 w-40 rounded-full" />
      {[0, 1, 2, 3].map((idx) => (
        <ShimmerBox key={idx} className="h-12 w-full rounded-xl" />
      ))}
    </div>
  </div>
);

/** Layout shimmer matching Admin list/queue pages (`AdminReviewsPage`, `AdminUsersPage`, `AdminSettingsPage`, `AdminAuditLogPage`). */
export const AdminListSkeleton: React.FC<{ rows?: number }> = ({ rows = 4 }) => (
  <div aria-busy="true" aria-label="Loading workspace data" className="space-y-4">
    <ShimmerBox className="h-12 w-full rounded-2xl" />
    <div className="space-y-3">
      {Array.from({ length: rows }, (_, idx) => (
        <div
          key={idx}
          className="flex flex-col gap-2.5 rounded-2xl border border-border-subtle bg-surface-card p-5 shadow-sm"
        >
          <div className="flex items-center justify-between gap-3">
            <ShimmerBox className="h-5 w-48 rounded-full" />
            <ShimmerBox className="h-6 w-20 rounded-full" />
          </div>
          <ShimmerBox className="h-4 w-full max-w-lg rounded-full" />
        </div>
      ))}
    </div>
  </div>
);

const StayCardSkeleton: React.FC = () => (
  <div className="rounded-3xl border border-border-subtle bg-surface-card p-2 shadow-sm">
    <ShimmerBox className="aspect-square w-full rounded-2xl" />
    <div className="px-1 pb-0.5 pt-2">
      <div className="flex items-baseline justify-between gap-1.5">
        <ShimmerBox className="h-3.5 w-28 rounded-full" />
        <ShimmerBox className="h-3.5 w-14 shrink-0 rounded-full" />
      </div>
      <ShimmerBox className="mt-1.5 h-3 w-4/5 rounded-full" />
      <div className="mt-1.5 flex items-center justify-between gap-2 border-t border-border-subtle/70 pt-1.5">
        <ShimmerBox className="h-3 w-12 rounded-full" />
        <ShimmerBox className="h-3 w-10 rounded-full" />
        <ShimmerBox className="h-3 w-10 rounded-full" />
      </div>
    </div>
  </div>
);

/** Layout shimmer matching Stay card grid (`AllStaysPage`). */
export const StayGridSkeleton: React.FC<{ cards?: number }> = ({ cards = 10 }) => (
  <div
    aria-busy="true"
    aria-label="Loading stays"
    className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5"
  >
    {Array.from({ length: cards }, (_, idx) => (
      <StayCardSkeleton key={idx} />
    ))}
  </div>
);

/** Layout shimmer matching place-grouped horizontal stay rows (`GuestHomePage`). */
export const HomePlaceRowsSkeleton: React.FC<{ rows?: number; cardsPerRow?: number }> = ({
  rows = 2,
  cardsPerRow = 5,
}) => (
  <div aria-busy="true" aria-label="Loading stays" className="space-y-8">
    {Array.from({ length: rows }, (_, rowIdx) => (
      <section key={rowIdx} className="space-y-3">
        <div className="flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2 sm:gap-3">
            <ShimmerBox className="hidden h-8 w-8 rounded-full sm:block" />
            <ShimmerBox className="h-6 w-40 rounded-full sm:w-48" />
            <ShimmerBox className="hidden h-8 w-8 rounded-full sm:block" />
          </div>
          <ShimmerBox className="h-7 w-20 rounded-full sm:h-8" />
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {Array.from({ length: cardsPerRow }, (_, cardIdx) => (
            <StayCardSkeleton key={cardIdx} />
          ))}
        </div>
      </section>
    ))}
  </div>
);

/** Layout shimmer matching `PropertyDetailPage` (gallery + 2-column details & booking card). */
export const PropertyDetailSkeleton: React.FC = () => (
  <div aria-busy="true" aria-label="Loading property details" className="mx-auto max-w-6xl space-y-6 py-4">
    <ShimmerBox className="h-72 w-full rounded-3xl sm:h-96" />
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-3 lg:items-start">
      <div className="space-y-5 lg:col-span-2">
        <div className="space-y-4 rounded-3xl border border-border-subtle bg-surface-card p-6 shadow-md">
          <ShimmerBox className="h-7 w-64 rounded-full" />
          <ShimmerBox className="h-4 w-48 rounded-full" />
          <div className="grid grid-cols-2 gap-3 pt-2 sm:grid-cols-3">
            <ShimmerBox className="h-14 rounded-2xl" />
            <ShimmerBox className="h-14 rounded-2xl" />
            <ShimmerBox className="h-14 rounded-2xl" />
          </div>
        </div>
        <div className="space-y-3 rounded-3xl border border-border-subtle bg-surface-card p-6 shadow-md">
          <ShimmerBox className="h-5 w-40 rounded-full" />
          <ShimmerBox className="h-4 w-full rounded-full" />
          <ShimmerBox className="h-4 w-5/6 rounded-full" />
        </div>
      </div>
      <div className="space-y-4 rounded-3xl border border-border-subtle bg-surface-card p-6 shadow-md">
        <ShimmerBox className="h-7 w-36 rounded-full" />
        <ShimmerBox className="h-11 w-full rounded-2xl" />
        <ShimmerBox className="h-11 w-full rounded-2xl" />
        <ShimmerBox className="h-12 w-full rounded-full" />
      </div>
    </div>
  </div>
);
