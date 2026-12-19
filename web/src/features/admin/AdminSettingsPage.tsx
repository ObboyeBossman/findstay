import { getSafeErrorMessage } from '../../lib/errorMessages';
import React, { useCallback, useEffect, useId, useState } from 'react';
import { Flag, Save, Settings } from '../../components/icons';
import { AdminListSkeleton } from '../../components/PortalShimmers';
import { useRouteLoadingGate } from '../../components/routeLoaderStore';
import { InlineError, useToast } from '../../components/ui';
import { invalidateCache, readCache, writeCache } from '../../lib/resourceCache';
import { useAuth } from '../identity';
import { fetchPlatformSettings, updatePlatformSetting } from './api';
import type { PlatformSettingItem } from './types';
import { validatePlatformSettingValue } from './validation';

function formatSettingTitle(key: string): string {
  switch (key) {
    case 'privacy.policy_version':
      return 'Privacy Policy Version';
    case 'flag.auth.sms_otp':
      return 'SMS Verification Codes (OTP)';
    case 'flag.notifications.sms':
      return 'SMS Notifications';
    default:
      return key
        .replace(/^flag\./, '')
        .replace(/[._]/g, ' ')
        .replace(/\b\w/g, (c) => c.toUpperCase());
  }
}

/**
 * Admin Platform Settings & Feature Flags (`SCR-21B`, `S1-16-T5`):
 * Reads and updates `admin.platform_setting` rows with old -> new value audit logging.
 */
