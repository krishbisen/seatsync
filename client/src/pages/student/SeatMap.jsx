import { useEffect, useMemo, useState } from 'react';
import { api } from '../../api/client';
import SeatGrid from '../../components/map/SeatGrid';
import BookingModal from '../../components/booking/BookingModal';
import Loader from '../../components/common/Loader';
import { useSeats } from '../../hooks/useSeats';
import { useToast } from '../../context/ToastContext';
import {
  SEAT_STATUS_META,
  BOOKING_LEAD_MINUTES,
  MIN_SESSION_MINUTES,
  addMinutesToTime,
  defaultBookingWindow,
  formatTime,
  formatTime24As12,
  formatFullDate,
  localDateTime,
  toLocalDateInput,
} from '../../utils/datetime';
import TimeSelect from '../../components/booking/TimeSelect';

const FEATURES = ['power', 'window', 'quiet', 'monitor', 'ergonomic'];
const DURATIONS = [60, 90, 120, 180, 240];

export default function SeatMap() {
  const toast = useToast();
  const initial = useMemo(() => defaultBookingWindow(), []);
  const [floors, setFloors] = useState([]);
  const [library, setLibrary] = useState(null);
  const [floorId, setFloorId] = useState('');
  const [zoneId, setZoneId] = useState('all');
  const [featureFilter, setFeatureFilter] = useState('all');
  const [date, setDate] = useState(initial.date);
  const [startTime, setStartTime] = useState(initial.startTime);
  const [mode, setMode] = useState('duration');
  const [duration, setDuration] = useState(60);
  const [customEnd, setCustomEnd] = useState(initial.endTime);
  const [approvals, setApprovals] = useState([]);
  const [myBookings, setMyBookings] = useState([]);
  const [requesting, setRequesting] = useState(false);
  const [selectedSeat, setSelectedSeat] = useState(null);

  useEffect(() => {
    let active = true;
    Promise.all([api.floors.list(), api.library.get(), api.access.mine(), api.bookings.mine()])
      .then(([floorData, libraryData, myRequests, myRows]) => {
        if (!active) return;
        const usable = floorData.filter((item) => item.seatCount > 0);
        const list = usable.length ? usable : floorData;
        setFloors(list);
        setLibrary(libraryData);
        if (list[0]) setFloorId(list[0]._id);
        setApprovals(myRequests);
        setMyBookings(myRows || []);

        // Default window: an hour from now, clamped inside the library's hours.
        const window = defaultBookingWindow(
          libraryData.openHours?.open || '06:00',
          libraryData.openHours?.close || '23:00'
        );
        setDate(window.date);
        setStartTime(window.startTime);
        setCustomEnd(window.endTime);
      })
      .catch((err) => toast.error(err.message));
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const floor = floors.find((item) => item._id === floorId);
  const zones = floor?.zones || [];
  const openTime = library?.openHours?.open || '06:00';
  const closeTime = library?.openHours?.close || '23:00';

  // Daily booking quota: 3 sessions per member per day, reset at midnight.
  const dailyLimit = library?.settings?.maxBookingsPerDay ?? 3;
  const countedStatuses = ['booked', 'checked_in', 'completed', 'no_show'];
  const todayKey = new Date().toDateString();
  const usedToday = myBookings.filter(
    (row) => countedStatuses.includes(row.status) && new Date(row.start).toDateString() === todayKey
  ).length;
  const leftToday = Math.max(0, dailyLimit - usedToday);

  const startDate = date && startTime ? localDateTime(date, startTime) : null;
  const endDate = startDate
    ? mode === 'duration'
      ? new Date(startDate.getTime() + Number(duration) * 60000)
      : customEnd
        ? localDateTime(date, customEnd)
        : null
    : null;
  const closeAt = date ? localDateTime(date, closeTime) : null;

  const durationOptions = DURATIONS.filter(
    (mins) => startDate && closeAt && startDate.getTime() + mins * 60000 <= closeAt.getTime()
  );

  const windowIssue = (() => {
    if (!startDate || !endDate) return 'Pick a start time';
    if (endDate <= startDate) return 'End time must be after the start time';
    if (startDate.toDateString() !== endDate.toDateString()) {
      return 'Bookings must end before midnight';
    }
    const openAt = localDateTime(date, openTime);
    if (startDate < openAt) return `The library opens at ${formatTime24As12(openTime)}`;
    if (closeAt && endDate > closeAt) {
      return `The library closes at ${formatTime24As12(closeTime)}`;
    }
    // Seats are reserved in advance: at least an hour before the session.
    if (startDate.getTime() < Date.now() + (BOOKING_LEAD_MINUTES - 1) * 60000) {
      return `Reserve at least ${BOOKING_LEAD_MINUTES} minutes before the start time`;
    }
    if (Math.round((endDate - startDate) / 60000) < MIN_SESSION_MINUTES) {
      return `The shortest session is ${MIN_SESSION_MINUTES} minutes`;
    }
    return null;
  })();

  const window = windowIssue
    ? null
    : { start: startDate.toISOString(), end: endDate.toISOString() };
  const minutes = window ? Math.round((endDate.getTime() - startDate.getTime()) / 60000) : 0;

  const { seats, loading, error, refresh } = useSeats({
    floorId,
    startIso: window?.start,
    endIso: window?.end,
  });

  const visibleSeats = seats
    .filter((seat) => zoneId === 'all' || seat.zoneId === zoneId)
    .map((seat) => ({
      ...seat,
      zoneName: zones.find((zone) => zone._id === seat.zoneId)?.name,
    }));

  const filteredSeats =
    featureFilter === 'all'
      ? visibleSeats
      : visibleSeats.filter((seat) => (seat.features || []).includes(featureFilter));

  const counts = visibleSeats.reduce((acc, seat) => {
    acc[seat.status] = (acc[seat.status] || 0) + 1;
    return acc;
  }, {});

  const onBooked = () => {
    setSelectedSeat(null);
    refresh();
  };

  const approvalFor = (zone) =>
    zone
      ? approvals
          .filter((request) => request.zoneId === zone._id)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]
      : null;

  const requestAccess = async (zone) => {
    setRequesting(true);
    try {
      await api.access.request({ zoneId: zone._id });
      toast.success(`Access requested for ${zone.name}`);
      setApprovals(await api.access.mine());
    } catch (err) {
      toast.error(err.message);
    } finally {
      setRequesting(false);
    }
  };

  const handleSelect = (seat) => {
    const zone = zones.find((item) => item._id === seat.zoneId);
    if (zone?.rules?.requiresApproval) {
      const request = approvalFor(zone);
      if (request?.status !== 'approved') {
        toast.info(
          request?.status === 'pending'
            ? 'Your access request is still waiting for review'
            : `${zone.name} needs approval — request access first`
        );
        return;
      }
    }
    setSelectedSeat(seat);
  };

  const renderApproval = (zone) => {
    if (!zone.rules?.requiresApproval) return null;
    const request = approvalFor(zone);
    if (request?.status === 'approved') {
      return (
        <span className="chip border-emerald-400/30 bg-emerald-500/10 text-[10px] text-emerald-300">
          approved
        </span>
      );
    }
    if (request?.status === 'pending') {
      return (
        <span className="chip border-amber-400/30 bg-amber-500/10 text-[10px] text-amber-300">
          pending
        </span>
      );
    }
    return (
      <button
        type="button"
        onClick={() => requestAccess(zone)}
        disabled={requesting}
        className="chip border-sky-400/30 bg-sky-500/10 text-[10px] text-sky-300 hover:bg-sky-500/20"
      >
        {request?.status === 'rejected' ? 'Request again' : 'Request access'}
      </button>
    );
  };

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white sm:text-3xl">Seat map</h1>
          <p className="mt-1 text-sm text-slate-400">
            Pick a date and time first — the map shows availability for that window only.
          </p>
        </div>
        <button type="button" className="btn-ghost btn-sm" onClick={refresh} disabled={loading}>
          {loading ? 'Refreshing…' : 'Refresh availability'}
        </button>
      </header>

      <section className="card card-pad">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="label" htmlFor="date">Date</label>
            <input
              id="date"
              type="date"
              className="input"
              value={date}
              min={toLocalDateInput()}
              onChange={(event) => setDate(event.target.value)}
            />
          </div>
          <div>
            <span className="label">Start time</span>
            <TimeSelect
              id="start"
              value={startTime}
              onChange={setStartTime}
              open={openTime}
              close={closeTime}
            />
            <p className="mt-1 text-[11px] text-slate-500">
              Library hours {formatTime24As12(openTime)} – {formatTime24As12(closeTime)} · book at
              least {BOOKING_LEAD_MINUTES} min ahead
            </p>
          </div>
          <div className="sm:col-span-2">
            <span className="label">Duration</span>
            <div className="flex flex-wrap gap-2">
              {durationOptions.map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() => {
                    setMode('duration');
                    setDuration(mins);
                  }}
                  className={`chip ${
                    mode === 'duration' && Number(duration) === mins
                      ? 'border-sky-400/60 bg-sky-500/15 text-sky-200'
                      : 'border-white/10 bg-white/5 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {mins < 60 ? `${mins}m` : `${mins / 60}h`}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setMode('custom');
                  const plus = addMinutesToTime(startTime, 60);
                  setCustomEnd(plus <= closeTime ? plus : closeTime);
                }}
                className={`chip ${
                  mode === 'custom'
                    ? 'border-sky-400/60 bg-sky-500/15 text-sky-200'
                    : 'border-white/10 bg-white/5 text-slate-400 hover:text-slate-200'
                }`}
              >
                Custom end
              </button>
            </div>
            {mode === 'custom' && (
              <div className="mt-2">
                <span className="mb-1 block text-[11px] text-slate-500">End time</span>
                <TimeSelect
                  value={customEnd}
                  onChange={setCustomEnd}
                  open={openTime}
                  close={closeTime}
                />
              </div>
            )}
          </div>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="feature">Feature</label>
            <select
              id="feature"
              className="input"
              value={featureFilter}
              onChange={(event) => setFeatureFilter(event.target.value)}
            >
              <option value="all">Any feature</option>
              {FEATURES.map((feature) => (
                <option key={feature} value={feature}>{feature}</option>
              ))}
            </select>
          </div>
          <div className="flex flex-col justify-end gap-1">
            <p className="text-sm text-slate-400">
              {window ? (
                <>
                  <span className="font-semibold text-white">{formatFullDate(window.start)}</span>
                  {' · '}
                  {formatTime(window.start)}–{formatTime(window.end)} ({minutes} min)
                </>
              ) : (
                'Choose a valid window to see availability'
              )}
            </p>
            <p className={`text-xs ${leftToday === 0 ? 'text-rose-300' : 'text-slate-500'}`}>
              {usedToday}/{dailyLimit} bookings used today ·{' '}
              {leftToday === 0
                ? 'quota reached, it resets tomorrow'
                : `${leftToday} left before it resets tomorrow`}
            </p>
          </div>
        </div>

        {windowIssue && (
          <p className="mt-3 rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-300">
            {windowIssue}
          </p>
        )}
        {error && (
          <p className="mt-3 rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-300">
            {error}
          </p>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="text-xs uppercase tracking-wider text-slate-500">Floors</span>
          {floors.map((item) => (
            <button
              key={item._id}
              type="button"
              onClick={() => {
                setFloorId(item._id);
                setZoneId('all');
              }}
              className={`chip ${
                item._id === floorId
                  ? 'border-sky-400/50 bg-sky-500/15 text-sky-200'
                  : 'border-white/10 bg-white/5 text-slate-400 hover:text-slate-200'
              }`}
            >
              {item.name}
            </button>
          ))}
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-2">
          <span className="text-xs uppercase tracking-wider text-slate-500">Zones</span>
          <button
            type="button"
            onClick={() => setZoneId('all')}
            className={`chip ${
              zoneId === 'all'
                ? 'border-white/30 bg-white/10 text-white'
                : 'border-white/10 bg-white/5 text-slate-400 hover:text-slate-200'
            }`}
          >
            All zones
          </button>
          {zones.map((zone) => (
            <button
              key={zone._id}
              type="button"
              onClick={() => setZoneId(zone._id)}
              className={`chip ${
                zoneId === zone._id
                  ? 'border-white/30 bg-white/10 text-white'
                  : 'border-white/10 bg-white/5 text-slate-400 hover:text-slate-200'
              }`}
            >
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: zone.color }} />
              {zone.name}
            </button>
          ))}
        </div>
      </section>

      <section className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="card card-pad">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold text-white">{floor?.name || 'Floor'}</h2>
              <p className="text-xs text-slate-500">
                {window
                  ? `${formatTime(window.start)} – ${formatTime(window.end)} · ${minutes} min`
                  : 'Choose a valid window'}
                {' · '}
                {filteredSeats.length} seats shown
              </p>
            </div>
            <span className="chip border-emerald-400/30 bg-emerald-500/10 text-emerald-300">
              {counts.free || 0} free
            </span>
          </div>

          {loading ? (
            <Loader label="Loading availability…" rows={2} />
          ) : (
            <SeatGrid
              seats={filteredSeats}
              rows={floor?.gridRows || 6}
              cols={floor?.gridCols || 10}
              layout={floor?.layout}
              selectedId={selectedSeat?._id}
              onSelect={handleSelect}
            />
          )}
          <p className="mt-2 text-[11px] text-slate-500 lg:hidden">
            Swipe the grid sideways to reach every seat.
          </p>
        </div>

        <aside className="space-y-4">
          <div className="card card-pad">
            <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-400">
              Legend
            </h3>
            <ul className="mt-3 space-y-2 text-sm">
              {Object.entries(SEAT_STATUS_META)
                .filter(([key]) => key !== 'selected')
                .map(([key, meta]) => (
                  <li key={key} className="flex items-center gap-2">
                    <span className={`h-4 w-4 rounded border ${meta.tile}`} />
                    <span className="text-slate-300">{meta.label}</span>
                    <span className="ml-auto text-xs text-slate-500">{counts[key] || 0}</span>
                  </li>
                ))}
            </ul>
          </div>

          <div className="card card-pad">
            <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-400">
              Zone rules
            </h3>
            <ul className="mt-3 space-y-3 text-sm">
              {(zoneId === 'all' ? zones : zones.filter((zone) => zone._id === zoneId)).map(
                (zone) => (
                  <li key={zone._id}>
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: zone.color }}
                      />
                      <span className="font-medium text-white">{zone.name}</span>
                      {renderApproval(zone)}
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      {zone.rules?.minDurationMins}–{zone.rules?.maxDurationMins} min ·{' '}
                      {zone.rules?.openHours?.open}–{zone.rules?.openHours?.close}
                    </p>
                  </li>
                )
              )}
              {!zones.length && <li className="text-xs text-slate-500">No zones on this floor.</li>}
            </ul>
          </div>

          <p className="px-1 text-xs leading-relaxed text-slate-500">
            Availability refreshes when you return to this tab or press refresh. Seats held by
            someone else cannot be booked, and your own booking is highlighted.
          </p>
        </aside>
      </section>

      {selectedSeat && window && (
        <BookingModal
          seat={selectedSeat}
          startIso={window.start}
          endIso={window.end}
          graceMinutes={zones.find((zone) => zone._id === selectedSeat.zoneId)?.rules?.graceMinutes ?? 15}
          onClose={() => setSelectedSeat(null)}
          onBooked={onBooked}
        />
      )}
    </div>
  );
}
