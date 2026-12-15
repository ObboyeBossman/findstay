import { useSyncExternalStore } from 'react';

const RIGHT_PANEL_STORAGE_KEY = 'findstay_portal_right_panel';
const listeners = new Set<() => void>();

let currentOpen = true;
if (typeof window !== 'undefined') {
  try {
    window.localStorage.removeItem(RIGHT_PANEL_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): boolean {
  return currentOpen;
}

export function togglePortalRightPanel(): void {
  currentOpen = !currentOpen;
  listeners.forEach((listener) => listener());
}

const sidebarListeners = new Set<() => void>();
let currentSidebarOpen = true;

function subscribeSidebar(listener: () => void): () => void {
  sidebarListeners.add(listener);
  return () => {
    sidebarListeners.delete(listener);
  };
}

function getSidebarSnapshot(): boolean {
  return currentSidebarOpen;
}

export function toggleMarketplaceSidebar(): void {
  currentSidebarOpen = !currentSidebarOpen;
  sidebarListeners.forEach((listener) => listener());
}

/**
 * Shared external store for the Owner Portal right-hand overview / calendar panel.
 * Always defaults to enabled (`true`) on page load so the overview stats panel is
 * visible initially while allowing per-session open/close toggling.
 */
export function usePortalRightPanel(): {
  rightPanelOpen: boolean;
  toggleRightPanel: () => void;
} {
  const rightPanelOpen = useSyncExternalStore(subscribe, getSnapshot, () => true);
  return { rightPanelOpen, toggleRightPanel: togglePortalRightPanel };
}

/**
 * Shared external store for the Marketplace left navigation sidebar (`AppLayout`).
 * Defaults to enabled (`true`) and toggles open/closed like the portal right panel.
 */
export function useMarketplaceSidebar(): {
  sidebarOpen: boolean;
  toggleSidebar: () => void;
} {
  const sidebarOpen = useSyncExternalStore(subscribeSidebar, getSidebarSnapshot, () => true);
  return { sidebarOpen, toggleSidebar: toggleMarketplaceSidebar };
}
