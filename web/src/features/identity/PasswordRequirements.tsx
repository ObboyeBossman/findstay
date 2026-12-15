import React from 'react';
import { CheckCircle2 } from '../../components/icons';

export interface PasswordChecks {
  length: boolean;
  caseMix: boolean;
  digit: boolean;
}

interface PasswordRequirementsProps {
  checks: PasswordChecks;
  id?: string;
}

const ITEMS: ReadonlyArray<{ key: keyof PasswordChecks; label: string }> = [
  { key: 'length', label: 'At least 8 characters' },
  { key: 'caseMix', label: 'Uppercase and lowercase letters (A–Z, a–z)' },
  { key: 'digit', label: 'At least one number (0–9)' },
];

export const PasswordRequirements: React.FC<PasswordRequirementsProps> = ({ checks, id }) => (
  <ul
    id={id}
    aria-label="Password requirements"
    className="mt-2.5 space-y-1.5 rounded-xl border border-border-subtle bg-surface-muted/50 px-3.5 py-2.5 text-caption"
  >
    {ITEMS.map((item) => {
      const met = checks[item.key];
      return (
        <li
          key={item.key}
          className={`flex items-center gap-2 transition-colors ${
            met ? 'font-medium text-status-success-fg' : 'text-earth/65'
          }`}
        >
          <CheckCircle2
            className={`h-4 w-4 shrink-0 ${met ? 'text-status-success-fg' : 'text-earth/35'}`}
            weight={met ? 'fill' : 'regular'}
            aria-hidden="true"
          />
          <span>{item.label}</span>
        </li>
      );
    })}
  </ul>
);
