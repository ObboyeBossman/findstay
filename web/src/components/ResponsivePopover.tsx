import React, { useCallback, useEffect, useRef, useState } from 'react';

export type PopoverPlacement = 'bottom' | 'top' | 'right' | 'left';

export interface ResponsivePopoverTriggerProps {
  open: boolean;
  toggle: () => void;
  close: () => void;
  buttonRef: React.RefObject<HTMLButtonElement>;
}

export interface ResponsivePopoverContentProps {
  close: () => void;
  placement: PopoverPlacement;
}

export interface ResponsivePopoverProps {
  ariaLabel: string;
  renderTrigger: (args: ResponsivePopoverTriggerProps) => React.ReactNode;
  children: React.ReactNode | ((args: ResponsivePopoverContentProps) => React.ReactNode);
  open?: boolean;
  onOpenChange?: (nextOpen: boolean) => void;
  minSpaceVertical?: number;
  minSpaceHorizontal?: number;
  className?: string;
  panelClassName?: string;
}

const PLACEMENT_CLASSES: Record<PopoverPlacement, string> = {
  top: 'bottom-full left-1/2 mb-3 -translate-x-1/2',
  right: 'left-full top-1/2 ml-3 -translate-y-1/2',
  left: 'right-full top-1/2 mr-3 -translate-y-1/2',
  bottom: 'left-1/2 top-full mt-3 -translate-x-1/2',
};

/**
 * Global viewport-aware anchored popover:
 * Automatically picks `bottom`, `top`, `right`, or `left` placement from available
 * screen space, recalculates on resize/scroll, and dismisses cleanly on outside click or Escape.
 */
export const ResponsivePopover: React.FC<ResponsivePopoverProps> = ({
  ariaLabel,
  renderTrigger,
  children,
  open: controlledOpen,
  onOpenChange,
  minSpaceVertical = 340,
  minSpaceHorizontal = 380,
  className = '',
  panelClassName = 'w-80 sm:w-96',
}) => {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const [placement, setPlacement] = useState<PopoverPlacement>('bottom');
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const triggerBtnRef = useRef<HTMLButtonElement | null>(null);

  const isControlled = controlledOpen !== undefined;
  const open = isControlled ? controlledOpen : uncontrolledOpen;

  const setOpen = useCallback(
    (next: boolean) => {
      if (!isControlled) {
        setUncontrolledOpen(next);
      }
      onOpenChange?.(next);
    },
    [isControlled, onOpenChange],
  );

  const computePlacement = useCallback((): PopoverPlacement => {
    const btn = triggerBtnRef.current;
    if (!btn || typeof window === 'undefined') return 'bottom';
    const rect = btn.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;
    const spaceRight = window.innerWidth - rect.right;
    const spaceLeft = rect.left;

    if (spaceBelow >= minSpaceVertical) return 'bottom';
    if (spaceAbove >= minSpaceVertical) return 'top';
    if (window.innerWidth >= 768 && spaceRight >= minSpaceHorizontal) return 'right';
    if (window.innerWidth >= 768 && spaceLeft >= minSpaceHorizontal) return 'left';
    return spaceAbove > spaceBelow ? 'top' : 'bottom';
  }, [minSpaceHorizontal, minSpaceVertical]);

  const toggle = useCallback(() => {
    const next = !open;
    if (next) {
      setPlacement(computePlacement());
    }
    setOpen(next);
  }, [computePlacement, open, setOpen]);

  const close = useCallback(() => setOpen(false), [setOpen]);

  useEffect(() => {
    if (!open) return;
    setPlacement(computePlacement());

    const updatePosition = () => setPlacement(computePlacement());
    const handlePointerDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        close();
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };

    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, { passive: true });
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition);
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [close, computePlacement, open]);

  return (
    <div ref={wrapRef} className={`relative inline-block ${className}`}>
      {renderTrigger({ open, toggle, close, buttonRef: triggerBtnRef })}

      {open ? (
        <div
          role="dialog"
          aria-label={ariaLabel}
          className={`fs-popover-in absolute z-top rounded-3xl border border-border-subtle bg-surface-card p-5 text-left text-earth shadow-2xl ${panelClassName} ${PLACEMENT_CLASSES[placement]}`}
        >
          {typeof children === 'function' ? children({ close, placement }) : children}
        </div>
      ) : null}
    </div>
  );
};
