import React, { useCallback, useEffect, useId, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import ownerBeaverCalendarUrl from '../../assets/owner-beaver-calendar.png';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Lock,
  Plus,
  Trash2,
} from '../../components/icons';
import { OwnerOverviewAside } from '../../components/OwnerOverviewAside';
import { OwnerCalendarSkeleton, ShimmerBox } from '../../components/PortalShimmers';
import { useRouteLoadingGate } from '../../components/routeLoaderStore';
import { InlineError, useToast } from '../../components/ui';
import { invalidateCache, readCache, writeCache } from '../../lib/resourceCache';
import { useAuth } from '../identity';
import {
  fetchOwnerProperties,
  fetchOwnerPropertyDetail,
  formatGhsPesewas,
  type PropertyListItemResponse,
  type UnitResponse,
} from '../listing';
import {
  createUnitAvailabilityBlock,
  deleteUnitAvailabilityBlock,
  fetchUnitAvailability,
} from './api';
import {
  addDays,
  buildMondayFirstGrid,
  formatMonthHeading,
  getCurrentGhanaDate,
  getCurrentGhanaMonth,
  isDateInSelection,
  shiftMonth,
  validateBlockDateRange,
  WEEKDAY_HEADERS,
} from './calendar';
import type { AvailabilityBlockItem, AvailabilityCalendarResponse } from './types';

/**
 * Interactive Unit Availability Calendar (`/owner/calendar`):
 * - Clean Overview-aligned layout: when no properties or units exist yet, renders a calm
 *   centered beaver-calendar empty state paired with the right `OwnerOverviewAside` card.
 * - Once properties & units exist, displays the interactive Ghana (`Africa/Accra`) monthly
 *   grid on the left and block-date controls + active blocks in the right column.
 */
