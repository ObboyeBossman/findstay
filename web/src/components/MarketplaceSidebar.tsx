import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../features/identity/AuthContext';
import { useWishlist } from '../features/listing/useWishlist';
import { scrollPageToTop } from '../lib/scroll';
import { BrandMark } from './BrandMark';
import {
  Bell,
  CalendarCheck2,
  Heart,
  Home,
  LogIn,
  LogOut,
  MessageCircle,
  Settings,
  type LucideIcon,
} from './icons';
import { useMarketplaceSidebar } from './portalPanelStore';
import { useToast } from './ui';

interface MarketplaceSidebarProps {
  surface?: 'light' | 'dark' | 'warm';
}

interface SidebarNavRow {
  id: string;
  label: string;
  icon: LucideIcon;
  to?: string;
  badge?: number;
  mockMessage?: string;
}

/**
 * Compact sticky left navigation sidebar (`md+`):
 * - Primary nav groups (`Accommodation`, `Account`)
 * - Footer-pinned session action (`Log in or sign up` / `Log out`)
 */
export const MarketplaceSidebar: React.FC<MarketplaceSidebarProps> = ({ surface: _surface = 'warm' }) => {
  const { session, hasPermission, signOut } = useAuth();
  const { savedIds } = useWishlist();
  const { sidebarOpen } = useMarketplaceSidebar();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const canViewNotifications = hasPermission('notification.read');
  const wishlistCount = Object.keys(savedIds).length;

  const activePillClass = 'bg-surface-card font-semibold text-earth shadow-sm';

  const sections: Array<{ id: string; label: string; items: SidebarNavRow[] }> = [
    {
      id: 'accommodation',
      label: 'Accommodation',
      items: [
        { id: 'home', label: 'Home', icon: Home, to: '/' },
        {
          id: 'wishlists',
          label: 'Wishlists',
          icon: Heart,
          to: '/wishlists',
          badge: wishlistCount > 0 ? wishlistCount : undefined,
        },
        {
          id: 'bookings',
          label: 'Bookings',
          icon: CalendarCheck2,
          to: '/bookings',
        },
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

  return (
    <div
      aria-hidden={!sidebarOpen}
      className={`fs-right-panel-shell sticky top-0 z-raised hidden shrink-0 self-start overflow-hidden md:block ${
        sidebarOpen
          ? 'w-52 translate-x-0 opacity-100'
          : 'pointer-events-none w-0 -translate-x-4 opacity-0'
      }`}
    >
      <aside
        aria-label="Account and navigation menu"
        className="fs-warm-section fs-portal-rail flex w-52 flex-col overflow-hidden"
      >
        <div
          className="flex h-navbar shrink-0 items-center px-4"
          onClick={() => {
            if (pathname === '/') {
              scrollPageToTop();
            }
          }}
        >
          <BrandMark />
        </div>

        <nav aria-label="Sidebar menu" className="flex min-h-0 flex-1 flex-col px-3 pb-5 pt-3">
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
                    <span className="flex-1 truncate">{item.label}</span>
                    {item.badge !== undefined ? (
                      <span className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-olive px-1.5 text-nano font-bold text-on-brand">
                        {item.badge}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        {/* Spacer separating primary navigation from bottom session action */}
        <div className="min-h-4 flex-1" aria-hidden="true" />

        {/* Bottom-pinned session action */}
        <div className="shrink-0 pt-3">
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
              aria-label="Get started — sign in or create an account"
              className="flex w-full items-center justify-center gap-2 rounded-full bg-status-info-fg px-4 py-2.5 text-body-2 font-semibold text-on-brand shadow-sm transition-colors hover:bg-status-info-fg/90"
            >
              <LogIn className="h-4 w-4 shrink-0" weight="bold" aria-hidden="true" />
              <span>Get started</span>
            </button>
          )}
        </div>
      </nav>
    </aside>
    </div>
  );
};
