import { createContext, useContext, useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import { useLocation } from 'react-router-dom';
import type { LucideIcon } from './icons';

export type PortalSubnavBadgeTone = 'default' | 'info' | 'warning' | 'error' | 'success';
export type PortalSubnavAttentionTone = 'warning' | 'error' | 'info';

export interface PortalSubnavItem {
  id: string;
  label: string;
  icon?: LucideIcon;
  badge?: string | number;
  badgeTone?: PortalSubnavBadgeTone;
  /** Highlights the entire tile background when this section needs user attention. */
  attention?: PortalSubnavAttentionTone;
}

export interface PortalSubnavFooterAction {
  label: string;
  onClick: () => void;
  disabled?: boolean;
}

export interface PortalSubnavConfig {
  path: string;
  ariaLabel: string;
  items: readonly PortalSubnavItem[];
  activeId: string;
  onSelect: (id: string) => void;
  footerAction?: PortalSubnavFooterAction;
}

/** Prevents unmounting/exiting route snapshots from overwriting the incoming route's subnav. */
export const PortalExitingContext = createContext(false);

let currentSubnav: PortalSubnavConfig | null = null;
const listeners = new Set<() => void>();

function emit(): void {
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): PortalSubnavConfig | null {
  return currentSubnav;
}

export function setPortalSubnav(config: PortalSubnavConfig): void {
  currentSubnav = config;
  emit();
}

export function clearPortalSubnav(path: string): void {
  if (currentSubnav && currentSubnav.path === path) {
    currentSubnav = null;
    emit();
  }
}

export function usePortalSubnavValue(): PortalSubnavConfig | null {
  return useSyncExternalStore(subscribe, getSnapshot, () => null);
}

/**
 * Registers page-level sub-navigation items into `PortalShell`'s optional
 * second sidebar for the current route path. Clears automatically on unmount
 * or route change so pages without sub-navigation omit the second sidebar.
 */
export function usePortalSubnav(
  config: Omit<PortalSubnavConfig, 'path'> | null,
): void {
  const isExiting = useContext(PortalExitingContext);
  const { pathname } = useLocation();
  const normalizedPath = pathname.replace(/\/+$/, '') || '/';

  const onSelectRef = useRef(config?.onSelect);
  onSelectRef.current = config?.onSelect;

  const footerClickRef = useRef(config?.footerAction?.onClick);
  footerClickRef.current = config?.footerAction?.onClick;

  const latestConfigRef = useRef(config);
  latestConfigRef.current = config;

  const signature = isExiting
    ? `exiting:${normalizedPath}`
    : config
      ? JSON.stringify({
          path: normalizedPath,
          ariaLabel: config.ariaLabel,
          activeId: config.activeId,
          items: config.items.map((item) => [
            item.id,
            item.label,
            item.badge ?? null,
            item.badgeTone ?? null,
            item.attention ?? null,
          ]),
          footer: config.footerAction
            ? [itemLabel(config.footerAction.label), Boolean(config.footerAction.disabled)]
            : null,
        })
      : `none:${normalizedPath}`;

  useLayoutEffect(() => {
    if (isExiting) return;

    const cfg = latestConfigRef.current;
    if (!cfg || cfg.items.length === 0) {
      clearPortalSubnav(normalizedPath);
      return;
    }

    setPortalSubnav({
      path: normalizedPath,
      ariaLabel: cfg.ariaLabel,
      items: cfg.items,
      activeId: cfg.activeId,
      onSelect: (id) => onSelectRef.current?.(id),
      footerAction: cfg.footerAction
        ? {
            label: cfg.footerAction.label,
            disabled: cfg.footerAction.disabled,
            onClick: () => footerClickRef.current?.(),
          }
        : undefined,
    });

    return () => clearPortalSubnav(normalizedPath);
  }, [isExiting, normalizedPath, signature]);
}

function itemLabel(label: string): string {
  return label;
}