export const OwnerCalendarPage: React.FC = () => {
  const { propertyId: routePropertyId } = useParams<{ propertyId?: string }>();
  const { session, hasPermission } = useAuth();
  const { showToast } = useToast();

  const propertySelectId = useId();
  const unitSelectId = useId();
  const startDateId = useId();
  const endDateId = useId();
  const reasonId = useId();
  const loadErrorId = useId();
  const formErrorId = useId();

  const propsCacheKey = `owner:calendar:props:${session?.user.id ?? 'anon'}`;
  const initialPropsCached = readCache<PropertyListItemResponse[]>(propsCacheKey);

  const [loadingProps, setLoadingProps] = useState(
    !initialPropsCached && Boolean(session?.access_token),
  );
  const [properties, setProperties] = useState<PropertyListItemResponse[]>(
    () => initialPropsCached ?? [],
  );
  const [selectedPropertyId, setSelectedPropertyId] = useState<string>(() => {
    if (routePropertyId) return routePropertyId;
    return initialPropsCached?.[0]?.id ?? '';
  });

  const [loadingUnits, setLoadingUnits] = useState(false);
  const [units, setUnits] = useState<UnitResponse[]>(() => {
    const pid = routePropertyId || initialPropsCached?.[0]?.id;
    return pid ? readCache<UnitResponse[]>(`owner:calendar:units:${pid}`) ?? [] : [];
  });
  const [selectedUnitId, setSelectedUnitId] = useState<string>(() => {
    const pid = routePropertyId || initialPropsCached?.[0]?.id;
    const cachedUnits = pid ? readCache<UnitResponse[]>(`owner:calendar:units:${pid}`) : null;
    return cachedUnits?.[0]?.id ?? '';
  });

  const [month, setMonth] = useState<string>(() => getCurrentGhanaMonth());
  const [loadingCalendar, setLoadingCalendar] = useState(false);
  const [calendar, setCalendar] = useState<AvailabilityCalendarResponse | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [highlightedBlockId, setHighlightedBlockId] = useState<string | null>(null);
  const [savingBlock, setSavingBlock] = useState(false);
  const [deletingBlockId, setDeletingBlockId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const canWrite = hasPermission('availability.write');

  useRouteLoadingGate(loadingProps);

  // 1. Load properties accessible to this owner or staff member
  useEffect(() => {
    const token = session?.access_token;
    if (!token) {
      setLoadingProps(false);
      return;
    }
    const cachedList = readCache<PropertyListItemResponse[]>(propsCacheKey);
    if (cachedList) {
      setProperties(cachedList);
      if (cachedList.length > 0) {
        const preferred =
          routePropertyId && cachedList.some((p) => p.id === routePropertyId)
            ? routePropertyId
            : cachedList[0].id;
        setSelectedPropertyId((prev) => prev || preferred);
      } else {
        setSelectedPropertyId('');
      }
      setLoadingProps(false);
      return;
    }

    let active = true;
    setLoadingProps(true);
    setLoadError(null);

    fetchOwnerProperties(token)
      .then((list) => {
        if (!active) return;
        writeCache(propsCacheKey, list);
        setProperties(list);
        if (list.length > 0) {
          const preferred =
            routePropertyId && list.some((p) => p.id === routePropertyId)
              ? routePropertyId
              : list[0].id;
          setSelectedPropertyId(preferred);
        } else {
          setSelectedPropertyId('');
        }
      })
      .catch((err: unknown) => {
        if (!active) return;
        setLoadError(err instanceof Error ? err.message : 'Unable to load properties.');
      })
      .finally(() => {
        if (active) setLoadingProps(false);
      });

    return () => {
      active = false;
    };
  }, [propsCacheKey, session?.access_token, routePropertyId]);

  // 2. Load units for the selected property
  useEffect(() => {
    const token = session?.access_token;
    if (!token || !selectedPropertyId) {
      setUnits([]);
      setSelectedUnitId('');
      setCalendar(null);
      return;
    }
    const unitsKey = `owner:calendar:units:${selectedPropertyId}`;
    const cachedUnits = readCache<UnitResponse[]>(unitsKey);
    if (cachedUnits) {
      setUnits(cachedUnits);
      setSelectedUnitId((prev) =>
        cachedUnits.some((u) => u.id === prev) ? prev : (cachedUnits[0]?.id ?? ''),
      );
      setLoadingUnits(false);
      return;
    }

    let active = true;
    setLoadingUnits(true);
    setLoadError(null);

    fetchOwnerPropertyDetail(token, selectedPropertyId)
      .then((detail) => {
        if (!active) return;
        writeCache(unitsKey, detail.units);
        setUnits(detail.units);
        setSelectedUnitId((prev) =>
          detail.units.some((u) => u.id === prev) ? prev : (detail.units[0]?.id ?? ''),
        );
      })
      .catch((err: unknown) => {
        if (!active) return;
        setLoadError(err instanceof Error ? err.message : 'Unable to load property units.');
      })
      .finally(() => {
        if (active) setLoadingUnits(false);
      });

    return () => {
      active = false;
    };
  }, [session?.access_token, selectedPropertyId]);

  // 3. Load month availability for the selected unit
  const loadCalendar = useCallback(
    async (force = false) => {
      const token = session?.access_token;
      if (!token || !selectedUnitId) {
        setCalendar(null);
        return;
      }
      const availKey = `owner:calendar:avail:${selectedUnitId}:${month}`;
      if (!force) {
        const cachedAvail = readCache<AvailabilityCalendarResponse>(availKey);
        if (cachedAvail) {
          setCalendar(cachedAvail);
          setLoadingCalendar(false);
          return;
        }
      }
      setLoadingCalendar(true);
      setLoadError(null);
      try {
        const data = await fetchUnitAvailability(token, selectedUnitId, month);
        writeCache(availKey, data);
        setCalendar(data);
      } catch (err) {
        setLoadError(err instanceof Error ? err.message : 'Unable to load availability calendar.');
      } finally {
        setLoadingCalendar(false);
      }
    },
    [session?.access_token, selectedUnitId, month],
  );

  useEffect(() => {
    void loadCalendar();
  }, [loadCalendar]);

  const gridCells = useMemo(
    () => (calendar ? buildMondayFirstGrid(calendar.month, calendar.days) : []),
    [calendar],
  );

  const selectedUnit = useMemo(
    () => units.find((u) => u.id === selectedUnitId) ?? null,
    [units, selectedUnitId],
  );

  const calendarSummary = useMemo(() => {
    const openNights = calendar?.days.filter((day) => day.state === 'AVAILABLE').length ?? 0;
    const blockedNights = calendar?.days.filter((day) => day.state === 'OWNER_BLOCKED').length ?? 0;
    const selectedValidation = validateBlockDateRange(startDate, endDate);
    const selectedNights = selectedValidation.valid ? selectedValidation.nights : 0;
    return { openNights, blockedNights, selectedNights };
  }, [calendar, startDate, endDate]);

  const handleDayClick = (isoDate: string, state: string, blockId: string | null) => {
    setFormError(null);
    if (state === 'OWNER_BLOCKED' && blockId) {
      setHighlightedBlockId(blockId);
      return;
    }
    setHighlightedBlockId(null);
    if (!canWrite) return;

    if (!startDate || (startDate && endDate)) {
      setStartDate(isoDate);
      setEndDate(addDays(isoDate, 1));
      return;
    }

    if (isoDate > startDate) {
      setEndDate(addDays(isoDate, 1));
    } else {
      setStartDate(isoDate);
      setEndDate(addDays(isoDate, 1));
    }
  };

  const handleCreateBlock = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = session?.access_token;
    if (!token || !selectedUnitId || !canWrite) return;

    const validation = validateBlockDateRange(startDate, endDate);
    if (!validation.valid) {
      setFormError(validation.reason);
      return;
    }

    setSavingBlock(true);
    setFormError(null);
    try {
      await createUnitAvailabilityBlock(token, selectedUnitId, {
        startDate,
        endDate,
        reason: 'OWNER_BLOCK',
      });
      showToast({
        variant: 'success',
        title: 'Dates blocked',
        message: `Blocked ${validation.nights} night${validation.nights === 1 ? '' : 's'} (${startDate} to ${endDate}).`,
      });
      setStartDate('');
      setEndDate('');
      invalidateCache(`owner:calendar:avail:${selectedUnitId}`);
      invalidateCache('owner:workspace:');
      await loadCalendar(true);
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : 'Selected dates overlap an existing block. Refreshing calendar.',
      );
      invalidateCache(`owner:calendar:avail:${selectedUnitId}`);
      invalidateCache('owner:workspace:');
      await loadCalendar(true);
    } finally {
      setSavingBlock(false);
    }
  };

  const handleDeleteBlock = async (block: AvailabilityBlockItem) => {
    const token = session?.access_token;
    if (!token || !selectedUnitId || !canWrite) return;
    setDeletingBlockId(block.id);
    setFormError(null);
    try {
      await deleteUnitAvailabilityBlock(token, selectedUnitId, block.id);
      if (highlightedBlockId === block.id) {
        setHighlightedBlockId(null);
      }
      showToast({
        variant: 'success',
        title: 'Dates unblocked',
        message: `${block.startDate} to ${block.endDate} is available again.`,
      });
      invalidateCache(`owner:calendar:avail:${selectedUnitId}`);
      invalidateCache('owner:workspace:');
      await loadCalendar(true);
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Unable to remove block',
        message: err instanceof Error ? err.message : 'Please try again.',
      });
    } finally {
      setDeletingBlockId(null);
    }
  };

  const showSetupEmpty = !loadingProps && properties.length === 0;
  const unitEditPath = selectedPropertyId
    ? `/owner/listings/${selectedPropertyId}/edit`
    : '/owner/listings';

  return (
    <div className="w-full min-w-0 space-y-5">
      {loadError ? <InlineError id={loadErrorId} message={loadError} /> : null}

      {loadingProps ? (
        <OwnerCalendarSkeleton />
      ) : showSetupEmpty ? (
        <div className="flex flex-col items-start gap-6 lg:flex-row lg:gap-0">
          {/* Main Serene Calendar Empty State */}
          <div className="w-full min-w-0 flex-1">
            <section
              aria-label="Calendar setup"
              className="flex flex-col items-center justify-center px-3 py-6 text-center sm:min-h-96 sm:px-4 sm:py-20"
            >
              <img
                src={ownerBeaverCalendarUrl}
                alt="3D beaver sitting beside a desk calendar"
                className="fs-beaver-float h-32 w-32 object-contain sm:h-52 sm:w-52"
              />

              <h1 className="mt-3 font-ui text-body-1 font-medium tracking-tight text-earth sm:mt-4 sm:text-heading-4">
                {properties.length === 0
                  ? 'Add a property to set your calendar'
                  : 'Add rooms to open dates'}
              </h1>

              <Link
                to={properties.length === 0 ? '/owner/listings' : `${unitEditPath}#section-units`}
                className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-border-subtle bg-surface-card px-3.5 py-1.5 text-caption font-medium text-earth shadow-sm transition-colors hover:border-border-subtle hover:bg-surface-hover sm:mt-5"
              >
                <span>
                  {properties.length === 0 ? 'Properties' : 'Add rooms'}
                </span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </section>
          </div>

          <OwnerOverviewAside
            ariaLabel="Calendar setup overview"
            title="Calendar setup"
            subtitle="Africa/Accra timezone"
            stats={[
              { label: 'Properties', value: properties.length },
              { label: 'Rooms', value: units.length },
              { label: 'Region', value: 'GH' },
            ]}
            steps={[
              {
                label: 'Add a Property',
                done: properties.length > 0,
                to: '/owner/listings',
              },
              {
                label: 'Add Rooms & Prices',
                done: units.length > 0,
                to: unitEditPath,
              },
              {
                label: 'Open or Block Dates',
                done: properties.length > 0 && units.length > 0,
                to: unitEditPath,
              },
            ]}
          />
        </div>
      ) : (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h1 className="font-ui text-heading-5 font-medium text-earth">Calendar</h1>
            <div className="flex flex-wrap items-center gap-2">
              <Link
                to="/owner/listings"
                className="inline-flex min-h-touch items-center rounded-full border border-border-subtle bg-surface-card px-3.5 text-caption font-semibold text-earth shadow-sm transition-colors hover:bg-surface-hover"
              >
                Properties
              </Link>
              <Link
                to="/owner/listings/new"
                className="inline-flex min-h-touch items-center gap-1.5 rounded-full bg-status-info-fg px-3.5 text-caption font-semibold text-on-brand shadow-sm transition-colors hover:bg-status-info-fg/90"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Add property
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 rounded-2xl border border-border-subtle bg-surface-card p-3.5 shadow-sm sm:grid-cols-2 sm:gap-4 sm:rounded-3xl sm:p-5">
            <div>
              <label htmlFor={propertySelectId} className="mb-1.5 block text-caption font-semibold text-earth">
                Property
              </label>
              <select
                id={propertySelectId}
                value={selectedPropertyId}
                onChange={(e) => {
                  setSelectedPropertyId(e.target.value);
                  setStartDate('');
                  setEndDate('');
                  setHighlightedBlockId(null);
                }}
                className="min-h-touch w-full rounded-xl border border-border-subtle bg-canvas px-3.5 py-2 text-body-2 text-earth"
              >
                {properties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.areaName ? `${p.areaName}, ` : ''}
                    {p.town})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor={unitSelectId} className="mb-1.5 block text-caption font-semibold text-earth">
                Room / Unit
              </label>
              <select
                id={unitSelectId}
                disabled={loadingUnits || units.length === 0}
                value={selectedUnitId}
                onChange={(e) => {
                  setSelectedUnitId(e.target.value);
                  setStartDate('');
                  setEndDate('');
                  setHighlightedBlockId(null);
                }}
                className="min-h-touch w-full rounded-xl border border-border-subtle bg-canvas px-3.5 py-2 text-body-2 text-earth disabled:opacity-60"
              >
                {units.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} · {formatGhsPesewas(u.nightlyRatePesewas)}/night
                  </option>
                ))}
              </select>
            </div>
          </div>

          {!loadingUnits && units.length === 0 && selectedPropertyId ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border-subtle bg-surface-card p-3.5 shadow-sm sm:p-5">
              <div>
                <p className="text-body-2 font-semibold text-earth">Add rooms to open this calendar</p>
                <p className="mt-1 text-caption text-earth/65">You can switch properties or add rooms before blocking dates.</p>
              </div>
              <Link
                to={`/owner/listings/${selectedPropertyId}/edit#section-units`}
                className="inline-flex min-h-touch items-center gap-1.5 rounded-full border border-border-subtle bg-canvas px-3.5 text-caption font-semibold text-earth hover:bg-surface-hover"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Add rooms
              </Link>
            </div>
          ) : null}

          <div className="flex flex-col items-start gap-6 lg:flex-row lg:gap-0">
            {/* Monthly Calendar Grid */}
            <section className="w-full min-w-0 flex-1 rounded-2xl border border-border-subtle bg-surface-card p-3.5 shadow-sm sm:rounded-3xl sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-body-1 font-bold text-earth sm:text-heading-5">
                    {formatMonthHeading(month)}
                  </h2>
                  {selectedUnit ? (
                    <p className="text-caption text-earth/65">
                      {selectedUnit.name} · Max {selectedUnit.maxGuests} guest
                      {selectedUnit.maxGuests === 1 ? '' : 's'}
                    </p>
                  ) : null}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setMonth((m) => shiftMonth(m, -1))}
                    aria-label="Previous month"
                    className="inline-flex min-h-touch min-w-touch items-center justify-center rounded-full border border-border-subtle bg-canvas text-earth hover:bg-surface-hover"
                  >
                    <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setMonth(getCurrentGhanaMonth())}
                    className="inline-flex min-h-touch items-center rounded-full border border-border-subtle bg-canvas px-3.5 text-caption font-semibold text-earth hover:bg-surface-hover"
                  >
                    Today
                  </button>
                  <button
                    type="button"
                    onClick={() => setMonth((m) => shiftMonth(m, 1))}
                    aria-label="Next month"
                    className="inline-flex min-h-touch min-w-touch items-center justify-center rounded-full border border-border-subtle bg-canvas text-earth hover:bg-surface-hover"
                  >
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {/* Accessible Legend */}
              <div className="mt-3 flex flex-wrap items-center gap-2.5 border-b border-border-subtle/75 pb-2.5 text-micro sm:mt-4 sm:gap-4 sm:pb-3 sm:text-caption">
                <span className="inline-flex items-center gap-1 text-earth">
                  <CheckCircle2 className="h-3.5 w-3.5 text-status-success-fg sm:h-4 sm:w-4" aria-hidden="true" />
                  Available
                </span>
                <span className="inline-flex items-center gap-1 text-earth">
                  <Lock className="h-3.5 w-3.5 text-terracotta-dark sm:h-4 sm:w-4" aria-hidden="true" />
                  Blocked
                </span>
                <span className="inline-flex items-center gap-1 text-earth">
                  <AlertTriangle className="h-3.5 w-3.5 text-olive sm:h-4 sm:w-4" aria-hidden="true" />
                  Selected
                </span>
              </div>

              <div className="mt-3 grid grid-cols-3 gap-2 rounded-2xl border border-border-subtle bg-canvas p-2.5 text-center sm:mt-4 sm:gap-3 sm:p-3">
                <div>
                  <p className="text-nano font-bold uppercase tracking-wide text-earth/60">Open nights</p>
                  <p className="mt-1 text-body-2 font-bold text-status-success-fg">{calendarSummary.openNights}</p>
                </div>
                <div>
                  <p className="text-nano font-bold uppercase tracking-wide text-earth/60">Blocked nights</p>
                  <p className="mt-1 text-body-2 font-bold text-status-warning-fg">{calendarSummary.blockedNights}</p>
                </div>
                <div>
                  <p className="text-nano font-bold uppercase tracking-wide text-earth/60">Selected nights</p>
                  <p className="mt-1 text-body-2 font-bold text-olive">{calendarSummary.selectedNights}</p>
                </div>
              </div>

              {startDate || endDate ? (
                <div className="mt-2 flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setStartDate('');
                      setEndDate('');
                      setHighlightedBlockId(null);
                      setFormError(null);
                    }}
                    className="inline-flex min-h-touch items-center rounded-full border border-border-subtle bg-surface-card px-3.5 text-caption font-semibold text-earth hover:bg-surface-hover"
                  >
                    Clear selection
                  </button>
                </div>
              ) : null}

              {loadingCalendar ? (
                <div className="mt-3 grid grid-cols-7 gap-1 sm:mt-4 sm:gap-2" aria-busy="true" aria-label="Loading month grid">
                  {Array.from({ length: 28 }, (_, idx) => (
                    <ShimmerBox key={idx} className="h-11 w-full rounded-lg sm:h-14 sm:rounded-xl" />
                  ))}
                </div>
              ) : (
                <div className="mt-3 sm:mt-4">
                  <div className="grid grid-cols-7 gap-1 text-center sm:gap-1.5">
                    {WEEKDAY_HEADERS.map((wd) => (
                      <div
                        key={wd}
                        className="py-1 text-nano font-bold uppercase tracking-wide text-earth/60 sm:text-micro"
                      >
                        {wd}
                      </div>
                    ))}

                    {gridCells.map((cell, index) => {
                      if (!cell) {
                        return <div key={`blank-${index}`} aria-hidden="true" />;
                      }
                      const dayNumber = Number(cell.date.slice(8, 10));
                      const isBlocked = cell.state === 'OWNER_BLOCKED';
                      const isSelected = !isBlocked && isDateInSelection(cell.date, startDate, endDate);
                      const isToday = cell.date === getCurrentGhanaDate();
                      const isHighlighted = Boolean(
                        cell.blockId && cell.blockId === highlightedBlockId,
                      );

                      let tileStyle =
                        'border-border-subtle bg-canvas text-earth hover:bg-surface-hover';
                      if (isToday) {
                        tileStyle += ' ring-1 ring-olive ring-offset-1 ring-offset-canvas';
                      }
                      if (isBlocked) {
                        tileStyle = isHighlighted
                          ? 'border-terracotta-dark bg-status-warning-bg text-status-warning-fg ring-2 ring-terracotta-dark'
                          : 'border-status-warning-border bg-status-warning-bg text-status-warning-fg hover:bg-sand/40';
                      } else if (isSelected) {
                        tileStyle = 'border-olive bg-olive text-on-brand';
                      }

                      return (
                        <button
                          key={cell.date}
                          type="button"
                          onClick={() => handleDayClick(cell.date, cell.state, cell.blockId)}
                          aria-label={`${cell.date}${isToday ? ' Today' : ''} ${isBlocked ? 'Owner Blocked' : 'Available'}`}
                          className={`flex min-h-touch flex-col items-center justify-center rounded-lg border p-1 text-center transition-colors sm:rounded-xl sm:p-1.5 ${tileStyle}`}
                        >
                          <span className="text-caption font-bold leading-none sm:text-body-2">{dayNumber}</span>
                          <span className="mt-0.5 inline-flex items-center gap-0.5 text-nano font-semibold sm:mt-1">
                            {isBlocked ? (
                              <>
                                <Lock className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                                <span className="hidden sm:inline">Blocked</span>
                              </>
                            ) : isSelected ? (
                              <span className="hidden sm:inline">Picked</span>
                            ) : (
                              <span className="hidden sm:inline">Open</span>
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </section>

            {/* Right Column: Block Form + Active Blocks */}
            <div className="fs-right-panel-shell w-full shrink-0 overflow-visible lg:ml-8 lg:w-64">
              <aside className="w-full space-y-4 lg:w-64 lg:space-y-5">
              {canWrite ? (
                <form
                  onSubmit={(e) => void handleCreateBlock(e)}
                  className="rounded-2xl border border-border-subtle bg-surface-card p-3.5 shadow-sm sm:rounded-3xl sm:p-5"
                >
                  <h2 className="font-display text-body-1 font-bold text-earth">
                    Block Unavailable Dates
                  </h2>
                  <p className="mt-1 text-caption text-earth/65">
                    Pick dates on the calendar or enter a range below.
                  </p>

                  <div className="mt-4 space-y-3.5">
                    <div>
                      <label
                        htmlFor={startDateId}
                        className="mb-1.5 block text-caption font-semibold text-earth"
                      >
                        First blocked night *
                      </label>
                      <input
                        id={startDateId}
                        type="date"
                        required
                        value={startDate}
                        onChange={(e) => setStartDate(e.target.value)}
                        className="min-h-touch w-full rounded-xl border border-border-subtle bg-canvas px-3 py-2 text-body-2 text-earth"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor={endDateId}
                        className="mb-1.5 block text-caption font-semibold text-earth"
                      >
                        Available again on *
                      </label>
                      <input
                        id={endDateId}
                        type="date"
                        required
                        value={endDate}
                        onChange={(e) => setEndDate(e.target.value)}
                        className="min-h-touch w-full rounded-xl border border-border-subtle bg-canvas px-3 py-2 text-body-2 text-earth"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor={reasonId}
                        className="mb-1.5 block text-caption font-semibold text-earth"
                      >
                        Reason
                      </label>
                      <select
                        id={reasonId}
                        value="OWNER_BLOCK"
                        disabled
                        className="min-h-touch w-full rounded-xl border border-border-subtle bg-ivory/70 px-3 py-2 text-body-2 text-earth"
                      >
                        <option value="OWNER_BLOCK">Owner / Maintenance Block</option>
                      </select>
                    </div>
                  </div>

                  {formError ? (
                    <div className="mt-3">
                      <InlineError id={formErrorId} message={formError} />
                    </div>
                  ) : null}

                  <button
                    type="submit"
                    disabled={savingBlock || !selectedUnitId}
                    className="mt-5 inline-flex min-h-touch w-full items-center justify-center gap-2 rounded-full bg-status-info-fg px-4 py-2.5 text-body-2 font-semibold text-on-brand shadow-sm transition-colors hover:bg-status-info-fg/90 disabled:opacity-50"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {savingBlock
                        ? 'Blocking…'
                        : calendarSummary.selectedNights > 0
                          ? `Block ${calendarSummary.selectedNights} night${calendarSummary.selectedNights === 1 ? '' : 's'}`
                          : 'Block Dates'}
                    </span>
                  </button>
                </form>
              ) : null}

              <section className="rounded-3xl border border-border-subtle bg-surface-card p-5 shadow-sm sm:p-6">
                <h2 className="font-display text-body-1 font-bold text-earth">
                  Active Blocks ({calendar?.blocks.length ?? 0})
                </h2>

                {!calendar || calendar.blocks.length === 0 ? (
                  <p className="mt-2.5 text-caption text-earth/65">
                    All dates in {formatMonthHeading(month)} are currently open.
                  </p>
                ) : (
                  <ul className="mt-3 space-y-2.5">
                    {calendar.blocks.map((block) => {
                      const isHighlighted = block.id === highlightedBlockId;
                      return (
                        <li
                          key={block.id}
                          className={`flex items-center justify-between gap-2 rounded-2xl border p-3 ${
                            isHighlighted
                              ? 'border-terracotta-dark bg-status-warning-bg'
                              : 'border-border-subtle bg-canvas'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="truncate text-caption font-bold text-earth">
                              {block.startDate} → {block.endDate}
                            </p>
                            <p className="text-nano text-earth/60">Owner Block</p>
                          </div>

                          {canWrite ? (
                            <button
                              type="button"
                              disabled={deletingBlockId === block.id}
                              onClick={() => void handleDeleteBlock(block)}
                              aria-label={`Unblock ${block.startDate} to ${block.endDate}`}
                              className="inline-flex shrink-0 items-center gap-1 rounded-full border border-border-subtle bg-surface-card px-2.5 py-1 text-nano font-semibold text-status-error-fg hover:bg-surface-hover disabled:opacity-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Unblock</span>
                            </button>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                )}
                </section>
              </aside>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
