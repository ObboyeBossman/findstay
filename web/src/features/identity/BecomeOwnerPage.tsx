import React, { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { FormField, InlineError, useToast } from '../../components/ui';
import { useAuth } from './AuthContext';

type LocationState = { next?: string; from?: string } | null;

function normalizeGhanaPhone(raw: string): string | null {
  const cleaned = raw.replace(/\s+/g, '');
  if (/^\+233\d{9}$/.test(cleaned)) return cleaned;
  if (/^0\d{9}$/.test(cleaned)) return `+233${cleaned.slice(1)}`;
  return null;
}

/** Explicit step before a signed-in guest becomes a property owner ({@code FR-01}). */
export const BecomeOwnerPage: React.FC = () => {
  const { session, sessionContext, canAccessOwnerPortal, canAccessAdminPortal, becomeOwner } =
    useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const state = useLocation().state as LocationState;
  const next = state?.next?.startsWith('/owner') ? state.next : '/owner';

  const [organizationName, setOrganizationName] = useState('');
  const [phone, setPhone] = useState<string | null>(null);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const phoneValue = phone ?? sessionContext?.profile.phone ?? '';

  if (canAccessOwnerPortal) return <Navigate to={next} replace />;
  if (canAccessAdminPortal) return <Navigate to="/admin" replace />;

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (submitting || !session) return;
    const name = organizationName.trim();
    const contactPhone = normalizeGhanaPhone(phoneValue);
    const found: Record<string, string> = {};
    if (!name) found.organizationName = 'Enter your business or organisation name.';
    if (!contactPhone) found.phone = 'Use a Ghana number like +233241234567 or 0241234567.';
    if (!acceptedTerms) found.terms = 'Accept the host terms to continue.';
    setErrors(found);
    if (!name || !contactPhone || !acceptedTerms) return;

    setSubmitting(true);
    try {
      await becomeOwner(session.access_token, {
        organizationName: name,
        contactPhone,
        acceptHostTerms: true,
      });
      showToast({
        variant: 'success',
        title: 'Owner workspace ready',
        message: 'Complete verification and publish your first stay.',
      });
      navigate(next, { replace: true });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Could not activate owner workspace',
        message: err instanceof Error ? err.message : 'Please try again.',
      });
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-md px-4 py-8">
      <form
        onSubmit={(event) => void handleSubmit(event)}
        noValidate
        className="space-y-4 rounded-2xl border border-border-subtle bg-surface-card p-6 shadow-sm"
      >
        <div>
          <h1 className="font-display text-heading-2 text-earth">
            Set up your Property Owner workspace
          </h1>
          <p className="mt-2 text-body-2 text-earth/75">
            This activates an owner workspace on your existing FindStay account
            {sessionContext?.profile.email ? ` (${sessionContext.profile.email})` : ''}. You keep
            your sign-in details.
          </p>
        </div>
        <FormField
          id="organization-name"
          label="Business or organisation name"
          required
          maxLength={100}
          autoComplete="organization"
          value={organizationName}
          onChange={(event) => setOrganizationName(event.target.value)}
          error={errors.organizationName}
        />
        <FormField
          id="contact-phone"
          label="Contact phone"
          type="tel"
          required
          autoComplete="tel"
          value={phoneValue}
          onChange={(event) => setPhone(event.target.value)}
          error={errors.phone}
        />
        <div>
          <label className="flex min-h-touch items-start gap-2 text-caption text-earth">
            <input
              type="checkbox"
              className="mt-1"
              checked={acceptedTerms}
              onChange={(event) => setAcceptedTerms(event.target.checked)}
              aria-describedby={errors.terms ? 'host-terms-error' : undefined}
            />
            <span>
              I agree to the FindStay host terms: I will only list properties I am authorised to
              offer, and keep their details accurate.
            </span>
          </label>
          <InlineError id="host-terms-error" message={errors.terms} />
        </div>
        <div className="flex flex-col gap-3">
          <button
            type="submit"
            disabled={submitting}
            aria-busy={submitting}
            className="inline-flex min-h-touch items-center justify-center rounded-xl bg-olive px-4 py-3 text-body-2 font-semibold text-on-brand transition-colors hover:bg-olive-hover disabled:opacity-50"
          >
            {submitting ? 'Activating…' : 'Activate owner workspace'}
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() => navigate(state?.from ?? '/', { replace: true })}
            className="inline-flex min-h-touch items-center justify-center rounded-xl border border-border-subtle px-4 py-3 text-body-2 font-semibold text-earth transition-colors hover:bg-surface-hover disabled:opacity-50"
          >
            Cancel and stay a guest
          </button>
        </div>
      </form>
    </div>
  );
};
