import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import ownerBeaverBellUrl from '../../assets/owner-beaver-bell.png';
import {
  Check,
  CheckCheck,
  Inbox,
  Mail,
  MailCheck,
  RefreshCw,
  Sliders,
  type LucideIcon,
} from '../../components/icons';
import { NotificationsSkeleton } from '../../components/PortalShimmers';
import { usePortalSubnav } from '../../components/portalSubnavStore';
import { useRouteLoadingGate } from '../../components/routeLoaderStore';
import { StatusBadge } from '../../components/StatusBadge';
import { useToast } from '../../components/ui';
import { ApiClientError } from '../../lib/api';
import { readCache, writeCache } from '../../lib/resourceCache';
import { useAuth } from '../identity';
import { formatAccraDateTime } from '../organization';
import {
  emitNotificationsChanged,
  fetchNotificationPreferences,
  fetchNotifications,
  formatEventLabel,
  markAllNotificationsRead,
  markNotificationRead,
  updateNotificationPreferences,
} from './api';
import type {
  NotificationChannel,
  NotificationItem,
  NotificationPreferenceItem,
} from './types';

type Tab = 'all' | 'unread' | 'read' | 'preferences';

const CHANNELS: readonly NotificationChannel[] = ['IN_APP', 'EMAIL', 'SMS'];

/**
 * Notification Inbox & Channel Preferences screen (`/notifications`) — S1-10-T6.
 * Strictly uses FindStay design tokens and formats timestamps in `Africa/Accra`.
 */
interface CachedNotifications {
  items: NotificationItem[];
  unreadCount: number;
  preferences: NotificationPreferenceItem[];
  smsChannelActive: boolean;
}

