import { useContext, useEffect, useId, useSyncExternalStore } from 'react';
import { PortalExitingContext } from './portalSubnavStore';

const SHOW_DELAY_MS = 220;
const MAX_LOADER_MS = 900;
const EXIT_FADE_MS = 100;

export interface RouteLoaderSnapshot {
  visible: boolean;
  fadingOut: boolean;
  hasScopedHost: boolean;
}

const SERVER_SNAPSHOT: RouteLoaderSnapshot = {
  visible: false,
  fadingOut: false,
  hasScopedHost: false,
};

let state: RouteLoaderSnapshot = { visible: false, fadingOut: false, hasScopedHost: false };
const pendingIds = new Set<string>();
let scopedHostCount = 0;
let maxCapReached = false;
let currentRouteKey = '';

let showTimer: number | null = null;
let maxTimer: number | null = null;
let exitTimer: number | null = null;

const listeners = new Set<() => void>();

function emit(): void {
  listeners.forEach((listener) => listener());
}

function clearTimers(): void {
  if (showTimer !== null) {
    window.clearTimeout(showTimer);
    showTimer = null;
  }
  if (maxTimer !== null) {
    window.clearTimeout(maxTimer);
    maxTimer = null;
  }
  if (exitTimer !== null) {
    window.clearTimeout(exitTimer);
    exitTimer = null;
  }
}

function startFadeOut(): void {
  if (showTimer !== null) {
    window.clearTimeout(showTimer);
    showTimer = null;
  }
  if (maxTimer !== null) {
    window.clearTimeout(maxTimer);
    maxTimer = null;
  }
  if (!state.visible || state.fadingOut) return;
  state = { visible: true, fadingOut: true, hasScopedHost: scopedHostCount > 0 };
  emit();

  if (exitTimer !== null) window.clearTimeout(exitTimer);
  exitTimer = window.setTimeout(() => {
    exitTimer = null;
    if (pendingIds.size === 0 || maxCapReached) {
      state = { visible: false, fadingOut: false, hasScopedHost: scopedHostCount > 0 };
      if (pendingIds.size === 0) {
        maxCapReached = false;
      }
      emit();
    }
  }, EXIT_FADE_MS);
}

function showOverlayNow(): void {
  if (pendingIds.size === 0 || maxCapReached) return;
  state = { visible: true, fadingOut: false, hasScopedHost: scopedHostCount > 0 };
  emit();

  if (maxTimer !== null) window.clearTimeout(maxTimer);
  maxTimer = window.setTimeout(() => {
    maxTimer = null;
    maxCapReached = true;
    startFadeOut();
  }, MAX_LOADER_MS);
}

function scheduleCycle(): void {
  if (state.visible && !state.fadingOut) return;
  if (showTimer !== null) return;
  if (exitTimer !== null) {
    window.clearTimeout(exitTimer);
    exitTimer = null;
  }

  maxCapReached = false;
  showTimer = window.setTimeout(() => {
    showTimer = null;
    showOverlayNow();
  }, SHOW_DELAY_MS);
}

export function notifyLoaderRouteChange(routeKey: string): void {
  if (routeKey === currentRouteKey) return;
  currentRouteKey = routeKey;
  maxCapReached = false;
  if (pendingIds.size === 0) {
    clearTimers();
    if (state.visible) {
      state = { visible: false, fadingOut: false, hasScopedHost: scopedHostCount > 0 };
      emit();
    }
  }
}

export function beginRouteLoad(id: string): void {
  pendingIds.add(id);

  if (maxCapReached) return;

  if (!state.visible || state.fadingOut) {
    scheduleCycle();
  }
}

export function endRouteLoad(id: string): void {
  if (!pendingIds.has(id)) return;
  pendingIds.delete(id);

  if (pendingIds.size > 0) return;

  if (showTimer !== null) {
    window.clearTimeout(showTimer);
    showTimer = null;
  }

  if (state.visible && !state.fadingOut) {
    startFadeOut();
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): RouteLoaderSnapshot {
  return state;
}

export function registerScopedLoaderHost(): void {
  scopedHostCount += 1;
  if (!state.hasScopedHost) {
    state = { ...state, hasScopedHost: true };
    emit();
  }
}

export function unregisterScopedLoaderHost(): void {
  scopedHostCount = Math.max(0, scopedHostCount - 1);
  const next = scopedHostCount > 0;
  if (state.hasScopedHost !== next) {
    state = { ...state, hasScopedHost: next };
    emit();
  }
}

export function useRouteLoaderState(): RouteLoaderSnapshot {
  return useSyncExternalStore(subscribe, getSnapshot, () => SERVER_SNAPSHOT);
}

/**
 * Coordinates uncached route loading with the route loader overlay.
 * Waits 220ms before appearing so fast/cached loads show zero spinner flash,
 * hides immediately when data resolves, and caps at 900ms to reveal page shimmers.
 */
export function useRouteLoadingGate(isLoading: boolean): void {
  const isExiting = useContext(PortalExitingContext);
  const id = useId();

  useEffect(() => {
    if (isExiting || !isLoading) {
      endRouteLoad(id);
      return;
    }

    beginRouteLoad(id);
    return () => {
      endRouteLoad(id);
    };
  }, [id, isExiting, isLoading]);
}
