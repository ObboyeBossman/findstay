import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BadgeCheck,
  Banknote,
  BedDouble,
  Bell,
  Building2,
  ChevronDown,
  Clock,
  Compass,
  Heart,
  HelpCircle,
  Home,
  LayoutDashboard,
  LayoutGrid,
  LogIn,
  LogOut,
  MapPin,
  MenuTwoLine,
  Search,
  Settings,
  ShieldCheck,
  Sliders,
  Sparkles,
  UserCircle,
  X,
  type LucideIcon,
} from './icons';
import {
  Link,
  useLocation,
  useNavigate,
  useSearchParams,
} from 'react-router-dom';
import { useAuth } from '../features/identity/AuthContext';
import { useBecomeHost } from '../features/identity/useBecomeHost';
import { scrollPageToTop } from '../lib/scroll';
import { fetchPublicProperties } from '../features/listing/api';
import {
  filterPublicListings,
  readSavedStayIds,
  SAVED_STAYS_EVENT,
  shortAccommodationTypeLabel,
} from '../features/listing/filters';
import { formatGhsPesewas } from '../features/listing/pricing';
import type { PublicListingProjection } from '../features/listing/types';
import { BrandMark } from './BrandMark';
import { useToast } from './ui';

interface MarketplaceNavbarProps {
  /** Render fixed at top of viewport (`true` on stacked `/` landing) instead of sticky in document flow. */
  fixed?: boolean;
  /** Hide above the viewport (e.g. while Panel 0 Hero is active on `/`). */
  hidden?: boolean;
  /** Visual surface matching the active section underneath (`warm` for mobile-UI section, `dark`, or `light`). */
  surface?: 'light' | 'dark' | 'warm';
}

const PROPERTY_CATEGORIES: ReadonlyArray<{
  key: string;
  label: string;
  hint: string;
  icon: LucideIcon;
  typeCode?: string;
  saved?: boolean;
}> = [
  { key: 'ALL', label: 'All Stays', hint: 'Explore every listing', icon: Compass, typeCode: 'ALL' },
  { key: 'ONE_BEDROOM_APARTMENT', label: 'Apartments', hint: 'Private 1-bed units', icon: Building2, typeCode: 'ONE_BEDROOM_APARTMENT' },
  { key: 'TWO_BEDROOM_APARTMENT', label: '2-Bedroom', hint: 'Spacious group stays', icon: BedDouble, typeCode: 'TWO_BEDROOM_APARTMENT' },
  { key: 'ENTIRE_HOUSE', label: 'Houses', hint: 'Full homes & villas', icon: Home, typeCode: 'ENTIRE_HOUSE' },
  { key: 'DOUBLE_ROOM', label: 'Hostels', hint: 'Shared campus rooms', icon: BedDouble, typeCode: 'DOUBLE_ROOM' },
  { key: 'STUDIO', label: 'Studios', hint: 'Compact city hubs', icon: Sparkles, typeCode: 'STUDIO' },
  { key: 'SUITE', label: 'Suites', hint: 'Executive retreats', icon: LayoutGrid, typeCode: 'SUITE' },
  { key: 'SAVED', label: 'Saved', hint: 'Your wishlist picks', icon: Heart, saved: true },
];

const POPULAR_CITIES: ReadonlyArray<{ name: string; subtitle: string }> = [
  { name: 'Accra', subtitle: 'Apartments & Suites' },
  { name: 'Takoradi', subtitle: 'Beachfront & Resorts' },
  { name: 'Kumasi', subtitle: 'Campus & Condos' },
  { name: 'Cape Coast', subtitle: 'Coastal & Heritage' },
  { name: 'Tema', subtitle: 'Harbour & Family Stays' },
  { name: 'Aburi', subtitle: 'Mountain Cabins' },
];

const BUDGET_PRESETS: ReadonlyArray<{ label: string; hint: string; maxPesewas: number | null }> = [
  { label: 'Any Price', hint: 'Show all nightly rates', maxPesewas: null },
  { label: 'Up to GH₵ 350', hint: 'Budget-friendly stays', maxPesewas: 35_000 },
  { label: 'Up to GH₵ 600', hint: 'Mid-range comfort', maxPesewas: 60_000 },
  { label: 'Up to GH₵ 1,000', hint: 'Premium & executive', maxPesewas: 100_000 },
];

const RECENT_SEARCHES_KEY = 'findstay_recent_searches';
const DEFAULT_RECENT_SEARCHES = [
  'Anaji Boutique',
  'Oceanfront Takoradi',
  'Chapel Hill',
  'Airport Ridge Villa',
  'Cantonments Accra',
  'Student hostel Kumasi',
] as const;

function readRecentSearches(): string[] {
  if (typeof window === 'undefined') return [...DEFAULT_RECENT_SEARCHES];
  try {
    const raw = window.localStorage.getItem(RECENT_SEARCHES_KEY);
    if (!raw) return [...DEFAULT_RECENT_SEARCHES];
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed.filter((v): v is string => typeof v === 'string' && v.trim().length > 0).slice(0, 6);
    }
  } catch {
    // Ignore storage errors
  }
  return [...DEFAULT_RECENT_SEARCHES];
}

function recordRecentSearch(term: string): string[] {
  const clean = term.trim();
  const current = readRecentSearches();
  if (!clean) return current;
  const next = [clean, ...current.filter((item) => item.toLowerCase() !== clean.toLowerCase())].slice(0, 6);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
  }
  return next;
}

type TopbarCategoryItem =
  | { id: string; label: string; kind: 'all' | 'wishlists' }
  | { id: string; label: string; kind: 'type'; typeCode: string }
  | { id: string; label: string; kind: 'city'; city: string }
  | { id: string; label: string; kind: 'mock' };

