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
import { SignInPromptModal } from './SignInPromptModal';

/**
 * FindStay Marketplace Shell:
 * - Sticky topbar without a bottom divider so scrolled content passes cleanly underneath.
 * - On `/` & `/stays`: renders the prototype-aligned left vertical navigation column beneath the brand mark.
 */
function mobileNavItemClass(active: boolean): string {
  return `flex flex-col items-center justify-center gap-0.5 whitespace-nowrap rounded-full px-3 py-1 text-nano transition-colors ${
    active
      ? 'bg-status-info-bg font-semibold text-earth'
      : 'font-medium text-earth/65 hover:text-earth'
  }`;
}

function mobileNavIconClass(active: boolean): string {
  return `h-4 w-4 shrink-0 transition-colors ${
    active ? 'text-status-info-fg' : 'text-earth/65'
  }`;
}

export const AppLayout: React.FC = () => {
  const {
    session,
    role,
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
    ? { to: '/owner', mobileLabel: role === 'STAFF' ? 'Staff' : 'Owner' }
    : canAccessAdminPortal
      ? { to: '/admin', mobileLabel: 'Admin' }
      : null;

  return (
    <div
      className={`relative flex min-h-screen w-full overflow-x-clip text-earth ${
        isWarmMarketplace ? 'fs-warm-section' : 'bg-canvas'
      }`}
    >
      <div className="flex min-w-0 flex-1 flex-col">
        <MarketplaceNavbar surface={navbarSurface} />

        <main
          className={`relative mx-auto w-full max-w-8xl flex-1 px-3 sm:px-6 lg:px-8 ${
            isWarmMarketplace ? 'min-w-0' : 'min-w-0 py-4 pb-24 sm:py-6 sm:pb-8'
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
            aria-current={isExploreView ? 'page' : undefined}
            onClick={() => {
              if (isExploreView) {
                scrollPageToTop();
              } else {
                navigate('/');
              }
            }}
            className={mobileNavItemClass(isExploreView)}
          >
            <Search className={mobileNavIconClass(isExploreView)} weight="bold" aria-hidden="true" />
            <span>Explore</span>
          </button>

          <NavLink
            to="/wishlists"
            className={mobileNavItemClass(isSavedView)}
          >
            <Heart className={mobileNavIconClass(isSavedView)} weight="bold" aria-hidden="true" />
            <span>Saved</span>
          </NavLink>

          {!session || portalSwitch ? (
            <NavLink
              to={portalSwitch ? portalSwitch.to : '/auth/sign-up?role=owner'}
              className={({ isActive }) => mobileNavItemClass(isActive)}
            >
              {({ isActive }) => (
                <>
                  <Building2 className={mobileNavIconClass(isActive)} weight="bold" aria-hidden="true" />
                  <span>{portalSwitch ? portalSwitch.mobileLabel : 'List'}</span>
                </>
              )}
            </NavLink>
          ) : null}

          <NavLink
            to={session ? '/profile' : '/auth/sign-in'}
            className={({ isActive }) => mobileNavItemClass(isActive)}
          >
            {({ isActive }) => (
              <>
                <UserCircle className={mobileNavIconClass(isActive)} weight="bold" aria-hidden="true" />
                <span>{session ? 'Profile' : 'Log in'}</span>
              </>
            )}
          </NavLink>
        </nav>
      </div>

      <SignInPromptModal />
    </div>
  );
};