export const AdminSettingsPage: React.FC = () => {
  const { session, hasPermission } = useAuth();
  const { showToast } = useToast();
  const errorId = useId();

  const settingsCacheKey = 'admin:settings';
  const initialSettingsCached = readCache<PlatformSettingItem[]>(settingsCacheKey);

  const [loading, setLoading] = useState(!initialSettingsCached && Boolean(session?.access_token));
  const [error, setError] = useState<string | null>(null);
  const [settings, setSettings] = useState<PlatformSettingItem[]>(
    () => initialSettingsCached ?? [],
  );
  const [draftValues, setDraftValues] = useState<Record<string, string>>(() => {
    const drafts: Record<string, string> = {};
    for (const item of initialSettingsCached ?? []) {
      drafts[item.key] = item.value;
    }
    return drafts;
  });
  const [savingKey, setSavingKey] = useState<string | null>(null);

  const canWrite = hasPermission('admin.setting.write');
  useRouteLoadingGate(loading);

  const loadSettings = useCallback(
    async (force = false) => {
      const token = session?.access_token;
      if (!token) {
        setLoading(false);
        return;
      }
      if (!force) {
        const cached = readCache<PlatformSettingItem[]>(settingsCacheKey);
        if (cached) {
          setSettings(cached);
          const initialDrafts: Record<string, string> = {};
          for (const item of cached) {
            initialDrafts[item.key] = item.value;
          }
          setDraftValues(initialDrafts);
          setLoading(false);
          return;
        }
      }
      setLoading(true);
      setError(null);
      try {
        const list = await fetchPlatformSettings(token);
        writeCache(settingsCacheKey, list);
        setSettings(list);
        const initialDrafts: Record<string, string> = {};
        for (const item of list) {
          initialDrafts[item.key] = item.value;
        }
        setDraftValues(initialDrafts);
      } catch (err) {
        setError(getSafeErrorMessage(err, 'Unable to load platform settings.'));
      } finally {
        setLoading(false);
      }
    },
    [session?.access_token],
  );

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const handleSaveSetting = async (item: PlatformSettingItem, nextValue: string) => {
    const token = session?.access_token;
    if (!token || !canWrite) return;

    const validationErr = validatePlatformSettingValue(item.key, nextValue, item.isFeatureFlag);
    if (validationErr) {
      setError(validationErr);
      return;
    }

    setSavingKey(item.key);
    setError(null);
    try {
      const updated = await updatePlatformSetting(token, item.key, nextValue.trim());
      setSettings((prev) => {
        const nextList = prev.map((s) => (s.key === updated.key ? updated : s));
        writeCache(settingsCacheKey, nextList);
        return nextList;
      });
      invalidateCache('admin:audit:');
      setDraftValues((prev) => ({ ...prev, [updated.key]: updated.value }));
      showToast({
        variant: 'success',
        title: 'Setting updated',
        message: `${updated.key} updated to "${updated.value}" and recorded in the audit log.`,
      });
    } catch (err) {
      setError(getSafeErrorMessage(err, 'Unable to update setting.'));
    } finally {
      setSavingKey(null);
    }
  };

  const parameters = settings.filter((s) => !s.isFeatureFlag);
  const featureFlags = settings.filter((s) => s.isFeatureFlag);

  return (
    <div className="space-y-5">
      {error ? <InlineError id={errorId} message={error} /> : null}

      {loading ? (
        <AdminListSkeleton rows={4} />
      ) : (
        <>
          {/* Section 1: Platform Parameters */}
          <section className="rounded-3xl border border-border-subtle bg-surface-card p-6 shadow-md sm:p-8">
            <header className="flex items-center gap-2.5 border-b border-border-subtle/75 pb-4">
              <Settings className="h-5 w-5 text-olive" aria-hidden="true" />
              <h2 className="font-display text-heading-5 font-bold text-earth sm:text-heading-4">
                Platform Parameters
              </h2>
            </header>

            <ul className="mt-2 divide-y divide-border-subtle/75">
              {parameters.map((item) => {
                const currentDraft = draftValues[item.key] ?? item.value;
                const isDirty = currentDraft.trim() !== item.value;
                return (
                  <li
                    key={item.key}
                    className="grid grid-cols-1 gap-3 py-5 lg:grid-cols-12 lg:items-center lg:gap-6"
                  >
                    <div className="lg:col-span-6">
                      <span className="block text-body-2 font-semibold text-earth">
                        {formatSettingTitle(item.key)}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5 lg:col-span-6 lg:justify-end">
                      <input
                        type="text"
                        aria-label={`Value for ${item.key}`}
                        disabled={!canWrite}
                        value={currentDraft}
                        onChange={(e) =>
                          setDraftValues((prev) => ({ ...prev, [item.key]: e.target.value }))
                        }
                        className="w-full rounded-xl border border-border-subtle bg-canvas px-4 py-2.5 text-body-2 text-earth focus:border-status-info-border focus:outline-none focus:ring-2 focus:ring-status-info-border/25 disabled:opacity-60 sm:w-52"
                      />
                      {canWrite ? (
                        <button
                          type="button"
                          disabled={!isDirty || savingKey === item.key}
                          onClick={() => void handleSaveSetting(item, currentDraft)}
                          className="inline-flex items-center gap-1.5 rounded-full bg-olive px-5 py-2.5 text-body-2 font-semibold text-on-brand shadow-sm transition-colors hover:bg-olive-hover disabled:opacity-50"
                        >
                          <Save className="h-4 w-4" aria-hidden="true" />
                          {savingKey === item.key ? 'Saving…' : 'Update'}
                        </button>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>

          {/* Section 2: Feature Flags */}
          <section className="rounded-3xl border border-border-subtle bg-surface-card p-6 shadow-md sm:p-8">
            <header className="flex items-center gap-2.5 border-b border-border-subtle/75 pb-4">
              <Flag className="h-5 w-5 text-olive" aria-hidden="true" />
              <h2 className="font-display text-heading-5 font-bold text-earth sm:text-heading-4">
                Feature Flags
              </h2>
            </header>

            <ul className="mt-2 divide-y divide-border-subtle/75">
              {featureFlags.map((flag) => {
                const enabled = flag.value.toLowerCase() === 'true';
                return (
                  <li
                    key={flag.key}
                    className="flex flex-col gap-3 py-5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="text-body-2 font-semibold text-earth">
                        {formatSettingTitle(flag.key)}
                      </span>
                      <span
                        className={`rounded-full px-3 py-0.5 text-caption font-semibold ${
                          enabled
                            ? 'bg-status-success-bg text-status-success-fg'
                            : 'bg-surface-muted text-earth/75'
                        }`}
                      >
                        {enabled ? 'On' : 'Off'}
                      </span>
                    </div>

                    {canWrite ? (
                      <button
                        type="button"
                        role="switch"
                        aria-checked={enabled}
                        disabled={savingKey === flag.key}
                        onClick={() => void handleSaveSetting(flag, enabled ? 'false' : 'true')}
                        className={`inline-flex shrink-0 items-center gap-2 rounded-full border px-5 py-2.5 text-body-2 font-semibold shadow-sm transition-colors disabled:opacity-50 ${
                          enabled
                            ? 'border-olive bg-olive text-on-brand hover:bg-olive-hover'
                            : 'border-border-subtle bg-canvas text-earth hover:bg-surface-hover'
                        }`}
                      >
                        {savingKey === flag.key
                          ? 'Updating…'
                          : enabled
                            ? 'Disable'
                            : 'Enable'}
                      </button>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </section>
        </>
      )}
    </div>
  );
};
