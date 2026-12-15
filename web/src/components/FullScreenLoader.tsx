import React, { useLayoutEffect } from 'react';
import { useLocation } from 'react-router-dom';
import {
  notifyLoaderRouteChange,
  registerScopedLoaderHost,
  unregisterScopedLoaderHost,
  useRouteLoaderState,
} from './routeLoaderStore';

/** Resets loader cap cleanly across route transitions. */
export const RouteChangeLoaderWatcher: React.FC = () => {
  const { pathname } = useLocation();
  useLayoutEffect(() => {
    notifyLoaderRouteChange(pathname.replace(/\/+$/, '') || '/');
  }, [pathname]);
  return null;
};

/** Clean circular progress indicator for route & workspace loading overlays. */
const CircularProgressIndicator: React.FC = () => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden="true"
    className="h-8 w-8 animate-spin text-olive"
  >
    <circle
      cx="12"
      cy="12"
      r="9.5"
      stroke="currentColor"
      strokeWidth="2.25"
      strokeOpacity="0.18"
    />
    <path
      d="M12 2.5A9.5 9.5 0 0 1 21.5 12"
      stroke="currentColor"
      strokeWidth="2.25"
      strokeLinecap="round"
    />
  </svg>
);

/**
 * Global viewport loader for standalone pages outside portal/marketplace shells
 * (and initial session bootstrap). Automatically yields to `ScopedRouteLoader`
 * whenever a shell layout (`PortalShell` / `AppLayout`) is mounted so topbars
 * and sidebars remain uncovered.
 */
export const FullScreenLoader: React.FC = () => {
  const { visible, fadingOut, hasScopedHost } = useRouteLoaderState();

  if (!visible || hasScopedHost) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading page"
      className={`fs-fullscreen-loader fixed inset-0 z-top flex items-center justify-center bg-canvas ${
        fadingOut ? 'is-leaving' : ''
      }`}
    >
      <CircularProgressIndicator />
    </div>
  );
};

/**
 * Main-area route loader mounted inside `PortalShell` / `AppLayout` `<main>`
 * so route transitions show the circular progress indicator over the main
 * content pane without covering the topbar or sidebars.
 */
export const ScopedRouteLoader: React.FC<{ surfaceClassName?: string }> = ({
  surfaceClassName = 'bg-canvas',
}) => {
  const { visible, fadingOut } = useRouteLoaderState();

  useLayoutEffect(() => {
    registerScopedLoaderHost();
    return () => {
      unregisterScopedLoaderHost();
    };
  }, []);

  if (!visible) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading page content"
      className={`fs-fullscreen-loader absolute inset-0 z-overlay ${surfaceClassName} ${
        fadingOut ? 'is-leaving' : ''
      }`}
    >
      <div className="sticky top-navbar flex h-sidebar-panel w-full items-center justify-center">
        <CircularProgressIndicator />
      </div>
    </div>
  );
};
