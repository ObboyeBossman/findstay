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
export const NotificationsSkeleton: React.FC = () => (
  <div aria-busy="true" aria-label="Loading notifications" className="space-y-3">
    {[0, 1, 2, 3].map((idx) => (
      <div
        key={idx}
        className="flex flex-col gap-3 rounded-3xl border border-border-subtle bg-surface-card p-5 shadow-sm sm:flex-row sm:items-start sm:justify-between sm:p-6"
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
        <ShimmerBox className="h-9 w-28 shrink-0 rounded-full" />
      </div>
    ))}
  </div>
);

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

/** Layout shimmer matching Stay card rows (`GuestHomePage` & `AllStaysPage`). */
export const StayGridSkeleton: React.FC<{ cards?: number }> = ({ cards = 8 }) => (
  <div aria-busy="true" aria-label="Loading stays" className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
    {Array.from({ length: cards }, (_, idx) => (
      <div key={idx} className="space-y-2.5">
        <ShimmerBox className="aspect-portrait w-full rounded-2xl" />
        <ShimmerBox className="h-4 w-36 rounded-full" />
        <ShimmerBox className="h-3.5 w-24 rounded-full" />
        <ShimmerBox className="h-3.5 w-20 rounded-full" />
      </div>
    ))}
  </div>
);