const TOPBAR_CATEGORIES: readonly TopbarCategoryItem[] = [
  { id: 'all', label: 'All stays', kind: 'all' },
  { id: 'apartments', label: 'Apartments', kind: 'type', typeCode: 'APARTMENT' },
  { id: 'suites', label: 'Executive suites', kind: 'type', typeCode: 'SUITE' },
  { id: 'guesthouses', label: 'Guest houses', kind: 'type', typeCode: 'GUESTHOUSE' },
  { id: 'hostels', label: 'Student hostels', kind: 'type', typeCode: 'HOSTEL' },
  { id: 'houses', label: 'Houses & villas', kind: 'type', typeCode: 'HOUSE' },
  { id: 'beachfront', label: 'Beachfront', kind: 'mock' },
  { id: 'short-lets', label: 'Short lets', kind: 'mock' },
  { id: 'family-stays', label: 'Family homes', kind: 'mock' },
  { id: 'takoradi', label: 'Takoradi', kind: 'city', city: 'Takoradi' },
  { id: 'accra', label: 'Accra', kind: 'city', city: 'Accra' },
  { id: 'saved', label: 'Saved stays', kind: 'wishlists' },
];

/**
 * FindStay Marketplace Topbar:
 * - Left: FindStay BrandMark
 * - Center: Stretched Search bar opening dedicated Search popover
 * - Trailing Right: Categories dropdown + standalone Filter button (plus mobile-only menu trigger)
 */
