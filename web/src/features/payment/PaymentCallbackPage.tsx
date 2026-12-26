import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, ShieldCheck, XCircle } from '../../components/icons';
import { InlineError } from '../../components/ui';
import { getSafeErrorMessage } from '../../lib/errorMessages';
import { invalidateCache } from '../../lib/resourceCache';
import { useAuth } from '../identity';
import { formatGhsPesewas } from '../listing';
import { verifyPaymentTransaction } from './api';
import type { BookingPaymentResponse } from './types';

/**
 * Hosted checkout callback page (`/payments/callback`, `S2-09`).
 * Verifies the transaction reference server-side against Paystack (or the local dev stub)
 * before showing payment confirmation. Never trusts query params alone.
 */
export const PaymentCallbackPage: React.FC = () => {
  const { session } = useAuth();
  const [searchParams] = useSearchParams();
  const reference = searchParams.get('reference') ?? searchParams.get('trxref') ?? '';
  const isStub = searchParams.get('stub') === 'true';

  const [payment, setPayment] = useState<BookingPaymentResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const token = session?.access_token;
    if (!token) {
      setLoading(false);
      return;
    }
    if (!reference.trim()) {
      setError('Missing payment reference in callback URL.');
      setLoading(false);
      return;
    }

    let active = true;
    setLoading(true);
    setError(null);
    verifyPaymentTransaction(token, reference.trim())
      .then((res) => {
        if (!active) return;
        setPayment(res);
        invalidateCache('owner:bookings:');
        invalidateCache('owner:calendar:');
        invalidateCache('public:listings:');
      })
      .catch((err) => {
        if (!active) return;
        setError(getSafeErrorMessage(err, 'Unable to verify payment right now.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [reference, session?.access_token]);

  const paid = payment?.status === 'PAID';

  return (
    <div className="mx-auto max-w-lg py-10">
      <div className="space-y-4 rounded-3xl border border-border-subtle bg-surface-card p-6 text-center shadow-sm sm:p-8">
        {loading ? (
          <>
            <ShieldCheck className="mx-auto h-10 w-10 text-olive" aria-hidden="true" />
            <h1 className="font-display text-heading-4 font-bold text-earth">
              Verifying payment…
            </h1>
            <p className="text-body-2 text-earth/70">
              Confirming your escrow payment with the payment provider.
            </p>
          </>
        ) : error ? (
          <>
            <XCircle className="mx-auto h-10 w-10 text-status-error-fg" aria-hidden="true" />
            <h1 className="font-display text-heading-4 font-bold text-earth">
              Payment not verified
            </h1>
            <InlineError id="payment-callback-error" message={error} />
          </>
        ) : paid && payment ? (
          <>
            <CheckCircle2 className="mx-auto h-10 w-10 text-status-success-fg" aria-hidden="true" />
            <h1 className="font-display text-heading-4 font-bold text-earth">
              Payment held in escrow
            </h1>
            <p className="text-body-2 text-earth/75">
              We received <strong>{formatGhsPesewas(payment.totalPesewas)}</strong>. Your booking is
              now confirmed and funds stay safely in FindStay escrow until your stay is completed.
            </p>
            {isStub ? (
              <p className="rounded-xl bg-status-warning-bg px-3 py-2 text-micro font-medium text-status-warning-fg">
                Local dev stub mode: no real money was charged.
              </p>
            ) : null}
          </>
        ) : (
          <>
            <ShieldCheck className="mx-auto h-10 w-10 text-status-warning-fg" aria-hidden="true" />
            <h1 className="font-display text-heading-4 font-bold text-earth">
              Payment status: {payment?.status ?? 'PENDING'}
            </h1>
            <p className="text-body-2 text-earth/75">
              If you completed Mobile Money or card approval, check your bookings list in a moment.
            </p>
          </>
        )}

        <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
          <Link
            to="/profile?tab=bookings"
            className="inline-flex min-h-touch items-center rounded-full bg-olive px-5 text-caption font-semibold text-on-brand hover:bg-olive-hover"
          >
            View my bookings
          </Link>
          <Link
            to="/"
            className="inline-flex min-h-touch items-center rounded-full border border-border-subtle bg-canvas px-5 text-caption font-semibold text-earth hover:bg-surface-hover"
          >
            Browse stays
          </Link>
        </div>
      </div>
    </div>
  );
};
