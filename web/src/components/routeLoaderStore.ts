import { useContext, useEffect, useId, useSyncExternalStore } from 'react';
import { PortalExitingContext } from './portalSubnavStore';

const MIN_LOADER_MS = 600;
const MAX_LOADER_MS = 2000;
const EXIT_FADE_MS = 280;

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
let cycleStartedAt = 0;
let minElapsed = false;
let maxCapReached = false;
let currentRouteKey = '';

let minTimer: number | null = null;
let maxTimer: number | null = null;
let exitTimer: number | null = null;

const listeners = new Set<() => void>();

function emit(): void {
  listeners.forEach((listener) => listener());
}

function clearTimers(): void {
  if (minTimer !== null) {
    window.clearTimeout(minTimer);
    minTimer = null;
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
  if (!state.visible || state.fadingOut) return;
  state = { visible: true, fadingOut: true, hasScopedHost: scopedHostCount > 0 };
  emit();

  if (exitTimer !== null) window.clearTimeout(exitTimer);
  exitTimer = window.setTimeout(() => {
    exitTimer = null;
    if (pendingIds.size === 0 || maxCapReached) {
      state = { visible: false, fadingOut: false, hasScopedHost: scopedHostCount > 0 };
      minElapsed = false;
      if (pendingIds.size === 0) {
        maxCapReached = false;
      }
      emit();
    }
  }, EXIT_FADE_MS);
}

function startCycle(): void {
  clearTimers();
  cycleStartedAt = Date.now();
  minElapsed = false;
  maxCapReached = false;
  state = { visible: true, fadingOut: false, hasScopedHost: scopedHostCount > 0 };
  emit();

  minTimer = window.setTimeout(() => {
    minTimer = null;
    minElapsed = true;
    if (pendingIds.size === 0) {
      startFadeOut();
    }
  }, MIN_LOADER_MS);

  maxTimer = window.setTimeout(() => {
    maxTimer = null;
    maxCapReached = true;
    startFadeOut();
  }, MAX_LOADER_MS);
}

export function notifyLoaderRouteChange(routeKey: string): void {
  if (routeKey === currentRouteKey) return;
  currentRouteKey = routeKey;
  maxCapReached = false;
}

export function beginRouteLoad(id: string): void {
  const wasEmpty = pendingIds.size === 0;
  pendingIds.add(id);

  if (maxCapReached) return;

  if (!state.visible || state.fadingOut || wasEmpty) {
    if (state.fadingOut && exitTimer !== null) {
      window.clearTimeout(exitTimer);
      exitTimer = null;
    }
    if (!state.visible || state.fadingOut) {
      startCycle();
    }
  }
}

export function endRouteLoad(id: string): void {
  if (!pendingIds.has(id)) return;
  pendingIds.delete(id);

  if (pendingIds.size > 0) return;

  if (state.visible && !state.fadingOut) {
    const elapsed = Date.now() - cycleStartedAt;
    if (minElapsed || elapsed >= MIN_LOADER_MS) {
      startFadeOut();
    }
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
 * Coordinates uncached route loading with the global full-screen loader
 * (600ms minimum hold to 2000ms maximum cap). Once the 2s cap expires,
 * the loader smoothly fades out to expose layout-matched page shimmers.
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
