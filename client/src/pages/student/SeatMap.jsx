import { useEffect, useMemo, useState } from 'react';
import { api } from '../../api/client';
import SeatGrid from '../../components/map/SeatGrid';
import BookingModal from '../../components/booking/BookingModal';
import Loader from '../../components/common/Loader';
import { useSeats } from '../../hooks/useSeats';
import { useToast } from '../../context/ToastContext';
import {
  SEAT_STATUS_META,
  buildTimeOptions,
  defaultBookingWindow,
  formatTime,
  localDateTime,
  minutesBetweenTimes,
} from '../../utils/datetime';

const FEATURES = ['power', 'window', 'quiet', 'monitor', 'ergonomic'];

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
  const [endTime, setEndTime] = useState(initial.endTime);
  const [selectedSeat, setSelectedSeat] = useState(null);

  useEffect(() => {
    let active = true;
    Promise.all([api.floors.list(), api.library.get()])
      .then(([floorData, libraryData]) => {
        if (!active) return;
        setFloors(floorData);
        setLibrary(libraryData);
        if (floorData[0]) setFloorId(floorData[0]._id);
      })
      .catch((err) => toast.error(err.message));
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const floor = floors.find((item) => item._id === floorId);
  const zones = floor?.zones || [];

  const window = useMemo(() => {
    if (!date || !startTime || !endTime) return null;
    const start = localDateTime(date, startTime);
    const end = localDateTime(date, endTime);
    if (end <= start) return null;
    return { start: start.toISOString(), end: end.toISOString() };
  }, [date, startTime, endTime]);

  const { seats, loading, error, refresh } = useSeats({
    floorId,
    startIso: window?.start,
    endIso: window?.end,
  });

  const timeOptions = buildTimeOptions(library?.openHours?.open, library?.openHours?.close);
  const minutes = minutesBetweenTimes(startTime, endTime);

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
              onChange={(event) => setDate(event.target.value)}
            />
          </div>
          <div>
            <label className="label" htmlFor="start">Start</label>
            <select
              id="start"
              className="input"
              value={startTime}
              onChange={(event) => setStartTime(event.target.value)}
            >
              {timeOptions.map((time) => (
                <option key={time} value={time}>{time}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="end">End</label>
            <select
              id="end"
              className="input"
              value={endTime}
              onChange={(event) => setEndTime(event.target.value)}
            >
              {timeOptions.map((time) => (
                <option key={time} value={time}>{time}</option>
              ))}
            </select>
          </div>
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
        </div>

        {!window && (
          <p className="mt-3 rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-300">
            End time must be after the start time.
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
              onSelect={setSelectedSeat}
            />
          )}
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
                      {zone.rules?.requiresApproval && (
                        <span className="chip border-amber-400/30 bg-amber-500/10 text-[10px] text-amber-300">
                          approval
                        </span>
                      )}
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
          onClose={() => setSelectedSeat(null)}
          onBooked={onBooked}
        />
      )}
    </div>
  );
}
