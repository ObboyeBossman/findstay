import React from 'react';
import {
  Building2,
  Heart,
  Search,
  UserCircle,
} from './icons';
import {
  NavLink,
  Outlet,
  useLocation,
  useNavigate,
} from 'react-router-dom';
import { useAuth } from '../features/identity/AuthContext';
import { scrollPageToTop } from '../lib/scroll';
import { ScopedRouteLoader } from './FullScreenLoader';
import { MarketplaceNavbar } from './MarketplaceNavbar';
import { MarketplaceSidebar } from './MarketplaceSidebar';

/**
 * FindStay Marketplace Shell:
 * - Sticky topbar without a bottom divider so scrolled content passes cleanly underneath.
 * - On `/` & `/stays`: renders the prototype-aligned left vertical navigation column beneath the brand mark.
 */
export const AppLayout: React.FC = () => {
  const {
    session,
    canAccessOwnerPortal,
    canAccessAdminPortal,
  } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const isSavedView = pathname === '/wishlists';
  const isExploreView = pathname === '/';
  const isAllStaysView = pathname === '/stays' || pathname.startsWith('/stays/');
  const isWarmMarketplace = isExploreView || isAllStaysView;

  const navbarSurface: 'light' | 'dark' | 'warm' = isWarmMarketplace ? 'warm' : 'light';

  const portalSwitch = canAccessOwnerPortal
    ? { to: '/owner', mobileLabel: 'Owner' }
    : canAccessAdminPortal
      ? { to: '/admin', mobileLabel: 'Admin' }
      : null;

  return (
    <div
      className={`relative flex min-h-screen w-full flex-col overflow-x-clip text-earth ${
        isWarmMarketplace ? 'fs-warm-section' : 'bg-canvas'
      }`}
    >
      <MarketplaceNavbar surface={navbarSurface} />

      <div className="mx-auto flex w-full max-w-8xl flex-1 items-start gap-0 px-3 sm:px-6 md:gap-6 lg:gap-8 lg:px-8">
        <MarketplaceSidebar surface={navbarSurface} />
        <main
          className={`relative self-stretch ${
            isWarmMarketplace
              ? 'min-w-0 flex-1'
              : 'min-w-0 flex-1 py-4 pb-24 sm:py-6 sm:pb-8'
          }`}
        >
          <ScopedRouteLoader
            surfaceClassName={isWarmMarketplace ? 'bg-warm-canvas' : 'bg-canvas'}
          />
          <Outlet />
        </main>
      </div>

      {/* Floating Raised Mobile Bottom Navigation Pill (< sm) */}
      <div className="pointer-events-none fixed inset-x-0 bottom-3 z-sticky flex justify-center px-4 sm:hidden">
        <nav
          aria-label="Mobile navigation"
          className="pointer-events-auto inline-flex h-11 items-center gap-0.5 rounded-full border border-border-subtle bg-surface-card/95 px-2 shadow-md backdrop-blur"
        >
          <button
            type="button"
            onClick={() => {
              if (isExploreView) {
                scrollPageToTop();
              } else {
                navigate('/');
              }
            }}
            className={`flex flex-col items-center justify-center gap-0.5 whitespace-nowrap px-2 py-1 text-nano font-medium transition-colors ${
              isExploreView ? 'text-terracotta-dark' : 'text-earth/65 hover:text-earth'
            }`}
          >
            <Search className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Explore</span>
          </button>

          <NavLink
            to="/wishlists"
            className={`flex flex-col items-center justify-center gap-0.5 whitespace-nowrap px-2 py-1 text-nano font-medium transition-colors ${
              isSavedView ? 'text-terracotta-dark' : 'text-earth/65 hover:text-earth'
            }`}
          >
            <Heart className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Saved</span>
          </NavLink>

          {!session || portalSwitch ? (
            <NavLink
              to={portalSwitch ? portalSwitch.to : '/auth/sign-up?role=owner'}
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-0.5 whitespace-nowrap px-2 py-1 text-nano font-medium transition-colors ${
                  isActive ? 'text-terracotta-dark' : 'text-earth/65 hover:text-earth'
                }`
              }
            >
              <Building2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{portalSwitch ? portalSwitch.mobileLabel : 'List'}</span>
            </NavLink>
          ) : null}

          <NavLink
            to={session ? '/profile' : '/auth/sign-in'}
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-0.5 whitespace-nowrap px-2 py-1 text-nano font-medium transition-colors ${
                isActive ? 'text-terracotta-dark' : 'text-earth/65 hover:text-earth'
              }`
            }
          >
            <UserCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{session ? 'Profile' : 'Log in'}</span>
          </NavLink>
        </nav>
      </div>
    </div>
  );
};
