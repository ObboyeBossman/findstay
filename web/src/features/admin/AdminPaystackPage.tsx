import React, { useCallback, useEffect, useId, useState } from 'react';
import {
  Banknote,
  CheckCircle2,
  KeyRound,
  Lock,
  RefreshCw,
  Save,
  ShieldCheck,
} from '../../components/icons';
import { AdminDashboardSkeleton } from '../../components/PortalShimmers';
import { useRouteLoadingGate } from '../../components/routeLoaderStore';
import { StatusBadge } from '../../components/StatusBadge';
import { InlineError, useToast } from '../../components/ui';
import { getSafeErrorMessage } from '../../lib/errorMessages';
import { useAuth } from '../identity';
import { formatGhsPesewas } from '../listing/pricing';
import { fetchAdminPaystackOverview, updateAdminPaystackConfig } from './api';
import type { AdminPaystackOverviewResponse } from './types';

function formatAccraTimestamp(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-GB', {
    timeZone: 'Africa/Accra',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function txStatusBadgeVariant(status: string): 'success' | 'warning' | 'error' | 'info' {
  switch (status) {
    case 'SUCCEEDED':
      return 'success';
    case 'FAILED':
    case 'ABANDONED':
      return 'error';
    default:
      return 'info';
  }
}

/**
 * Admin Paystack Gateway & Payment Analytics page:
 * - Paste and save Paystack API keys (encrypted at rest via AES-256-GCM) so all guest
 *   checkouts and owner payouts route through the administrator's Paystack account.
 * - View live payment volume, escrow balance, fees/commission, channel breakdown, and
 *   recent Paystack transactions.
 */
export const AdminPaystackPage: React.FC = () => {
  const { session, hasPermission } = useAuth();
  const { showToast } = useToast();
  const errorId = useId();

  const [loading, setLoading] = useState(Boolean(session?.access_token));
  const [error, setError] = useState<string | null>(null);
  const [overview, setOverview] = useState<AdminPaystackOverviewResponse | null>(null);

  const [mode, setMode] = useState<'TEST' | 'LIVE'>('TEST');
  const [publicKey, setPublicKey] = useState('');
  const [secretKey, setSecretKey] = useState('');
  const [webhookSecret, setWebhookSecret] = useState('');
  const [saving, setSaving] = useState(false);

  const canWrite = hasPermission('admin.setting.write');
  useRouteLoadingGate(loading);

  const loadOverview = useCallback(async () => {
    const token = session?.access_token;
    if (!token) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await fetchAdminPaystackOverview(token);
      setOverview(data);
      setMode(data.config.mode === 'LIVE' ? 'LIVE' : 'TEST');
      setPublicKey(data.config.publicKey ?? '');
    } catch (err) {
      setError(getSafeErrorMessage(err, 'Unable to load Paystack configuration and analytics.'));
    } finally {
      setLoading(false);
    }
  }, [session?.access_token]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = session?.access_token;
    if (!token || !canWrite) return;

    setSaving(true);
    setError(null);
    try {
      const updated = await updateAdminPaystackConfig(token, {
        mode,
        publicKey: publicKey.trim() || undefined,
        secretKey: secretKey.trim() || undefined,
        webhookSecret: webhookSecret.trim() || undefined,
      });
      setOverview((prev) => (prev ? { ...prev, config: updated } : prev));
      setSecretKey('');
      setWebhookSecret('');
      showToast({
        variant: 'success',
        title: 'Paystack keys saved',
        message: `Active mode: ${updated.mode} (${updated.source}). New payments now use your Paystack account.`,
      });
    } catch (err) {
      setError(getSafeErrorMessage(err, 'Unable to save Paystack keys.'));
    } finally {
      setSaving(false);
    }
  };

  const config = overview?.config;
  const analytics = overview?.analytics;
  const platformRevenuePesewas =
    (analytics?.totalCommissionPesewas ?? 0) + (analytics?.totalConvenienceFeePesewas ?? 0);

  return (
    <div className="w-full min-w-0 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge
            variant={config?.liveConfigured ? 'success' : 'warning'}
            label={
              config?.liveConfigured
                ? `Paystack Connected · ${config.mode}`
                : 'Stub Mode · Keys Not Set'
            }
          />
          {config?.source ? (
            <span className="rounded-full border border-border-subtle bg-surface-card px-2.5 py-0.5 text-nano font-semibold text-earth/75">
              Source: {config.source}
            </span>
          ) : null}
        </div>

        <button
          type="button"
          onClick={() => void loadOverview()}
          className="inline-flex w-fit items-center justify-center gap-1.5 rounded-full border border-border-subtle bg-surface-card px-3 py-1.5 text-caption font-semibold text-earth shadow-sm transition-colors hover:bg-surface-hover"
        >
          <RefreshCw className="h-3.5 w-3.5 text-olive" aria-hidden="true" />
          Refresh
        </button>
      </div>

      {error ? <InlineError id={errorId} message={error} /> : null}

      {loading || !overview ? (
        <AdminDashboardSkeleton />
      ) : (
        <>
          {/* KPI Analytics Summary */}
          <section aria-label="Paystack payment analytics" className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-border-subtle bg-surface-card p-4 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="text-caption font-semibold text-earth/70">Gross Collected</span>
                <Banknote className="h-4 w-4 text-olive" aria-hidden="true" />
              </div>
              <p className="mt-2 font-display text-heading-4 font-bold text-earth">
                {formatGhsPesewas(analytics?.totalGrossCollectedPesewas ?? 0)}
              </p>
              <p className="mt-1 text-nano text-earth/65">
                {analytics?.paidChargeCount ?? 0} paid · {analytics?.openChargeCount ?? 0} open charges
              </p>
            </div>

            <div className="rounded-2xl border border-border-subtle bg-surface-card p-4 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="text-caption font-semibold text-earth/70">Escrow Held</span>
                <Lock className="h-4 w-4 text-olive" aria-hidden="true" />
              </div>
              <p className="mt-2 font-display text-heading-4 font-bold text-earth">
                {formatGhsPesewas(analytics?.escrowBalanceHeldPesewas ?? 0)}
              </p>
              <p className="mt-1 text-nano text-earth/65">
                Released: {formatGhsPesewas(analytics?.totalEscrowReleasedPesewas ?? 0)}
              </p>
            </div>

            <div className="rounded-2xl border border-border-subtle bg-surface-card p-4 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="text-caption font-semibold text-earth/70">Platform Fees</span>
                <ShieldCheck className="h-4 w-4 text-olive" aria-hidden="true" />
              </div>
              <p className="mt-2 font-display text-heading-4 font-bold text-earth">
                {formatGhsPesewas(platformRevenuePesewas)}
              </p>
              <p className="mt-1 text-nano text-earth/65">
                Commission {formatGhsPesewas(analytics?.totalCommissionPesewas ?? 0)} · Fees{' '}
                {formatGhsPesewas(analytics?.totalConvenienceFeePesewas ?? 0)}
              </p>
            </div>

            <div className="rounded-2xl border border-border-subtle bg-surface-card p-4 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="text-caption font-semibold text-earth/70">Transactions</span>
                <CheckCircle2 className="h-4 w-4 text-olive" aria-hidden="true" />
              </div>
              <p className="mt-2 font-display text-heading-4 font-bold text-earth">
                {analytics?.succeededTxCount ?? 0}
              </p>
              <p className="mt-1 text-nano text-earth/65">
                Succeeded · {analytics?.failedTxCount ?? 0} failed / abandoned
              </p>
            </div>
          </section>

          {/* Paystack API Keys Configuration */}
          <section
            aria-label="Paystack API keys"
            className="rounded-2xl border border-border-subtle bg-surface-card p-4 shadow-sm sm:p-6"
          >
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border-subtle pb-4">
              <div className="space-y-1">
                <h2 className="flex items-center gap-2 font-display text-heading-5 font-bold text-earth">
                  <KeyRound className="h-4 w-4 text-olive" aria-hidden="true" />
                  <span>Paystack Account Keys</span>
                </h2>
                <p className="text-caption text-earth/75">
                  Paste your Paystack keys below. Secret keys are encrypted at rest with AES-256-GCM
                  and immediately route all checkouts and payouts to your Paystack account.
                </p>
              </div>
              {config?.updatedAt ? (
                <span className="text-nano text-earth/60">
                  Updated {formatAccraTimestamp(config.updatedAt)}
                </span>
              ) : null}
            </div>

            <form onSubmit={handleSave} className="mt-4 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="block space-y-1.5">
                  <span className="text-caption font-semibold text-earth">Environment Mode</span>
                  <select
                    value={mode}
                    onChange={(e) => setMode(e.target.value === 'LIVE' ? 'LIVE' : 'TEST')}
                    disabled={!canWrite || saving}
                    className="w-full rounded-xl border border-border-subtle bg-surface-card px-3 py-2 text-body-2 text-earth focus:border-olive focus:outline-none"
                  >
                    <option value="TEST">TEST (Paystack Sandbox)</option>
                    <option value="LIVE">LIVE (Real GHS Payments)</option>
                  </select>
                </label>

                <label className="block space-y-1.5">
                  <span className="text-caption font-semibold text-earth">
                    Paystack Public Key
                  </span>
                  <input
                    type="text"
                    value={publicKey}
                    onChange={(e) => setPublicKey(e.target.value)}
                    disabled={!canWrite || saving}
                    placeholder="pk_test_... or pk_live_..."
                    autoComplete="off"
                    className="w-full rounded-xl border border-border-subtle bg-surface-card px-3 py-2 font-mono text-caption text-earth focus:border-olive focus:outline-none"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-caption font-semibold text-earth">
                    Paystack Secret Key
                    {config?.secretKeyHint ? (
                      <span className="ml-2 font-normal text-earth/65">
                        (Saved: {config.secretKeyHint})
                      </span>
                    ) : null}
                  </span>
                  <input
                    type="password"
                    value={secretKey}
                    onChange={(e) => setSecretKey(e.target.value)}
                    disabled={!canWrite || saving}
                    placeholder={
                      config?.secretKeyConfigured
                        ? 'Leave blank to keep saved secret key'
                        : 'sk_test_... or sk_live_...'
                    }
                    autoComplete="new-password"
                    className="w-full rounded-xl border border-border-subtle bg-surface-card px-3 py-2 font-mono text-caption text-earth focus:border-olive focus:outline-none"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-caption font-semibold text-earth">
                    Webhook Secret (Optional)
                    {config?.webhookSecretHint ? (
                      <span className="ml-2 font-normal text-earth/65">
                        (Saved: {config.webhookSecretHint})
                      </span>
                    ) : null}
                  </span>
                  <input
                    type="password"
                    value={webhookSecret}
                    onChange={(e) => setWebhookSecret(e.target.value)}
                    disabled={!canWrite || saving}
                    placeholder="Defaults to Secret Key if left blank"
                    autoComplete="new-password"
                    className="w-full rounded-xl border border-border-subtle bg-surface-card px-3 py-2 font-mono text-caption text-earth focus:border-olive focus:outline-none"
                  />
                </label>
              </div>

              <div className="rounded-xl border border-border-subtle bg-surface-muted/50 px-3.5 py-2.5 text-caption text-earth/80">
                <span className="font-semibold text-earth">Paystack Webhook URL:</span>{' '}
                <code className="font-mono text-micro">/api/v1/webhooks/paystack/charges</code>{' '}
                (and <code className="font-mono text-micro">/api/v1/webhooks/paystack/transfers</code> for payouts)
              </div>

              {canWrite ? (
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex min-h-touch items-center justify-center gap-2 rounded-full bg-olive px-5 py-2 text-caption font-semibold text-on-brand shadow-sm transition-opacity hover:opacity-90 disabled:opacity-60"
                  >
                    <Save className="h-4 w-4" aria-hidden="true" />
                    <span>{saving ? 'Saving keys…' : 'Save Paystack keys'}</span>
                  </button>
                </div>
              ) : null}
            </form>
          </section>

          {/* Channel Breakdown + Recent Transactions */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <section
              aria-label="Payment channels"
              className="rounded-2xl border border-border-subtle bg-surface-card p-4 shadow-sm sm:p-5"
            >
              <h2 className="font-display text-heading-5 font-bold text-earth">By Channel</h2>
              <p className="mt-0.5 text-caption text-earth/65">Succeeded payments by method</p>

              {(analytics?.byChannel ?? []).length === 0 ? (
                <p className="mt-4 text-caption text-earth/65">No completed payments yet.</p>
              ) : (
                <ul className="mt-4 space-y-2.5">
                  {analytics?.byChannel.map((item) => (
                    <li
                      key={item.channel}
                      className="flex items-center justify-between rounded-xl border border-border-subtle bg-surface-muted/40 px-3.5 py-2.5"
                    >
                      <div>
                        <p className="text-caption font-semibold text-earth">{item.channel}</p>
                        <p className="text-nano text-earth/65">{item.count} transactions</p>
                      </div>
                      <span className="text-caption font-bold text-earth">
                        {formatGhsPesewas(item.totalPesewas)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section
              aria-label="Recent Paystack transactions"
              className="rounded-2xl border border-border-subtle bg-surface-card p-4 shadow-sm sm:p-5 lg:col-span-2"
            >
              <h2 className="font-display text-heading-5 font-bold text-earth">
                Recent Transactions
              </h2>
              <p className="mt-0.5 text-caption text-earth/65">
                Latest 20 checkout attempts across FindStay
              </p>

              {(analytics?.recentTransactions ?? []).length === 0 ? (
                <p className="mt-4 text-caption text-earth/65">
                  No Paystack transactions recorded yet.
                </p>
              ) : (
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full min-w-max border-collapse text-left text-caption">
                    <thead>
                      <tr className="border-b border-border-subtle text-nano font-bold uppercase tracking-wider text-earth/60">
                        <th className="pb-2 pr-3">Reference</th>
                        <th className="pb-2 pr-3">Channel</th>
                        <th className="pb-2 pr-3">Status</th>
                        <th className="pb-2 pr-3 text-right">Amount</th>
                        <th className="pb-2 text-right">Time (GMT)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border-subtle">
                      {analytics?.recentTransactions.map((tx) => (
                        <tr key={tx.id}>
                          <td className="py-2.5 pr-3 font-mono text-micro text-earth">
                            {tx.reference}
                          </td>
                          <td className="py-2.5 pr-3 text-earth/80">{tx.channel}</td>
                          <td className="py-2.5 pr-3">
                            <StatusBadge
                              variant={txStatusBadgeVariant(tx.status)}
                              label={tx.status}
                            />
                          </td>
                          <td className="py-2.5 pr-3 text-right font-semibold text-earth">
                            {formatGhsPesewas(tx.amountPesewas)}
                          </td>
                          <td className="py-2.5 text-right text-nano text-earth/65">
                            {formatAccraTimestamp(tx.verifiedAt ?? tx.createdAt)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
};