export const MarketplaceNavbar: React.FC<MarketplaceNavbarProps> = ({
  fixed = false,
  hidden = false,
  surface = 'light',
}) => {
  const {
    session,
    canAccessOwnerPortal,
    canAccessAdminPortal,
    hasPermission,
    signOut,
  } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();

  const [activePopover, setActivePopover] = useState<'none' | 'search' | 'filter' | 'categories'>(
    'none',
  );
  const [selectedMockCategory, setSelectedMockCategory] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const { becomingHost, startHosting } = useBecomeHost();
  const [whereInput, setWhereInput] = useState(() => searchParams.get('q') ?? '');
  const [recentSearches, setRecentSearches] = useState<string[]>(() => readRecentSearches());
  const [publicListings, setPublicListings] = useState<PublicListingProjection[]>([]);
  const [listingsLoading, setListingsLoading] = useState(false);
  const [savedIds, setSavedIds] = useState<Record<string, boolean>>(() => readSavedStayIds());

  const headerRef = useRef<HTMLElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const fetchStartedRef = useRef(false);

  const isDark = surface === 'dark';
  const isWarm = surface === 'warm';
  const isSearchOpen = activePopover === 'search';
  const isFilterOpen = activePopover === 'filter';
  const isCategoriesOpen = activePopover === 'categories';
  const isAnyPopoverOpen = activePopover !== 'none';

  useEffect(() => {
    setWhereInput(searchParams.get('q') ?? '');
  }, [searchParams]);

  useEffect(() => {
    const syncSaved = () => setSavedIds(readSavedStayIds());
    window.addEventListener(SAVED_STAYS_EVENT, syncSaved);
    return () => window.removeEventListener(SAVED_STAYS_EVENT, syncSaved);
  }, []);

  useEffect(() => {
    if (!isAnyPopoverOpen || fetchStartedRef.current) return;
    fetchStartedRef.current = true;
    setListingsLoading(true);
    fetchPublicProperties()
      .then((items) => {
        setPublicListings(items);
      })
      .catch(() => {
        fetchStartedRef.current = false;
      })
      .finally(() => {
        setListingsLoading(false);
      });
  }, [isAnyPopoverOpen]);

  const closeAllOverlays = () => {
    setActivePopover('none');
    setMenuOpen(false);
  };

  useEffect(() => {
    closeAllOverlays();
  }, [pathname]);

  useEffect(() => {
    if (hidden) {
      closeAllOverlays();
    }
    headerRef.current?.toggleAttribute('inert', hidden);
  }, [hidden]);

  useEffect(() => {
    if (!isAnyPopoverOpen && !menuOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (headerRef.current && !headerRef.current.contains(target)) {
        setActivePopover('none');
      }
      if (menuRef.current && !menuRef.current.contains(target)) {
        setMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeAllOverlays();
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isAnyPopoverOpen, menuOpen]);

  const isExploreView = pathname === '/';
  const activeType = searchParams.get('type') ?? 'ALL';
  const activeCity = (searchParams.get('city') ?? '').trim();
  const activeMaxRaw = searchParams.get('max');
  const activeMax = activeMaxRaw ? Number(activeMaxRaw) : null;
  const savedOnly = searchParams.get('saved') === '1';

  const activeFilterCount =
    (activeType !== 'ALL' ? 1 : 0) +
    (activeCity ? 1 : 0) +
    (activeMax !== null ? 1 : 0) +
    (savedOnly ? 1 : 0);
  const hasAnyFilter = activeFilterCount > 0;

  // Entities matching the active filter criteria (shared by Filter preview & Search popover scope)
  const filterScopedListings = useMemo(
    () =>
      filterPublicListings(publicListings, {
        type: activeType,
        city: activeCity,
        maxPesewas: activeMax,
        savedOnly,
        savedIds,
      }),
    [publicListings, activeType, activeCity, activeMax, savedOnly, savedIds],
  );

  // Live results matching BOTH active filter criteria AND typed search query inside Search popover
  const searchPopoverResults = useMemo(
    () =>
      filterPublicListings(filterScopedListings, {
        query: whereInput,
      }),
    [filterScopedListings, whereInput],
  );

  const updateFilterCriteria = (updates: {
    type?: string | null;
    city?: string | null;
    max?: number | null;
    saved?: boolean | null;
  }) => {
    const next = new URLSearchParams(searchParams);
    if (updates.type !== undefined) {
      next.delete('saved');
      if (!updates.type || updates.type === 'ALL') {
        next.delete('type');
      } else {
        next.set('type', updates.type);
      }
    }
    if (updates.saved !== undefined) {
      if (updates.saved) {
        next.delete('type');
        next.set('saved', '1');
      } else {
        next.delete('saved');
      }
    }
    if (updates.city !== undefined) {
      if (!updates.city) {
        next.delete('city');
      } else {
        next.set('city', updates.city);
      }
    }
    if (updates.max !== undefined) {
      if (!updates.max) {
        next.delete('max');
      } else {
        next.set('max', String(updates.max));
      }
    }
    setSearchParams(next, { replace: true });
  };

  const applyFilterCriteriaAndClose = () => {
    const qs = searchParams.toString();
    closeAllOverlays();
    if (!isExploreView) {
      navigate(qs ? `/?${qs}` : '/');
    }
  };

  const resetAllFilters = () => {
    setSearchParams(new URLSearchParams(), { replace: true });
  };

  // Typing ONLY updates live results inside the Search popover — never alters page below
  const handleTopSearchChange = (value: string) => {
    setWhereInput(value);
    if (activePopover !== 'search') {
      setActivePopover('search');
    }
  };

  const handleTopSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (whereInput.trim()) {
      setRecentSearches(recordRecentSearch(whereInput));
    }
    setActivePopover('search');
  };

  const handleSelectStayFromSearch = (propertyId: string) => {
    if (whereInput.trim()) {
      setRecentSearches(recordRecentSearch(whereInput));
    }
    closeAllOverlays();
    navigate(`/properties/${propertyId}`);
  };

  const applySearchQueryToPage = () => {
    const clean = whereInput.trim();
    if (clean) {
      setRecentSearches(recordRecentSearch(clean));
    }
    const next = new URLSearchParams(isExploreView ? searchParams : undefined);
    if (clean) {
      next.set('q', clean);
    } else {
      next.delete('q');
    }
    const qs = next.toString();
    closeAllOverlays();
    navigate(qs ? `/?${qs}` : '/');
  };

  const canViewNotifications = hasPermission('notification.read');

  const activeCategoryLabel = (() => {
    if (selectedMockCategory) {
      return TOPBAR_CATEGORIES.find((c) => c.id === selectedMockCategory)?.label ?? null;
    }
    if (activeType !== 'ALL') {
      return shortAccommodationTypeLabel(activeType);
    }
    if (activeCity) {
      return activeCity;
    }
    if (pathname === '/wishlists') {
      return 'Saved stays';
    }
    return null;
  })();

  const handleSelectTopbarCategory = (item: TopbarCategoryItem) => {
    setActivePopover('none');
    if (item.kind === 'mock') {
      setSelectedMockCategory(item.id);
      showToast({
        variant: 'info',
        title: item.label,
        message: 'Curated collection placeholder — custom stays filter coming next.',
      });
      return;
    }

    setSelectedMockCategory(null);
    if (item.kind === 'wishlists') {
      navigate('/wishlists');
      return;
    }
    if (item.kind === 'all') {
      navigate('/');
      scrollPageToTop();
      return;
    }

    const next = new URLSearchParams();
    if (item.kind === 'type') {
      next.set('type', item.typeCode);
    } else if (item.kind === 'city') {
      next.set('city', item.city);
    }
    navigate(`/?${next.toString()}`);
    scrollPageToTop();
  };

  const portalSwitch = canAccessOwnerPortal
    ? { to: '/owner', label: 'Switch to owner' }
    : canAccessAdminPortal
      ? { to: '/admin', label: 'Admin Portal' }
      : null;

  const handleSignOut = async () => {
    setMenuOpen(false);
    await signOut();
    showToast({ variant: 'info', title: 'Signed out' });
    navigate('/auth/sign-in');
  };

  const handleBecomeHost = () =>
    startHosting(() => {
      setActivePopover('none');
      setMenuOpen(false);
    });

  const headerNode = (
    <header
      ref={headerRef}
      aria-hidden={hidden}
      className={`fs-navbar-sheet w-full overflow-visible ${
        fixed ? 'fixed inset-x-0 top-0 z-overlay' : 'relative'
      } ${
        isDark ? 'is-dark' : isWarm ? 'is-warm' : ''
      } ${isAnyPopoverOpen ? 'shadow-sheet' : ''} ${hidden ? 'is-hidden-on-hero' : ''}`}
    >
      {/* Row 1: Brand Left + Centered Compact Search Bar + Trailing Controls */}
      <div className="fs-navbar-row relative mx-auto w-full max-w-8xl items-center gap-2 px-3 sm:gap-5 sm:px-6 lg:px-8">
        {/* Left: Fries Menu Button (opens left-aligned menu popup) + BrandMark */}
        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          <div ref={menuRef} className="relative">
            <button
              type="button"
              onClick={() => {
                setActivePopover('none');
                setMenuOpen((prev) => !prev);
              }}
              aria-label="Main menu"
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              title="Menu"
              className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-all active:scale-95 sm:h-10 sm:w-10 ${
                menuOpen
                  ? isDark
                    ? 'bg-on-brand/20 text-on-brand hover:bg-on-brand/25'
                    : 'bg-surface-hover text-earth'
                  : isDark
                    ? 'bg-on-brand/10 text-on-brand hover:bg-on-brand/20'
                    : 'bg-surface-card text-earth shadow-sm hover:bg-surface-hover'
              }`}
            >
              {/* Fries menu icon: 3 horizontal bars with right-aligned shorter middle bar */}
              <svg
                viewBox="0 0 24 24"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                className="h-5 w-5 shrink-0"
                aria-hidden="true"
              >
                <path
                  d="M4 7H20M10 12H20M4 17H20"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
              </svg>
            </button>

            {menuOpen ? (
              <div
                role="menu"
                aria-label="FindStay menu"
                className="absolute left-0 top-full z-top mt-2.5 w-60 overflow-hidden rounded-2xl border border-border-subtle bg-surface-card py-2 text-earth shadow-xl sm:w-64"
              >
                <div className="space-y-0.5 px-1.5">
                  <Link
                    to="/"
                    role="menuitem"
                    onClick={() => setMenuOpen(false)}
                    className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-caption font-semibold text-earth transition-colors hover:bg-surface-hover"
                  >
                    <span>Home</span>
                  </Link>
                  <Link
                    to="/wishlists"
                    role="menuitem"
                    onClick={() => setMenuOpen(false)}
                    className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-caption font-semibold text-earth transition-colors hover:bg-surface-hover"
                  >
                    <Heart className="h-4 w-4 shrink-0 text-earth/75" aria-hidden="true" />
                    <span>Wishlists</span>
                  </Link>
                  {session ? (
                    <>
                      <Link
                        to="/profile"
                        role="menuitem"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-caption font-semibold text-earth transition-colors hover:bg-surface-hover"
                      >
                        <span>Settings</span>
                      </Link>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setMenuOpen(false);
                          signOut();
                        }}
                        className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-caption font-semibold text-earth transition-colors hover:bg-surface-hover"
                      >
                        <span>Log out</span>
                      </button>
                    </>
                  ) : (
                    <Link
                      to="/auth/sign-in"
                      role="menuitem"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-caption font-semibold text-earth transition-colors hover:bg-surface-hover"
                    >
                      <span>Log in or sign up</span>
                    </Link>
                  )}
                </div>
              </div>
            ) : null}
          </div>

          <div
            onClick={() => {
              if (isExploreView) {
                scrollPageToTop();
              }
            }}
          >
            <BrandMark tone={isDark ? 'dark' : 'light'} />
          </div>
        </div>

        {/* Center: Stretched Search Bar (dedicated Search popover; filter button moved outside) */}
        <div className="mx-auto w-full min-w-0 max-w-2xl">
          <form
            onSubmit={handleTopSearchSubmit}
            role="search"
            aria-label="Search stays across Ghana"
            className={`flex h-9 w-full items-center gap-1.5 rounded-full border pl-3 pr-2 transition-all sm:h-11 sm:gap-2.5 sm:pl-4 sm:pr-3 ${
              isSearchOpen
                ? 'border-earth bg-surface-card text-earth shadow-md'
                : isDark
                  ? 'border-on-brand/25 bg-olive text-on-brand hover:border-on-brand/45'
                  : isWarm
                    ? 'border-earth/30 bg-surface-card text-earth shadow-sm hover:border-earth/55'
                    : 'border-border-subtle bg-surface-muted/75 text-earth hover:border-earth/40 hover:bg-surface-card'
            }`}
          >
            <Search
              className={`h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4 ${
                isSearchOpen || !isDark ? 'text-earth/75' : 'text-on-brand/85'
              }`}
              aria-hidden="true"
            />
            <input
              ref={searchInputRef}
              type="text"
              inputMode="search"
              value={whereInput}
              onFocus={() => {
                setMenuOpen(false);
                setActivePopover('search');
              }}
              onClick={() => {
                setMenuOpen(false);
                setActivePopover('search');
              }}
              onChange={(e) => handleTopSearchChange(e.target.value)}
              placeholder={
                hasAnyFilter
                  ? 'Search filters...'
                  : 'Search stays...'
              }
              aria-label="Search city or stay"
              aria-expanded={isSearchOpen}
              className={`w-full min-w-0 bg-transparent text-caption font-medium focus:outline-none sm:text-body-2 ${
                isSearchOpen || !isDark
                  ? 'text-earth placeholder:text-earth/75'
                  : 'text-on-brand placeholder:text-on-brand/75'
              }`}
            />
            {whereInput ? (
              <button
                type="button"
                onClick={() => {
                  setWhereInput('');
                  searchInputRef.current?.focus();
                }}
                aria-label="Clear search text"
                className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-earth/60 hover:bg-surface-hover hover:text-earth"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : null}
          </form>

          {/* 1) DEDICATED SEARCH POPOVER (only when Search bar is clicked / typing) */}
          {isSearchOpen ? (
            <div
              role="region"
              aria-label="Search results and recent searches"
              className="fs-search-popover absolute inset-x-3 top-full z-top mt-2 flex flex-col justify-between overflow-y-auto rounded-2xl border border-border-subtle bg-surface-card p-4 text-earth shadow-2xl sm:inset-x-8 sm:mt-2.5 sm:rounded-3xl sm:p-8 lg:inset-x-10"
            >
              <div className="space-y-6">
                {/* Active Filter Scope Banner when filters from Filter popup are applied */}
                {hasAnyFilter ? (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border-subtle bg-surface-muted/70 px-4 py-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-micro font-bold uppercase tracking-wider text-earth/60">
                        Searching within:
                      </span>
                      {activeType !== 'ALL' ? (
                        <button
                          type="button"
                          onClick={() => updateFilterCriteria({ type: 'ALL' })}
                          className="inline-flex items-center gap-1.5 rounded-full bg-olive px-3 py-1 text-micro font-semibold text-on-brand transition-colors hover:bg-olive-hover"
                        >
                          <span>{shortAccommodationTypeLabel(activeType)}</span>
                          <X className="h-3 w-3" aria-hidden="true" />
                        </button>
                      ) : null}
                      {savedOnly ? (
                        <button
                          type="button"
                          onClick={() => updateFilterCriteria({ saved: false })}
                          className="inline-flex items-center gap-1.5 rounded-full bg-olive px-3 py-1 text-micro font-semibold text-on-brand transition-colors hover:bg-olive-hover"
                        >
                          <span>Saved</span>
                          <X className="h-3 w-3" aria-hidden="true" />
                        </button>
                      ) : null}
                      {activeCity ? (
                        <button
                          type="button"
                          onClick={() => updateFilterCriteria({ city: null })}
                          className="inline-flex items-center gap-1.5 rounded-full bg-olive px-3 py-1 text-micro font-semibold text-on-brand transition-colors hover:bg-olive-hover"
                        >
                          <span>{activeCity}</span>
                          <X className="h-3 w-3" aria-hidden="true" />
                        </button>
                      ) : null}
                      {activeMax !== null ? (
                        <button
                          type="button"
                          onClick={() => updateFilterCriteria({ max: null })}
                          className="inline-flex items-center gap-1.5 rounded-full bg-olive px-3 py-1 text-micro font-semibold text-on-brand transition-colors hover:bg-olive-hover"
                        >
                          <span>Up to {formatGhsPesewas(activeMax)}</span>
                          <X className="h-3 w-3" aria-hidden="true" />
                        </button>
                      ) : null}
                    </div>
                    <button
                      type="button"
                      onClick={() => setActivePopover('filter')}
                      className="inline-flex items-center gap-1.5 rounded-full border border-border-subtle bg-surface-card px-3 py-1 text-micro font-semibold text-earth transition-colors hover:border-earth"
                    >
                      <Sliders className="h-3 w-3" aria-hidden="true" />
                      <span>Edit filters</span>
                    </button>
                  </div>
                ) : null}

                {whereInput.trim() ? (
                  /* Live Search Results strictly scoped within active filters */
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h3 className="font-display text-subtitle font-semibold text-earth">
                          Results for &ldquo;{whereInput.trim()}&rdquo;
                        </h3>
                        <p className="text-caption text-earth/60">
                          {listingsLoading
                            ? 'Searching verified stays...'
                            : `${searchPopoverResults.length} stay${searchPopoverResults.length === 1 ? '' : 's'} found${
                                hasAnyFilter ? ' within active filters' : ''
                              }`}
                        </p>
                      </div>
                      {searchPopoverResults.length > 0 ? (
                        <button
                          type="button"
                          onClick={applySearchQueryToPage}
                          className="rounded-full border border-border-subtle bg-surface-muted px-4 py-1.5 text-caption font-semibold text-earth transition-colors hover:border-earth hover:bg-surface-hover"
                        >
                          Show all in grid
                        </button>
                      ) : null}
                    </div>

                    {listingsLoading ? (
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        {Array.from({ length: 4 }, (_, idx) => (
                          <div
                            key={idx}
                            className="h-20 animate-pulse rounded-2xl bg-surface-muted"
                          />
                        ))}
                      </div>
                    ) : searchPopoverResults.length === 0 ? (
                      <div className="rounded-2xl border border-dashed border-border-subtle bg-surface-muted/40 px-6 py-10 text-center">
                        <p className="font-display text-body-1 font-semibold text-earth">
                          No stays match &ldquo;{whereInput.trim()}&rdquo;
                        </p>
                        <p className="mt-1 text-caption text-earth/65">
                          {hasAnyFilter
                            ? 'Try another stay name or broaden your active filters.'
                            : 'Try searching by city (Accra, Takoradi, Kumasi), neighbourhood, or stay name.'}
                        </p>
                        <div className="mt-4 flex flex-wrap justify-center gap-2.5">
                          <button
                            type="button"
                            onClick={() => {
                              setWhereInput('');
                              searchInputRef.current?.focus();
                            }}
                            className="rounded-full bg-olive px-4 py-2 text-caption font-semibold text-on-brand hover:bg-olive-hover"
                          >
                            Clear search
                          </button>
                          {hasAnyFilter ? (
                            <button
                              type="button"
                              onClick={() => setActivePopover('filter')}
                              className="rounded-full border border-border-subtle bg-surface-card px-4 py-2 text-caption font-semibold text-earth hover:border-earth"
                            >
                              Adjust filters
                            </button>
                          ) : null}
                        </div>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        {searchPopoverResults.map((stay) => (
                          <button
                            key={stay.propertyId}
                            type="button"
                            onClick={() => handleSelectStayFromSearch(stay.propertyId)}
                            className="group flex items-center gap-4 rounded-2xl bg-surface-muted/75 p-3 text-left transition-colors hover:bg-surface-hover"
                          >
                            <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-surface-card shadow-sm">
                              {stay.coverPhotoUrl ? (
                                <img
                                  src={stay.coverPhotoUrl}
                                  alt={stay.name}
                                  referrerPolicy="no-referrer"
                                  className="h-full w-full object-cover transition-transform duration-base group-hover:scale-105"
                                />
                              ) : (
                                <div className="flex h-full w-full items-center justify-center text-earth/45">
                                  <Building2 className="h-6 w-6" aria-hidden="true" />
                                </div>
                              )}
                            </div>
                            <div className="min-w-0 flex-1 space-y-0.5">
                              <div className="flex items-center gap-1.5">
                                <span className="truncate text-body-2 font-semibold text-earth group-hover:underline">
                                  {stay.name}
                                </span>
                                {stay.ownerVerified ? (
                                  <BadgeCheck
                                    className="h-4 w-4 shrink-0 text-earth"
                                    aria-label="Verified stay"
                                  />
                                ) : null}
                              </div>
                              <p className="truncate text-caption text-earth/65">
                                {[stay.areaName, stay.town].filter(Boolean).join(', ')}
                                {' · '}
                                {shortAccommodationTypeLabel(stay.accommodationTypeCode)}
                              </p>
                            </div>
                            <div className="shrink-0 text-right">
                              <span className="block font-display text-caption font-bold text-earth">
                                {formatGhsPesewas(stay.fromPricePesewas)}
                              </span>
                              <span className="block text-micro text-earth/55">per night</span>
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  /* Default Search Popover view (Pinterest-style Recent Searches + Scoped Stay Picks) */
                  <>
                    <div className="space-y-3.5">
                      <h3 className="font-display text-subtitle font-semibold text-earth">
                        Recent searches
                      </h3>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        {recentSearches.map((term) => (
                          <button
                            key={term}
                            type="button"
                            onClick={() => {
                              setWhereInput(term);
                              searchInputRef.current?.focus();
                            }}
                            className="flex items-center gap-4 rounded-2xl bg-surface-muted/75 p-2.5 text-left transition-colors hover:bg-surface-hover"
                          >
                            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-surface-hover text-earth">
                              <Clock className="h-5 w-5" aria-hidden="true" />
                            </span>
                            <span className="min-w-0 flex-1 truncate text-body-2 font-medium text-earth">
                              {term}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-3.5 border-t border-border-subtle pt-5">
                      <div className="flex items-center justify-between gap-3">
                        <h3 className="font-display text-subtitle font-semibold text-earth">
                          {hasAnyFilter ? 'Stays matching your filters' : 'Suggested stays'}
                        </h3>
                        <span className="text-caption text-earth/60">
                          {listingsLoading
                            ? 'Loading...'
                            : `${filterScopedListings.length} available`}
                        </span>
                      </div>

                      {listingsLoading ? (
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          {Array.from({ length: 4 }, (_, idx) => (
                            <div
                              key={idx}
                              className="h-20 animate-pulse rounded-2xl bg-surface-muted"
                            />
                          ))}
                        </div>
                      ) : filterScopedListings.length === 0 ? (
                        <p className="rounded-2xl bg-surface-muted/60 px-4 py-6 text-center text-caption text-earth/65">
                          No stays match your active filters yet. Try adjusting or clearing filters.
                        </p>
                      ) : (
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          {filterScopedListings.slice(0, 4).map((stay) => (
                            <button
                              key={stay.propertyId}
                              type="button"
                              onClick={() => handleSelectStayFromSearch(stay.propertyId)}
                              className="group flex items-center gap-4 rounded-2xl bg-surface-muted/75 p-2.5 text-left transition-colors hover:bg-surface-hover"
                            >
                              <div className="h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-surface-card shadow-sm">
                                {stay.coverPhotoUrl ? (
                                  <img
                                    src={stay.coverPhotoUrl}
                                    alt={stay.name}
                                    referrerPolicy="no-referrer"
                                    className="h-full w-full object-cover transition-transform duration-base group-hover:scale-105"
                                  />
                                ) : (
                                  <div className="flex h-full w-full items-center justify-center text-earth/45">
                                    <Building2 className="h-5 w-5" aria-hidden="true" />
                                  </div>
                                )}
                              </div>
                              <div className="min-w-0 flex-1">
                                <span className="block truncate text-body-2 font-semibold text-earth group-hover:underline">
                                  {stay.name}
                                </span>
                                <span className="block truncate text-caption text-earth/60">
                                  {[stay.areaName, stay.town].filter(Boolean).join(', ')}
                                  {' · '}
                                  {formatGhsPesewas(stay.fromPricePesewas)}
                                </span>
                              </div>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>
            </div>
          ) : null}

          {/* 2) DEDICATED FILTER POPOVER (only when trailing circular Filter button is clicked) */}
          {isFilterOpen ? (
            <div
              role="region"
              aria-label="Filter stays by destination, property type, and budget"
              className="fs-search-popover absolute inset-x-3 top-full z-top mt-2 flex flex-col justify-between overflow-y-auto rounded-2xl border border-border-subtle bg-surface-card p-4 text-earth shadow-2xl sm:inset-x-8 sm:mt-2.5 sm:rounded-3xl sm:p-8 lg:inset-x-10"
            >
              <div className="space-y-7">
                {/* Popular Cities */}
                <div className="space-y-3.5">
                  <div className="flex items-center justify-between gap-4">
                    <h3 className="font-display text-subtitle font-semibold text-earth">
                      Popular destinations
                    </h3>
                    {activeCity ? (
                      <button
                        type="button"
                        onClick={() => updateFilterCriteria({ city: null })}
                        className="text-caption font-semibold text-earth/70 hover:text-earth hover:underline"
                      >
                        All cities
                      </button>
                    ) : null}
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {POPULAR_CITIES.map((city) => {
                      const isCityActive = activeCity.toLowerCase() === city.name.toLowerCase();
                      return (
                        <button
                          key={city.name}
                          type="button"
                          onClick={() =>
                            updateFilterCriteria({ city: isCityActive ? null : city.name })
                          }
                          className={`group flex items-center gap-4 rounded-2xl p-3 text-left transition-colors ${
                            isCityActive
                              ? 'bg-olive text-on-brand'
                              : 'bg-surface-muted/80 text-earth hover:bg-surface-hover'
                          }`}
                        >
                          <span
                            className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl transition-colors ${
                              isCityActive
                                ? 'bg-on-brand/15 text-on-brand'
                                : 'bg-surface-card text-earth shadow-sm'
                            }`}
                          >
                            <MapPin className="h-5 w-5" aria-hidden="true" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-body-2 font-semibold">
                              {city.name}
                            </span>
                            <span
                              className={`block truncate text-caption ${
                                isCityActive ? 'text-on-brand/75' : 'text-earth/60'
                              }`}
                            >
                              {city.subtitle}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Stay Categories */}
                <div className="space-y-3.5 border-t border-border-subtle pt-6">
                  <h3 className="font-display text-subtitle font-semibold text-earth">
                    Property types
                  </h3>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    {PROPERTY_CATEGORIES.map((cat) => {
                      const Icon = cat.icon;
                      const isCatActive = cat.saved
                        ? savedOnly
                        : !savedOnly && activeType === cat.typeCode;
                      return (
                        <button
                          key={cat.key}
                          type="button"
                          onClick={() => {
                            if (cat.saved) {
                              updateFilterCriteria({ saved: !savedOnly });
                            } else {
                              updateFilterCriteria({ type: cat.typeCode ?? 'ALL' });
                            }
                          }}
                          className={`group flex items-center gap-3.5 rounded-2xl p-3 text-left transition-colors ${
                            isCatActive
                              ? 'bg-olive text-on-brand'
                              : 'bg-surface-muted/80 text-earth hover:bg-surface-hover'
                          }`}
                        >
                          <span
                            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-colors ${
                              isCatActive
                                ? 'bg-on-brand/15 text-on-brand'
                                : 'bg-surface-card text-earth shadow-sm'
                            }`}
                          >
                            <Icon className="h-5 w-5" aria-hidden="true" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-body-2 font-semibold">
                              {cat.label}
                            </span>
                            <span
                              className={`block truncate text-micro ${
                                isCatActive ? 'text-on-brand/75' : 'text-earth/60'
                              }`}
                            >
                              {cat.hint}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Nightly Budget Presets */}
                <div className="space-y-3.5 border-t border-border-subtle pt-6">
                  <div className="flex items-center justify-between gap-4">
                    <h3 className="font-display text-subtitle font-semibold text-earth">
                      Nightly budget
                    </h3>
                    {hasAnyFilter ? (
                      <button
                        type="button"
                        onClick={resetAllFilters}
                        className="text-caption font-semibold text-earth/70 hover:text-earth hover:underline"
                      >
                        Reset all
                      </button>
                    ) : null}
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    {BUDGET_PRESETS.map((preset) => {
                      const isBudgetActive = activeMax === preset.maxPesewas;
                      return (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => updateFilterCriteria({ max: preset.maxPesewas })}
                          className={`flex items-center gap-3.5 rounded-2xl p-3 text-left transition-colors ${
                            isBudgetActive
                              ? 'bg-olive text-on-brand'
                              : 'bg-surface-muted/80 text-earth hover:bg-surface-hover'
                          }`}
                        >
                          <span
                            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors ${
                              isBudgetActive
                                ? 'bg-on-brand/15 text-on-brand'
                                : 'bg-surface-card text-earth shadow-sm'
                            }`}
                          >
                            <Banknote className="h-4 w-4" aria-hidden="true" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-caption font-semibold">
                              {preset.label}
                            </span>
                            <span
                              className={`block truncate text-micro ${
                                isBudgetActive ? 'text-on-brand/75' : 'text-earth/60'
                              }`}
                            >
                              {preset.hint}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Filter Footer Actions */}
              <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle pt-5">
                <p className="text-caption text-earth/65">
                  {listingsLoading
                    ? 'Updating matching count...'
                    : `${filterScopedListings.length} stay${
                        filterScopedListings.length === 1 ? '' : 's'
                      } match current criteria`}
                </p>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setActivePopover('search');
                      window.setTimeout(() => searchInputRef.current?.focus(), 20);
                    }}
                    className="inline-flex items-center gap-2 rounded-full border border-border-subtle bg-surface-card px-4 py-2 text-caption font-semibold text-earth transition-colors hover:border-earth hover:bg-surface-hover"
                  >
                    <Search className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Search within filters</span>
                  </button>
                  <button
                    type="button"
                    onClick={applyFilterCriteriaAndClose}
                    className="inline-flex items-center gap-2 rounded-full bg-olive px-5 py-2 text-caption font-semibold text-on-brand transition-colors hover:bg-olive-hover"
                  >
                    <span>Show stays</span>
                  </button>
                </div>
              </div>
            </div>
          ) : null}
        </div>

        {/* Right: Categories Dropdown (sm+) + Standalone Filter Button + Mobile Hamburger */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
          {/* Categories Dropdown Button (shown on sm+; mobile accesses categories via Filters) */}
          <div className="relative hidden sm:block">
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                setActivePopover((prev) => (prev === 'categories' ? 'none' : 'categories'));
              }}
              aria-label="Browse stay categories"
              aria-expanded={isCategoriesOpen}
              aria-haspopup="menu"
              className={`inline-flex h-10 items-center gap-2 rounded-full border px-3.5 text-body-2 font-semibold transition-all ${
                isCategoriesOpen || activeCategoryLabel
                  ? 'border-olive bg-olive text-on-brand shadow-sm'
                  : isDark
                    ? 'border-on-brand/25 bg-olive text-on-brand hover:border-on-brand/45'
                    : 'border-earth/25 bg-surface-card text-earth shadow-sm hover:border-earth/50 hover:bg-surface-hover'
              }`}
            >
              <LayoutGrid className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="hidden max-w-28 truncate sm:inline">
                {activeCategoryLabel || 'Categories'}
              </span>
              <ChevronDown
                className={`h-3.5 w-3.5 shrink-0 transition-transform duration-base ${
                  isCategoriesOpen ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </button>

            {isCategoriesOpen ? (
              <div
                role="menu"
                aria-label="Stay categories"
                className="absolute right-0 top-full z-top mt-2.5 w-64 overflow-hidden rounded-3xl border border-border-subtle bg-surface-card p-2 text-earth shadow-2xl"
              >
                <div className="mb-1 flex items-center justify-between px-3 py-1.5">
                  <span className="font-display text-caption font-bold text-earth">
                    Categories
                  </span>
                  {activeCategoryLabel ? (
                    <button
                      type="button"
                      onClick={() =>
                        handleSelectTopbarCategory({
                          id: 'all',
                          label: 'All stays',
                          kind: 'all',
                        })
                      }
                      className="text-micro font-semibold text-status-info-fg hover:underline"
                    >
                      Reset
                    </button>
                  ) : null}
                </div>
                <div className="space-y-0.5">
                  {TOPBAR_CATEGORIES.map((item) => {
                    const isSelected =
                      (item.kind === 'mock' && selectedMockCategory === item.id) ||
                      (item.kind === 'type' &&
                        !selectedMockCategory &&
                        activeType === item.typeCode) ||
                      (item.kind === 'city' &&
                        !selectedMockCategory &&
                        activeCity.toLowerCase() === item.city.toLowerCase()) ||
                      (item.kind === 'wishlists' && pathname === '/wishlists') ||
                      (item.kind === 'all' &&
                        !selectedMockCategory &&
                        pathname === '/' &&
                        activeType === 'ALL' &&
                        !activeCity);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="menuitem"
                        onClick={() => handleSelectTopbarCategory(item)}
                        className={`flex w-full items-center justify-between rounded-full px-3.5 py-2 text-left text-caption transition-colors ${
                          isSelected
                            ? 'bg-olive font-semibold text-on-brand'
                            : 'font-medium text-earth/90 hover:bg-surface-hover hover:text-earth'
                        }`}
                      >
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}
          </div>

          {/* Standalone Filter Button (moved outside search bar) */}
          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              setActivePopover((prev) => (prev === 'filter' ? 'none' : 'filter'));
            }}
            aria-label="Toggle search filters"
            aria-expanded={isFilterOpen}
            className={`relative inline-flex h-9 w-9 items-center justify-center gap-2 rounded-full border text-body-2 font-semibold transition-all sm:h-10 sm:w-auto sm:px-3.5 ${
              isFilterOpen || hasAnyFilter
                ? 'border-olive bg-olive text-on-brand shadow-sm'
                : isDark
                  ? 'border-on-brand/25 bg-olive text-on-brand hover:border-on-brand/45'
                  : 'border-earth/25 bg-surface-card text-earth shadow-sm hover:border-earth/50 hover:bg-surface-hover'
            }`}
          >
            <Sliders className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="hidden md:inline">Filters</span>
            {hasAnyFilter ? (
              <span className="absolute -right-1 -top-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-terracotta-dark px-1 text-nano font-bold text-on-brand sm:static sm:h-5 sm:min-w-5 sm:bg-surface-card sm:px-1.5 sm:text-earth">
                {activeFilterCount}
              </span>
            ) : null}
          </button>

          {/* Mobile-only Hamburger Menu Button (hidden on md+ where sidebar displays everything) */}
          <div ref={menuRef} className="relative md:hidden">
            <button
              type="button"
              onClick={() => {
                setActivePopover('none');
                setMenuOpen((prev) => !prev);
              }}
              aria-label="Main menu"
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              className={`inline-flex h-9 w-9 items-center justify-center rounded-full border transition-all sm:h-10 sm:w-10 ${
                isDark
                  ? 'border-on-brand/25 bg-olive text-on-brand hover:bg-on-brand/15'
                  : 'border-earth/25 bg-surface-card text-earth shadow-sm hover:border-earth/50 hover:bg-surface-hover'
              }`}
            >
              <MenuTwoLine className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden="true" />
            </button>

            {menuOpen ? (
              <div
                role="menu"
                aria-label="FindStay menu"
                className="absolute right-0 top-full z-top mt-2.5 w-60 overflow-hidden rounded-2xl border border-border-subtle bg-surface-card py-2 text-earth shadow-xl sm:w-64"
              >
                {session ? (
                  <>
                    <div className="space-y-0.5 px-1.5">
                      <Link
                        to="/wishlists"
                        role="menuitem"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-caption font-semibold text-earth transition-colors hover:bg-surface-hover"
                      >
                        <Heart className="h-4 w-4 shrink-0 text-earth/75" aria-hidden="true" />
                        <span>Wishlists</span>
                      </Link>
                      <Link
                        to="/profile"
                        role="menuitem"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-caption font-semibold text-earth transition-colors hover:bg-surface-hover"
                      >
                        <UserCircle className="h-4 w-4 shrink-0 text-earth/75" aria-hidden="true" />
                        <span>Profile</span>
                      </Link>
                    </div>

                    <div className="my-1.5 border-t border-border-subtle" />

                    <div className="space-y-0.5 px-1.5">
                      {canViewNotifications ? (
                        <Link
                          to="/notifications"
                          role="menuitem"
                          onClick={() => setMenuOpen(false)}
                          className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-caption font-semibold text-earth transition-colors hover:bg-surface-hover"
                        >
                          <Bell className="h-4 w-4 shrink-0 text-earth/75" aria-hidden="true" />
                          <span>Notifications</span>
                        </Link>
                      ) : null}
                      <Link
                        to="/profile"
                        role="menuitem"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-caption font-semibold text-earth transition-colors hover:bg-surface-hover"
                      >
                        <Settings className="h-4 w-4 shrink-0 text-earth/75" aria-hidden="true" />
                        <span>Account settings</span>
                      </Link>
                      <Link
                        to="/privacy"
                        role="menuitem"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-caption font-semibold text-earth transition-colors hover:bg-surface-hover"
                      >
                        <HelpCircle className="h-4 w-4 shrink-0 text-earth/75" aria-hidden="true" />
                        <span>Privacy &amp; Help</span>
                      </Link>
                    </div>

                    {portalSwitch ? (
                      <>
                        <div className="my-1.5 border-t border-border-subtle" />
                        <div className="space-y-0.5 px-1.5">
                          {canAccessOwnerPortal ? (
                            <>
                              <Link
                                to="/owner"
                                role="menuitem"
                                onClick={() => setMenuOpen(false)}
                                className="flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 transition-colors hover:bg-surface-hover"
                              >
                                <div className="min-w-0">
                                  <p className="text-caption font-bold text-earth">
                                    Switch to owner
                                  </p>
                                  <p className="text-nano text-earth/65">
                                    Manage listings, rates &amp; calendar.
                                  </p>
                                </div>
                                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-ivory text-earth">
                                  <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
                                </span>
                              </Link>
                              <Link
                                to="/owner/listings"
                                role="menuitem"
                                onClick={() => setMenuOpen(false)}
                                className="flex items-center gap-3 rounded-xl px-3 py-2 text-caption font-semibold text-earth transition-colors hover:bg-surface-hover"
                              >
                                <Building2
                                  className="h-4 w-4 shrink-0 text-earth/75"
                                  aria-hidden="true"
                                />
                                <span>My Properties</span>
                              </Link>
                            </>
                          ) : (
                            <Link
                              to="/admin"
                              role="menuitem"
                              onClick={() => setMenuOpen(false)}
                              className="flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 transition-colors hover:bg-surface-hover"
                            >
                              <div className="min-w-0">
                                <p className="text-caption font-bold text-earth">Admin Portal</p>
                                <p className="text-nano text-earth/65">
                                  Review queue, users &amp; settings.
                                </p>
                              </div>
                              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-ivory text-earth">
                                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                              </span>
                            </Link>
                          )}
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="my-1.5 border-t border-border-subtle" />
                        <div className="px-1.5">
                          <button
                            type="button"
                            role="menuitem"
                            disabled={becomingHost}
                            onClick={() => void handleBecomeHost()}
                            className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-surface-hover disabled:opacity-60"
                          >
                            <div className="min-w-0">
                              <p className="text-caption font-bold text-earth">
                                {becomingHost ? 'Activating…' : 'List your property'}
                              </p>
                              <p className="text-nano text-earth/65">
                                List your property &amp; welcome guests.
                              </p>
                            </div>
                            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-ivory text-earth">
                              <Building2 className="h-4 w-4" aria-hidden="true" />
                            </span>
                          </button>
                        </div>
                      </>
                    )}

                    <div className="my-1.5 border-t border-border-subtle" />

                    <div className="px-1.5">
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => void handleSignOut()}
                        className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-caption font-semibold text-status-error-fg transition-colors hover:bg-status-error-bg/40"
                      >
                        <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>Log out</span>
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="space-y-0.5 px-1.5">
                      <Link
                        to="/auth/sign-in"
                        role="menuitem"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-caption font-bold text-earth transition-colors hover:bg-surface-hover"
                      >
                        <LogIn className="h-4 w-4 shrink-0 text-earth/80" aria-hidden="true" />
                        <span>Get started</span>
                      </Link>
                      <Link
                        to="/auth/sign-up?role=owner"
                        role="menuitem"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-caption font-semibold text-earth transition-colors hover:bg-surface-hover"
                      >
                        <Building2 className="h-4 w-4 shrink-0 text-earth/75" aria-hidden="true" />
                        <span>List your property</span>
                      </Link>
                    </div>

                    <div className="my-1.5 border-t border-border-subtle" />

                    <div className="space-y-0.5 px-1.5">
                      <Link
                        to="/wishlists"
                        role="menuitem"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-caption font-medium text-earth transition-colors hover:bg-surface-hover"
                      >
                        <Heart className="h-4 w-4 shrink-0 text-earth/75" aria-hidden="true" />
                        <span>Wishlists</span>
                      </Link>
                      <Link
                        to="/privacy"
                        role="menuitem"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-caption font-medium text-earth transition-colors hover:bg-surface-hover"
                      >
                        <HelpCircle className="h-4 w-4 shrink-0 text-earth/75" aria-hidden="true" />
                        <span>Privacy &amp; Help</span>
                      </Link>
                    </div>
                  </>
                )}
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </header>
  );

  return (
    <>
      {/* Dimming Backdrop Scrim when Pinterest Search Dropdown opens */}
      <div
        aria-hidden="true"
        onClick={closeAllOverlays}
        className={`fs-page-scrim fixed inset-0 z-sticky bg-earth/30 ${
          isAnyPopoverOpen ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0'
        }`}
      />

      {fixed ? (
        headerNode
      ) : (
        <div className="sticky top-0 z-overlay w-full">{headerNode}</div>
      )}
    </>
  );
};
