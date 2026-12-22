import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { Check, X } from './icons';

export type FindStayRoleChoice = 'guest' | 'host';

const ROLE_CLOSE_DELAY_MS = 350;

interface RoleSelectModalProps {
  open: boolean;
  isSignedIn: boolean;
  initialRole?: FindStayRoleChoice;
  onClose: () => void;
  onContinue: (role: FindStayRoleChoice) => void;
}

const GuestStayIllustration: React.FC<{ active: boolean }> = ({ active }) => {
  const accentFill = active ? 'fill-surface-card' : 'fill-status-info-border';
  return (
    <svg
      viewBox="0 0 120 92"
      fill="none"
      aria-hidden="true"
      className="h-14 w-16 shrink-0 transition-transform duration-base group-hover:-translate-y-0.5 sm:h-16 sm:w-20"
    >
      {/* Subtle ground line */}
      <path
        d="M14 78H106"
        className="stroke-earth"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      {/* Warm architectural stay arch backdrop */}
      <path
        d="M32 78V38C32 23.64 43.64 12 58 12C72.36 12 84 23.64 84 38V78"
        className="fill-surface-card stroke-earth"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      {/* Hero-blue sunlit balcony window */}
      <rect
        x="43"
        y="24"
        width="30"
        height="22"
        rx="4"
        className={`${accentFill} stroke-earth`}
        strokeWidth="1.6"
      />
      <path d="M58 24V46M43 35H73" className="stroke-earth" strokeWidth="1.4" />
      {/* Modern platform bed & headboard inside stay */}
      <path
        d="M28 66H88V78H28V66Z"
        className="fill-surface-card stroke-earth"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <rect
        x="34"
        y="57"
        width="16"
        height="9"
        rx="3"
        className={`${accentFill} stroke-earth`}
        strokeWidth="1.6"
      />
      <rect
        x="52"
        y="57"
        width="16"
        height="9"
        rx="3"
        className={`${accentFill} stroke-earth`}
        strokeWidth="1.6"
      />
      {/* Travel suitcase accent on right */}
      <rect
        x="86"
        y="50"
        width="16"
        height="28"
        rx="3.5"
        className={`${accentFill} stroke-earth`}
        strokeWidth="1.8"
      />
      <path
        d="M90 50V44C90 42.9 90.9 42 92 42H96C97.1 42 98 42.9 98 44V50"
        className="stroke-earth"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
};

const HostPropertyIllustration: React.FC<{ active: boolean }> = ({ active }) => {
  const accentFill = active ? 'fill-surface-card' : 'fill-status-info-border';
  return (
    <svg
      viewBox="0 0 120 92"
      fill="none"
      aria-hidden="true"
      className="h-14 w-16 shrink-0 transition-transform duration-base group-hover:-translate-y-0.5 sm:h-16 sm:w-20"
    >
      {/* Subtle ground line */}
      <path
        d="M12 78H108"
        className="stroke-earth"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      {/* Left garden fence rails */}
      <path
        d="M18 62H32M21 56V78M27 56V78"
        className="stroke-earth"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
      {/* Secondary cottage gable behind */}
      <path
        d="M72 78V40L88 28L104 40V78H72Z"
        className="fill-surface-card stroke-earth"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      {/* Main modern slanted/gabled villa */}
      <path
        d="M32 78V34L60 15L84 31V78H32Z"
        className="fill-surface-card stroke-earth"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      {/* Hero-blue accent door */}
      <rect
        x="51"
        y="50"
        width="15"
        height="28"
        rx="3"
        className={`${accentFill} stroke-earth`}
        strokeWidth="1.6"
      />
      <circle cx="62" cy="64" r="1.4" className="fill-earth" />
      {/* Hero-blue architectural upper loft window */}
      <rect
        x="48"
        y="30"
        width="21"
        height="12"
        rx="2.5"
        className={`${accentFill} stroke-earth`}
        strokeWidth="1.6"
      />
      {/* Verified host star/sparkle accent on right cottage */}
      <rect
        x="82"
        y="46"
        width="12"
        height="14"
        rx="2.5"
        className={`${accentFill} stroke-earth`}
        strokeWidth="1.6"
      />
    </svg>
  );
};

/**
 * Hippo-inspired Role Picker Dialog (`Continue as...`) featuring clean duotone
 * architectural SVG illustrations and Hero Blue (`status-info-border`) selection state.
 */
export const RoleSelectModal: React.FC<RoleSelectModalProps> = ({
  open,
  isSignedIn,
  initialRole = 'guest',
  onClose,
  onContinue,
}) => {
  const [selectedRole, setSelectedRole] = useState<FindStayRoleChoice>(initialRole);
  const [isClosing, setIsClosing] = useState(false);
  const closeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (open) {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
      setSelectedRole(initialRole);
      setIsClosing(false);
    }
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
    };
  }, [initialRole, open]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (!isClosing) {
          setIsClosing(true);
          closeTimerRef.current = window.setTimeout(() => {
            closeTimerRef.current = null;
            onClose();
          }, ROLE_CLOSE_DELAY_MS);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isClosing, onClose, open]);

  if (!open || typeof document === 'undefined') return null;

  const scheduleTransition = (callback: () => void) => {
    if (isClosing) return;
    setIsClosing(true);
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      callback();
    }, ROLE_CLOSE_DELAY_MS);
  };

  const options: ReadonlyArray<{
    id: FindStayRoleChoice;
    title: string;
    description: string;
    Illustration: React.FC<{ active: boolean }>;
  }> = [
    {
      id: 'guest',
      title: 'As a guest',
      description: 'Find and book verified homes with transparent GHS rates.',
      Illustration: GuestStayIllustration,
    },
    {
      id: 'host',
      title: 'As an owner',
      description: 'List properties, manage bookings, and receive payouts.',
      Illustration: HostPropertyIllustration,
    },
  ];

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="continue-as-dialog-title"
      onClick={() => scheduleTransition(onClose)}
      className={`fs-modal-backdrop fixed inset-0 z-top flex items-center justify-center bg-earth/45 p-3 backdrop-blur sm:p-4 ${
        isClosing ? 'is-closing' : ''
      }`}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`fs-modal-panel relative w-full max-w-sm overflow-hidden rounded-3xl border border-border-subtle bg-ivory p-4 text-earth shadow-2xl sm:max-w-xl sm:p-6 ${
          isClosing ? 'is-closing' : ''
        }`}
      >
        <button
          type="button"
          onClick={() => scheduleTransition(onClose)}
          aria-label="Close dialog"
          className="absolute right-3.5 top-3.5 inline-flex h-7 w-7 items-center justify-center rounded-full border-2 border-earth/45 bg-surface-card text-earth transition-colors hover:border-earth hover:bg-surface-hover hover:text-earth"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        {/* Clean Minimal Title & Subtitle */}
        <div className="px-6 pt-1 text-center">
          <h2
            id="continue-as-dialog-title"
            className="font-sans text-subtitle font-normal tracking-normal text-earth sm:text-heading-5"
          >
            Continue as...
          </h2>
          <p className="mt-1 text-caption text-earth/65 sm:text-body-2">
            Choose how you want to use FindStay
          </p>
        </div>

        {/* Compact horizontal cards on mobile; dense 2-col Hippo cards on desktop (`sm+`) */}
        <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-3">
          {options.map(({ id, title, description, Illustration }) => {
            const isSelected = selectedRole === id;
            return (
              <button
                key={id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => setSelectedRole(id)}
                className={`group relative flex flex-row items-center gap-3 rounded-2xl border p-3.5 text-left transition-all sm:flex-col sm:items-center sm:gap-0 sm:p-4 sm:text-center ${
                  isSelected
                    ? 'border-status-info-border bg-status-info-border text-on-brand shadow-md'
                    : 'border-border-subtle bg-surface-card text-earth shadow-sm hover:border-status-info-border/80 hover:shadow-md'
                }`}
              >
                {/* Selection Radio / Check Circle */}
                <span
                  aria-hidden="true"
                  className={`order-last inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors sm:order-none sm:absolute sm:right-3 sm:top-3 ${
                    isSelected
                      ? 'border-earth bg-earth text-on-brand'
                      : 'border-earth/45 bg-surface-card'
                  }`}
                >
                  {isSelected ? <Check className="h-3 w-3" /> : null}
                </span>

                <div className="flex shrink-0 items-center justify-center sm:mt-1">
                  <Illustration active={isSelected} />
                </div>

                <div className="min-w-0 flex-1 sm:w-full">
                  <h3
                    className={`font-sans text-body-2 font-semibold sm:mt-2.5 sm:text-label ${
                      isSelected ? 'text-on-brand' : 'text-earth'
                    }`}
                  >
                    {title}
                  </h3>
                  <p
                    className={`mt-1 line-clamp-2 text-caption leading-snug sm:mt-1.5 sm:line-clamp-none ${
                      isSelected ? 'text-on-brand' : 'text-earth/65'
                    }`}
                  >
                    {description}
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        {/* Centered Compact Hero-Blue Continue CTA Button */}
        <div className="mt-4 flex flex-col items-center gap-2">
          <button
            type="button"
            disabled={isClosing}
            onClick={() => scheduleTransition(() => onContinue(selectedRole))}
            className="inline-flex min-h-touch w-full items-center justify-center rounded-full bg-status-info-fg px-8 py-2.5 font-sans text-body-2 font-semibold text-on-brand shadow-sm transition-all hover:bg-status-info-fg/90 disabled:opacity-75 sm:w-auto"
          >
            Continue {selectedRole === 'guest' ? 'as a guest' : 'as an owner'}
          </button>
          {isSignedIn ? (
            <Link
              to="/profile"
              onClick={onClose}
              className="text-caption font-medium text-earth/70 hover:text-earth hover:underline"
            >
              Manage my profile
            </Link>
          ) : null}
        </div>
      </div>
    </div>,
    document.body,
  );
};