export const NotificationsPage: React.FC = () => {
  const { session } = useAuth();
  const { showToast } = useToast();
  const { pathname } = useLocation();
  const inPortalShell = pathname.startsWith('/owner') || pathname.startsWith('/admin');
  const token = session?.access_token ?? '';
  const cacheKey = `notifications:${session?.user.id ?? 'anon'}`;
  const initialCached = readCache<CachedNotifications>(cacheKey);

  const [activeTab, setActiveTab] = useState<Tab>('all');
  const [loading, setLoading] = useState(!initialCached && Boolean(token));
  const [error, setError] = useState<string | null>(null);
  const [items, setItems] = useState<NotificationItem[]>(() => initialCached?.items ?? []);
  const [unreadCount, setUnreadCount] = useState(() => initialCached?.unreadCount ?? 0);
  const [markingAll, setMarkingAll] = useState(false);
  const [markingId, setMarkingId] = useState<string | null>(null);

  const [preferences, setPreferences] = useState<NotificationPreferenceItem[]>(
    () => initialCached?.preferences ?? [],
  );
  const [smsChannelActive, setSmsChannelActive] = useState(
    () => initialCached?.smsChannelActive ?? false,
  );
  const [savingPrefs, setSavingPrefs] = useState(false);

  useRouteLoadingGate(loading);

  const loadData = useCallback(
    async (force = false) => {
      if (!token) {
        setLoading(false);
        return;
      }
      if (!force) {
        const cached = readCache<CachedNotifications>(cacheKey);
        if (cached) {
          setItems(cached.items);
          setUnreadCount(cached.unreadCount);
          setPreferences(cached.preferences);
          setSmsChannelActive(cached.smsChannelActive);
          setLoading(false);
          return;
        }
      }
      setLoading(true);
      setError(null);
      try {
        const [inbox, prefs] = await Promise.all([
          fetchNotifications(token, 50, 0),
          fetchNotificationPreferences(token),
        ]);
        setItems(inbox.items);
        setUnreadCount(inbox.unreadCount);
        setPreferences(prefs.preferences);
        setSmsChannelActive(prefs.smsChannelActive);
        writeCache<CachedNotifications>(cacheKey, {
          items: inbox.items,
          unreadCount: inbox.unreadCount,
          preferences: prefs.preferences,
          smsChannelActive: prefs.smsChannelActive,
        });
        emitNotificationsChanged(inbox.unreadCount);
      } catch (err) {
        setError(
          err instanceof ApiClientError
            ? err.message
            : 'Unable to load notifications right now.',
        );
      } finally {
        setLoading(false);
      }
    },
    [cacheKey, token],
  );

  useEffect(() => {
    loadData();
  }, [loadData]);

  const readCount = useMemo(
    () => items.filter((item) => item.readAt !== null).length,
    [items],
  );

  const displayedItems = useMemo(() => {
    if (activeTab === 'unread') {
      return items.filter((item) => item.readAt === null);
    }
    if (activeTab === 'read') {
      return items.filter((item) => item.readAt !== null);
    }
    return items;
  }, [activeTab, items]);

  const groupedPreferences = useMemo(() => {
    const map = new Map<string, Map<NotificationChannel, NotificationPreferenceItem>>();
    for (const pref of preferences) {
      const row = map.get(pref.eventType) ?? new Map<NotificationChannel, NotificationPreferenceItem>();
      row.set(pref.channel, pref);
      map.set(pref.eventType, row);
    }
    return Array.from(map.entries());
  }, [preferences]);

  const handleMarkOne = async (id: string) => {
    if (!token) return;
    setMarkingId(id);
    try {
      const updated = await markNotificationRead(token, id);
      const nextUnread = Math.max(0, unreadCount - 1);
      setItems((prev) => {
        const nextItems = prev.map((item) => (item.id === id ? updated : item));
        const cached = readCache<CachedNotifications>(cacheKey);
        if (cached) {
          writeCache(cacheKey, { ...cached, items: nextItems, unreadCount: nextUnread });
        }
        return nextItems;
      });
      setUnreadCount(nextUnread);
      emitNotificationsChanged(nextUnread);
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Could not update alert',
        message: err instanceof ApiClientError ? err.message : 'Please try again.',
      });
    } finally {
      setMarkingId(null);
    }
  };

  const handleMarkAll = async () => {
    if (!token || unreadCount === 0) return;
    setMarkingAll(true);
    try {
      const res = await markAllNotificationsRead(token);
      const nowIso = new Date().toISOString();
      setItems((prev) => {
        const nextItems = prev.map((item) => (item.readAt ? item : { ...item, readAt: nowIso }));
        const cached = readCache<CachedNotifications>(cacheKey);
        if (cached) {
          writeCache(cacheKey, { ...cached, items: nextItems, unreadCount: res.unreadCount });
        }
        return nextItems;
      });
      setUnreadCount(res.unreadCount);
      emitNotificationsChanged(res.unreadCount);
      showToast({
        variant: 'success',
        title: 'All notifications marked as read',
      });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Could not mark all as read',
        message: err instanceof ApiClientError ? err.message : 'Please try again.',
      });
    } finally {
      setMarkingAll(false);
    }
  };

  const handleTogglePreference = async (
    eventType: string,
    channel: NotificationChannel,
    currentEnabled: boolean,
  ) => {
    if (!token) return;
    setSavingPrefs(true);
    try {
      const updated = await updateNotificationPreferences(token, [
        { eventType, channel, enabled: !currentEnabled },
      ]);
      setPreferences(updated.preferences);
      setSmsChannelActive(updated.smsChannelActive);
      const cached = readCache<CachedNotifications>(cacheKey);
      if (cached) {
        writeCache(cacheKey, {
          ...cached,
          preferences: updated.preferences,
          smsChannelActive: updated.smsChannelActive,
        });
      }
      showToast({
        variant: 'success',
        title: 'Preference saved',
        message: `${formatEventLabel(eventType)} (${channel}) ${!currentEnabled ? 'enabled' : 'disabled'}.`,
      });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Could not save preference',
        message: err instanceof ApiClientError ? err.message : 'Please try again.',
      });
    } finally {
      setSavingPrefs(false);
    }
  };

  const notificationTabs: ReadonlyArray<{
    id: Tab;
    label: string;
    icon: LucideIcon;
    badge?: number;
  }> = [
    { id: 'all', label: 'All', icon: Inbox, badge: items.length },
    { id: 'unread', label: 'Unread', icon: Mail, badge: unreadCount },
    { id: 'read', label: 'Read', icon: MailCheck, badge: readCount },
    { id: 'preferences', label: 'Options', icon: Sliders },
  ];

  usePortalSubnav(
    inPortalShell
      ? {
          ariaLabel: 'Notification views',
          items: notificationTabs,
          activeId: activeTab,
          onSelect: (id) => setActiveTab(id as Tab),
          footerAction: {
            label: markingAll ? 'Marking…' : 'Mark read',
            disabled: unreadCount === 0 || markingAll,
            onClick: handleMarkAll,
          },
        }
      : null,
  );

  if (loading) {
    return <NotificationsSkeleton />;
  }

  if (error) {
    return (
      <div className="space-y-4 rounded-2xl border border-status-error-border bg-surface-card p-6">
        <StatusBadge variant="error" label="Could not load notifications" />
        <p className="text-body-2 text-earth/80">{error}</p>
        <button
          type="button"
          onClick={() => void loadData(true)}
          className="inline-flex min-h-touch items-center gap-2 rounded-lg bg-olive px-4 py-2 text-caption font-semibold text-ivory hover:bg-olive-hover"
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          <span>Retry</span>
        </button>
      </div>
    );
  }

  const notificationBody =
    activeTab === 'preferences' ? (
      <section
        aria-label="Notification channel preferences"
        className="space-y-4 rounded-2xl border border-border-subtle bg-surface-card p-4 shadow-sm sm:rounded-3xl sm:p-8"
      >
        {!smsChannelActive ? (
          <div className="rounded-xl border border-status-info-border/50 bg-status-info-bg/50 p-3 text-micro text-earth sm:rounded-2xl sm:p-4 sm:text-caption">
            SMS alerts are in fallback mode; alerts deliver via In-App Inbox and Email.
          </div>
        ) : null}

        <div className="divide-y divide-border-subtle/75">
          {groupedPreferences.map(([eventType, channelMap]) => (
            <div
              key={eventType}
              className="flex flex-col gap-2.5 py-3.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:py-4"
            >
              <div className="min-w-0">
                <p className="text-caption font-semibold text-earth sm:text-body-2">{formatEventLabel(eventType)}</p>
                <p className="truncate font-mono text-nano text-earth/55 sm:text-micro">{eventType}</p>
              </div>
              <div className="flex flex-wrap gap-1.5 sm:gap-2">
                {CHANNELS.map((channel) => {
                  const item = channelMap.get(channel);
                  if (!item) return null;
                  return (
                    <button
                      key={channel}
                      type="button"
                      disabled={savingPrefs}
                      aria-pressed={item.enabled}
                      onClick={() =>
                        handleTogglePreference(eventType, channel, item.enabled)
                      }
                      className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-micro font-semibold transition-colors disabled:opacity-60 sm:px-3.5 sm:py-1.5 sm:text-caption ${
                        item.enabled
                          ? 'border-status-info-border bg-status-info-border text-earth shadow-sm hover:bg-status-info-fg hover:text-on-brand'
                          : 'border-border-subtle bg-canvas text-earth/75 hover:bg-surface-hover'
                      }`}
                    >
                      <span>{channel === 'IN_APP' ? 'In-App' : channel}</span>
                      <span>{item.enabled ? 'On' : 'Off'}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </section>
    ) : displayedItems.length === 0 ? (
      <section
        aria-label="Notifications empty state"
        className="flex min-h-96 flex-col items-center justify-center px-4 py-12 text-center sm:py-20"
      >
        <img
          src={ownerBeaverBellUrl}
          alt="3D beaver sitting gently beside a pastel-blue notification bell"
          className="fs-beaver-float h-44 w-44 object-contain sm:h-52 sm:w-52"
        />
        <h2 className="mt-4 font-ui text-heading-5 font-medium tracking-tight text-earth sm:text-heading-4">
          {activeTab === 'read'
            ? 'No read notifications yet'
            : activeTab === 'unread'
              ? 'No unread notifications'
              : 'No notifications yet'}
        </h2>
      </section>
    ) : (
      <div className="space-y-3">
        {displayedItems.map((item) => {
          const isUnread = item.readAt === null;
          return (
            <article
              key={item.id}
              className={`rounded-3xl border p-5 transition-colors sm:p-6 ${
                isUnread
                  ? 'border-status-info-border/60 bg-surface-card shadow-sm'
                  : 'border-border-subtle bg-surface-card/70'
              }`}
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    {isUnread ? (
                      <StatusBadge variant="info" label="Unread" />
                    ) : (
                      <StatusBadge variant="success" label="Read" />
                    )}
                    <span className="text-caption font-medium text-earth/65">
                      {formatEventLabel(item.eventType)}
                    </span>
                  </div>
                  <h2 className="font-display text-body-1 font-bold text-earth">
                    {item.title}
                  </h2>
                  <p className="text-body-2 text-earth/75">{item.body}</p>
                  <p className="text-caption text-earth/55">
                    {formatAccraDateTime(item.createdAt)}
                  </p>
                </div>

                {isUnread ? (
                  <button
                    type="button"
                    disabled={markingId === item.id}
                    onClick={() => handleMarkOne(item.id)}
                    className="inline-flex min-h-touch shrink-0 items-center justify-center gap-1.5 rounded-full border border-border-subtle bg-canvas px-4 py-2 text-caption font-semibold text-earth hover:bg-surface-hover disabled:opacity-60"
                  >
                    <Check className="h-4 w-4" aria-hidden="true" />
                    <span>{markingId === item.id ? 'Saving…' : 'Mark as read'}</span>
                  </button>
                ) : null}
              </div>
            </article>
          );
        })}
      </div>
    );

  return (
    <div className="space-y-5">
      {!inPortalShell ? (
        <div className="overflow-hidden rounded-3xl border border-border-subtle bg-surface-card shadow-sm">
          <div className="grid grid-cols-1 lg:grid-cols-12">
            {/* Left Notification Rail matching PortalShell second sidebar */}
            <aside
              aria-label="Notification views"
              className="bg-ivory/50 p-4 sm:p-5 lg:col-span-3"
            >
              <div className="flex items-center justify-between gap-2 px-3 pb-3">
                <h1 className="font-ui text-ui-title font-semibold text-earth">
                  Notifications
                </h1>
                <StatusBadge
                  variant={unreadCount > 0 ? 'info' : 'success'}
                  label={unreadCount > 0 ? `${unreadCount} Unread` : 'Caught Up'}
                />
              </div>

              <nav aria-label="Notification navigation" className="flex flex-wrap gap-1 lg:flex-col">
                {notificationTabs.map((tab) => {
                  const Icon = tab.icon;
                  const active = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      aria-current={active ? 'page' : undefined}
                      onClick={() => setActiveTab(tab.id)}
                      className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-left text-caption transition-all lg:w-full lg:text-body-2 ${
                        active
                          ? 'bg-surface-card font-semibold text-earth shadow-sm'
                          : 'font-medium text-earth/75 hover:bg-surface-card/65 hover:text-earth'
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0 text-earth/75" aria-hidden="true" />
                      <span className="truncate">{tab.label}</span>
                      {tab.badge !== undefined ? (
                        <span className="ml-auto rounded-full bg-surface-muted px-2 py-0.5 text-nano font-bold text-earth/75">
                          {tab.badge}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </nav>

              <div className="mt-4 pt-2">
                <button
                  type="button"
                  disabled={unreadCount === 0 || markingAll}
                  onClick={handleMarkAll}
                  className="inline-flex min-h-touch w-full items-center justify-center gap-2 rounded-xl border border-border-subtle bg-surface-card px-3 py-2 text-caption font-semibold text-earth shadow-sm transition-colors hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <CheckCheck className="h-4 w-4" aria-hidden="true" />
                  <span>{markingAll ? 'Marking…' : 'Mark all as read'}</span>
                </button>
              </div>
            </aside>

            <div className="p-5 sm:p-6 lg:col-span-9">{notificationBody}</div>
          </div>
        </div>
      ) : (
        notificationBody
      )}
    </div>
  );
};
