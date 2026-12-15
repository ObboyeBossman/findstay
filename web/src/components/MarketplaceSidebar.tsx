import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../features/identity/AuthContext';
import { useBecomeHost } from '../features/identity/useBecomeHost';
import {
  Bell,
  Heart,
  HouseLine,
  LayoutDashboard,
  LogIn,
  LogOut,
  MessageCircle,
  Settings,
  ShieldCheck,
  type LucideIcon,
} from './icons';
import { useToast } from './ui';

interface MarketplaceSidebarProps {
  surface?: 'light' | 'dark' | 'warm';
}

interface SidebarNavRow {
  id: string;
  label: string;
  icon: LucideIcon;
  to?: string;
  mockMessage?: string;
}

/**
 * Compact sticky left navigation sidebar (`md+`):
 * - Core items (`Wishlists`, `Messages`, `Notifications`, `Settings`)
 * - Compact sky-blue `List your property` pill directly above the footer divider & `Log out`
 */
export const MarketplaceSidebar: React.FC<MarketplaceSidebarProps> = ({ surface = 'warm' }) => {
  const {
    session,
    canAccessOwnerPortal,
    canAccessAdminPortal,
    hasPermission,
    signOut,
  } = useAuth();
  const { becomingHost, startHosting } = useBecomeHost();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const canViewNotifications = hasPermission('notification.read');

  const activePillClass =
    surface === 'warm'
      ? 'bg-surface-card font-semibold text-earth shadow-sm'
      : 'bg-surface-muted font-semibold text-earth';

  const sections: Array<{ id: string; label: string; items: SidebarNavRow[] }> = [
    {
      id: 'accommodation',
      label: 'Accommodation',
      items: [
        { id: 'wishlists', label: 'Wishlists', icon: Heart, to: '/wishlists' },
        {
          id: 'messages',
          label: 'Messages',
          icon: MessageCircle,
          mockMessage: 'Direct owner and guest messaging is coming soon.',
        },
      ],
    },
    {
      id: 'account',
      label: 'Account',
      items: [
        {
          id: 'notifications',
          label: 'Notifications',
          icon: Bell,
          to: session && canViewNotifications ? '/notifications' : undefined,
          mockMessage: session
            ? 'You are all caught up on notifications.'
            : 'Sign in to view your notifications.',
        },
        {
          id: 'settings',
          label: 'Settings',
          icon: Settings,
          to: session ? '/profile' : '/auth/sign-in',
        },
      ],
    },
  ];

  const handleRowClick = (item: SidebarNavRow) => {
    if (item.to) {
      navigate(item.to);
      return;
    }
    showToast({
      variant: 'info',
      title: item.label,
      message: item.mockMessage,
    });
  };

  const handleSignOut = async () => {
    await signOut();
    showToast({ variant: 'info', title: 'Signed out' });
    navigate('/auth/sign-in');
  };

  const HostIcon = canAccessOwnerPortal
    ? LayoutDashboard
    : canAccessAdminPortal
      ? ShieldCheck
      : HouseLine;

  const hostLabel = canAccessOwnerPortal
    ? 'Switch to owner'
    : canAccessAdminPortal
      ? 'Admin Portal'
      : becomingHost
        ? 'Activating…'
        : 'List your property';

  return (
    <aside
      aria-label="Account and navigation menu"
      className="fs-sidebar-panel sticky top-topbar z-raised hidden w-52 shrink-0 self-start overflow-hidden pb-5 pt-4 md:top-navbar md:flex md:flex-col"
    >
      <nav aria-label="Sidebar menu" className="flex min-h-0 flex-1 flex-col">
        <div className="min-h-0 overflow-y-auto pr-1">
          {sections.map((section, idx) => (
            <div
              key={section.id}
              className={`space-y-1 ${idx > 0 ? 'mt-4 pt-1' : ''}`}
            >
              <p className="px-3.5 pb-1 text-nano font-bold uppercase tracking-wider text-earth/45">
                {section.label}
              </p>
              {section.items.map((item) => {
                const Icon = item.icon;
                const active = item.to !== undefined && pathname === item.to;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-current={active ? 'page' : undefined}
                    onClick={() => handleRowClick(item)}
                    className={`flex w-full items-center gap-3 rounded-full px-3.5 py-2 text-left text-body-2 transition-colors ${
                      active
                        ? activePillClass
                        : 'font-medium text-earth/90 hover:bg-surface-card/80 hover:text-earth'
                    }`}
                  >
                    <Icon
                      className={`h-5 w-5 shrink-0 transition-colors ${
                        active ? 'text-status-info-fg' : 'text-earth/80'
                      }`}
                      weight="bold"
                      aria-hidden="true"
                    />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        {/* Spacer separating primary navigation from bottom owner & session actions */}
        <div className="min-h-4 flex-1" aria-hidden="true" />

        {/* Bottom-pinned List your property & Logout group */}
        <div className="shrink-0 space-y-2 pt-3">
          <button
            type="button"
            disabled={becomingHost}
            aria-busy={becomingHost}
            onClick={() => void startHosting()}
            className="flex w-full items-center gap-3 rounded-full bg-status-info-border px-3.5 py-2 text-left text-body-2 font-semibold text-earth shadow-sm transition-colors hover:bg-status-info-fg hover:text-on-brand disabled:opacity-60"
          >
            <HostIcon className="h-4 w-4 shrink-0" weight="duotone" aria-hidden="true" />
            <span className="truncate">{hostLabel}</span>
          </button>

          <div>
            {session ? (
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="flex w-full items-center gap-3 rounded-full px-3.5 py-2 text-left text-body-2 font-semibold text-status-error-fg transition-colors hover:bg-status-error-bg/60"
              >
                <LogOut className="h-4 w-4 shrink-0" weight="duotone" aria-hidden="true" />
                <span>Log out</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => navigate('/auth/sign-in')}
                className="flex w-full items-center gap-3 rounded-full px-3.5 py-2 text-left text-body-2 font-semibold text-earth transition-colors hover:bg-surface-card"
              >
                <LogIn className="h-4 w-4 shrink-0 text-earth/85" weight="duotone" aria-hidden="true" />
                <span>Log in or sign up</span>
              </button>
            )}
          </div>
        </div>
      </nav>
    </aside>
  );
};
