import type React from 'react';
import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react';
import { openSignInPrompt } from '../../components/SignInPromptModal';
import { useToast } from '../../components/ui';
import { getSafeErrorMessage } from '../../lib/errorMessages';
import { invalidateCache, readCache, writeCache } from '../../lib/resourceCache';
import { useAuth } from '../identity/AuthContext';
import { addWishlistItem, fetchWishlist, removeWishlistItem } from './api';
import type { PublicListingProjection } from './types';

interface WishlistStoreSnapshot {
  userId: string | null;
  items: PublicListingProjection[];
  loading: boolean;
  loaded: boolean;
  error: string | null;
}

const EMPTY_SNAPSHOT: WishlistStoreSnapshot = {
  userId: null,
  items: [],
  loading: false,
  loaded: false,
  error: null,
};

let snapshot: WishlistStoreSnapshot = EMPTY_SNAPSHOT;
let inFlightPromise: { userId: string; promise: Promise<void> } | null = null;
const listeners = new Set<() => void>();

function emit(): void {
  listeners.forEach((listener) => listener());
}

function setSnapshot(next: WishlistStoreSnapshot): void {
  snapshot = next;
  emit();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): WishlistStoreSnapshot {
  return snapshot;
}

function cacheKeyFor(userId: string): string {
  return `wishlist:${userId}`;
}

async function loadWishlistForUser(
  userId: string,
  accessToken: string,
  force = false,
): Promise<void> {
  if (!force && inFlightPromise?.userId === userId) {
    return inFlightPromise.promise;
  }

  const cacheKey = cacheKeyFor(userId);
  if (!force) {
    const cached = readCache<PublicListingProjection[]>(cacheKey);
    if (cached) {
      setSnapshot({
        userId,
        items: cached,
        loading: false,
        loaded: true,
        error: null,
      });
      return;
    }
  }

  const isSameUser = snapshot.userId === userId;
  const keepVisibleWhileRefreshing = isSameUser && snapshot.loaded && snapshot.items.length > 0;

  setSnapshot({
    userId,
    items: isSameUser ? snapshot.items : [],
    loading: !keepVisibleWhileRefreshing,
    loaded: isSameUser ? snapshot.loaded : false,
    error: null,
  });

  const promise = (async () => {
    try {
      const items = await fetchWishlist(accessToken);
      if (snapshot.userId !== userId) return;
      writeCache(cacheKey, items);
      setSnapshot({
        userId,
        items,
        loading: false,
        loaded: true,
        error: null,
      });
    } catch (err) {
      if (snapshot.userId !== userId) return;
      setSnapshot({
        userId,
        items: snapshot.items,
        loading: false,
        loaded: true,
        error: getSafeErrorMessage(err, 'Unable to load saved stays.'),
      });
    } finally {
      if (inFlightPromise?.userId === userId) {
        inFlightPromise = null;
      }
    }
  })();

  inFlightPromise = { userId, promise };
  return promise;
}

function isFullProjection(
  listing: PublicListingProjection | { propertyId: string; name: string },
): listing is PublicListingProjection {
  return 'fromPricePesewas' in listing && 'town' in listing;
}

/**
 * Shared reactive wishlist state synced with `/api/v1/wishlists`.
 * Automatically loads for the signed-in user, resets on sign-out, and updates
 * all mounted stay cards, filters, and `/wishlists` immediately on toggle.
 */
export function useWishlist() {
  const { session } = useAuth();
  const { showToast } = useToast();
  const state = useSyncExternalStore(subscribe, getSnapshot, () => EMPTY_SNAPSHOT);

  const userId = session?.user.id ?? null;
  const accessToken = session?.access_token ?? null;

  useEffect(() => {
    if (!userId || !accessToken) {
      if (snapshot.userId !== null || snapshot.items.length > 0 || snapshot.loaded) {
        inFlightPromise = null;
        setSnapshot(EMPTY_SNAPSHOT);
      }
      return;
    }

    if (snapshot.userId !== userId || (!snapshot.loaded && !snapshot.loading)) {
      void loadWishlistForUser(userId, accessToken);
    }
  }, [accessToken, userId]);

  const savedIds = useMemo<Record<string, boolean>>(() => {
    const map: Record<string, boolean> = {};
    for (const item of state.items) {
      map[item.propertyId] = true;
    }
    return map;
  }, [state.items]);

  const refresh = useCallback(async () => {
    if (!userId || !accessToken) return;
    invalidateCache(cacheKeyFor(userId));
    await loadWishlistForUser(userId, accessToken, true);
  }, [accessToken, userId]);

  const toggleSaved = useCallback(
    async (
      listing: PublicListingProjection | { propertyId: string; name: string },
      e?: React.MouseEvent,
    ) => {
      if (e) {
        e.preventDefault();
        e.stopPropagation();
      }

      if (!userId || !accessToken) {
        openSignInPrompt();
        return;
      }

      const prevItems = snapshot.userId === userId ? snapshot.items : [];
      const wasSaved = prevItems.some((item) => item.propertyId === listing.propertyId);
      const nextSaved = !wasSaved;

      const nextItems = nextSaved
        ? isFullProjection(listing)
          ? [listing, ...prevItems.filter((item) => item.propertyId !== listing.propertyId)]
          : prevItems
        : prevItems.filter((item) => item.propertyId !== listing.propertyId);

      setSnapshot({
        userId,
        items: nextItems,
        loading: false,
        loaded: true,
        error: null,
      });
      writeCache(cacheKeyFor(userId), nextItems);

      try {
        if (nextSaved) {
          await addWishlistItem(accessToken, listing.propertyId);
          if (!isFullProjection(listing)) {
            await loadWishlistForUser(userId, accessToken, true);
          }
        } else {
          await removeWishlistItem(accessToken, listing.propertyId);
        }

        showToast({
          variant: 'info',
          title: nextSaved ? 'Saved to wishlists' : 'Removed from wishlists',
          message: listing.name,
        });
      } catch (err) {
        if (snapshot.userId === userId) {
          setSnapshot({
            userId,
            items: prevItems,
            loading: false,
            loaded: true,
            error: null,
          });
          writeCache(cacheKeyFor(userId), prevItems);
        }
        showToast({
          variant: 'error',
          title: nextSaved ? 'Could not save stay' : 'Could not remove stay',
          message: getSafeErrorMessage(err, 'Please check your connection and try again.'),
        });
      }
    },
    [accessToken, showToast, userId],
  );

  return {
    items: userId && state.userId === userId ? state.items : [],
    savedIds: userId && state.userId === userId ? savedIds : {},
    loading: Boolean(userId && (state.userId !== userId || state.loading)),
    error: userId && state.userId === userId ? state.error : null,
    toggleSaved,
    refresh,
  };
}
