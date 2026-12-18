import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api/client';
import SeatGrid from '../../components/map/SeatGrid';
import { useToast } from '../../context/ToastContext';

const TOOLS = [
  { key: 'seat', label: 'Seat', hint: 'Click an empty cell to add a seat' },
  { key: 'paint', label: 'Paint zone', hint: 'Click a seat to move it into the active zone' },
  { key: 'block', label: 'Block', hint: 'Click a seat to block or unblock it' },
  { key: 'wall', label: 'Wall', hint: 'Click an empty cell to place a wall' },
  { key: 'table', label: 'Table', hint: 'Click an empty cell to place a table' },
  { key: 'door', label: 'Door', hint: 'Click an empty cell to place a door' },
  { key: 'erase', label: 'Erase', hint: 'Click any cell to clear it' },
];

export default function MapEditorPage() {
  const toast = useToast();
  const [floors, setFloors] = useState([]);
  const [floorId, setFloorId] = useState('');
  const [zones, setZones] = useState([]);
  const [seats, setSeats] = useState([]);
  const [layout, setLayout] = useState({ walls: [], tables: [], doors: [] });
  const [grid, setGrid] = useState({ rows: 6, cols: 10 });
  const [tool, setTool] = useState('seat');
  const [activeZone, setActiveZone] = useState('');
  const [prefix, setPrefix] = useState('A');
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [newFloor, setNewFloor] = useState({ name: '', gridRows: 6, gridCols: 10 });
  const [bulk, setBulk] = useState({ rows: 2, cols: 4, startRow: 0, startCol: 0 });

  const applyFloor = useCallback((floor) => {
    if (!floor) return;
    setZones(floor.zones || []);
    setSeats(floor.seats ? floor.seats : []);
    setGrid({ rows: floor.gridRows, cols: floor.gridCols });
    setLayout(floor.layout || { walls: [], tables: [], doors: [] });
    setActiveZone((current) => current || floor.zones?.[0]?._id || '');
    setDirty(false);
  }, []);

  const loadFloors = useCallback(
    async (selectId) => {
      const [floorData, seatData] = await Promise.all([
        api.floors.list(),
        api.seats.list(),
      ]);
      const withSeats = floorData.map((floor) => ({
        ...floor,
        seats: seatData.filter((seat) => seat.floorId === floor._id),
      }));
      setFloors(withSeats);
      const nextId = selectId || floorId || withSeats[0]?._id || '';
      setFloorId(nextId);
      applyFloor(withSeats.find((floor) => floor._id === nextId) || withSeats[0]);
      return withSeats;
    },
    [applyFloor, floorId]
  );

  useEffect(() => {
    loadFloors().catch((err) => toast.error(err.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const floor = floors.find((item) => item._id === floorId);
    if (floor) applyFloor(floor);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [floorId]);

  const floor = floors.find((item) => item._id === floorId);

  const nextLabel = () => {
    const siblings = seats.filter((seat) => seat.label.startsWith(`${prefix}-`));
    const max = siblings.reduce((highest, seat) => {
      const num = Number.parseInt(seat.label.split('-')[1], 10);
      return Number.isNaN(num) ? highest : Math.max(highest, num);
    }, 0);
    return `${prefix}-${String(max + 1).padStart(2, '0')}`;
  };

  const removeAt = (x, y) => {
    setSeats((current) => current.filter((seat) => !(seat.x === x && seat.y === y)));
    setLayout((current) => ({
      walls: (current.walls || []).filter((w) => !(w.x === x && w.y === y)),
      tables: (current.tables || []).filter((t) => !(t.x === x && t.y === y)),
      doors: (current.doors || []).filter((d) => !(d.x === x && d.y === y)),
    }));
  };

  const onCellClick = ({ x, y, seat }) => {
    if (tool === 'seat') {
      if (seat) return toast.info('That cell already has a seat');
      if (!activeZone) return toast.error('Create a zone first, then pick it in the zone panel');
      setSeats((current) => [
        ...current,
        { label: nextLabel(), x, y, zoneId: activeZone, isBlocked: false, features: [] },
      ]);
      return setDirty(true);
    }

    if (tool === 'erase') {
      if (!seat) {
        removeAt(x, y);
        return setDirty(true);
      }
      setSeats((current) => current.filter((item) => item._id !== seat._id && !(item.x === x && item.y === y)));
      return setDirty(true);
    }

    if (tool === 'paint') {
      if (!seat) return toast.info('Paint works on seats — place a seat first');
      if (!activeZone) return toast.error('Select a zone to paint');
      setSeats((current) =>
        current.map((item) => (item._id === seat._id ? { ...item, zoneId: activeZone } : item))
      );
      return setDirty(true);
    }

    if (tool === 'block') {
      if (!seat) return toast.info('Block works on seats');
      setSeats((current) =>
        current.map((item) =>
          item._id === seat._id ? { ...item, isBlocked: !item.isBlocked } : item
        )
      );
      return setDirty(true);
    }

    if (['wall', 'table', 'door'].includes(tool)) {
      if (seat) return toast.info('Clear the seat before placing furniture');
      setLayout((current) => ({
        ...current,
        [`${tool}s`]: [...(current[`${tool}s`] || []), { x, y }],
      }));
      return setDirty(true);
    }

    return undefined;
  };

  const saveLayout = async () => {
    if (!floorId) return;
    setBusy(true);
    try {
      const result = await api.floors.saveLayout(floorId, {
        gridRows: grid.rows,
        gridCols: grid.cols,
        layout,
        seats: seats.map((seat) => ({
          label: seat.label,
          x: seat.x,
          y: seat.y,
          zoneId: seat.zoneId,
          isBlocked: Boolean(seat.isBlocked),
          features: seat.features || [],
        })),
      });
      toast.success(
        `Layout saved · ${result.created} added, ${result.updated} updated` +
          (result.skipped.length ? `, ${result.skipped.length} kept (active bookings)` : '')
      );
      await loadFloors(floorId);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const createFloor = async (event) => {
    event.preventDefault();
    setBusy(true);
    try {
      const created = await api.floors.create({
        name: newFloor.name,
        gridRows: Number(newFloor.gridRows),
        gridCols: Number(newFloor.gridCols),
      });
      toast.success('Floor created — add a zone next');
      setNewFloor({ name: '', gridRows: 6, gridCols: 10 });
      await loadFloors(created._id);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const bulkAdd = async () => {
    if (!activeZone) return toast.error('Pick a zone first');
    setBusy(true);
    try {
      const created = await api.seats.bulkCreate({
        floorId,
        zoneId: activeZone,
        rows: Number(bulk.rows),
        cols: Number(bulk.cols),
        startRow: Number(bulk.startRow),
        startCol: Number(bulk.startCol),
        prefix,
      });
      toast.success(`${created.length} seats added`);
      await loadFloors(floorId);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const removeFloor = async () => {
    if (!floorId) return;
    setBusy(true);
    try {
      await api.floors.remove(floorId);
      toast.success('Floor deleted');
      setFloorId('');
      await loadFloors();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const zoneColors = zones.reduce((acc, zone) => ({ ...acc, [zone._id]: zone.color }), {});
  const currentTool = TOOLS.find((item) => item.key === tool);

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white sm:text-3xl">Map editor</h1>
          <p className="mt-1 text-sm text-slate-400">{currentTool?.hint}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {dirty && (
            <span className="chip border-amber-400/30 bg-amber-500/10 text-amber-300">
              Unsaved changes
            </span>
          )}
          <Link to="/admin/zones" className="btn-ghost btn-sm">Manage zones</Link>
          <button
            type="button"
            className="btn-primary btn-sm"
            onClick={saveLayout}
            disabled={busy || !floorId}
          >
            {busy ? 'Saving…' : 'Save layout'}
          </button>
        </div>
      </header>

      <div className="grid gap-5 xl:grid-cols-[300px_minmax(0,1fr)]">
        <aside className="space-y-4">
          <section className="card card-pad">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400">Floor</h2>
            <select
              className="input mt-3"
              value={floorId}
              onChange={(event) => setFloorId(event.target.value)}
            >
              {floors.map((item) => (
                <option key={item._id} value={item._id}>
                  {item.name} · {item.gridCols}×{item.gridRows}
                </option>
              ))}
            </select>

            <div className="mt-3 grid grid-cols-2 gap-2">
              <div>
                <label className="label" htmlFor="rows">Rows</label>
                <input
                  id="rows"
                  type="number"
                  min="1"
                  max="30"
                  className="input"
                  value={grid.rows}
                  onChange={(event) => {
                    setGrid({ ...grid, rows: Number(event.target.value) });
                    setDirty(true);
                  }}
                />
              </div>
              <div>
                <label className="label" htmlFor="cols">Cols</label>
                <input
                  id="cols"
                  type="number"
                  min="1"
                  max="30"
                  className="input"
                  value={grid.cols}
                  onChange={(event) => {
                    setGrid({ ...grid, cols: Number(event.target.value) });
                    setDirty(true);
                  }}
                />
              </div>
            </div>

            <form onSubmit={createFloor} className="mt-4 space-y-2 border-t border-white/10 pt-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Add a floor
              </p>
              <input
                className="input"
                placeholder="Floor name"
                value={newFloor.name}
                onChange={(event) => setNewFloor({ ...newFloor, name: event.target.value })}
                required
                minLength={2}
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  className="input"
                  min="1"
                  max="30"
                  value={newFloor.gridRows}
                  onChange={(event) => setNewFloor({ ...newFloor, gridRows: event.target.value })}
                />
                <input
                  type="number"
                  className="input"
                  min="1"
                  max="30"
                  value={newFloor.gridCols}
                  onChange={(event) => setNewFloor({ ...newFloor, gridCols: event.target.value })}
                />
              </div>
              <button type="submit" className="btn-ghost btn-sm w-full" disabled={busy}>
                Create floor
              </button>
            </form>
          </section>

          <section className="card card-pad">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400">Tools</h2>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {TOOLS.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setTool(item.key)}
                  className={`rounded-lg border px-2 py-2 text-xs font-semibold transition ${
                    tool === item.key
                      ? 'border-sky-400/60 bg-sky-500/15 text-sky-200'
                      : 'border-white/10 bg-white/5 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div className="mt-4">
              <label className="label" htmlFor="zone">Active zone</label>
              <select
                id="zone"
                className="input"
                value={activeZone}
                onChange={(event) => setActiveZone(event.target.value)}
              >
                {zones.map((zone) => (
                  <option key={zone._id} value={zone._id}>{zone.name}</option>
                ))}
                {!zones.length && <option value="">No zones yet</option>}
              </select>
            </div>

            <div className="mt-4 border-t border-white/10 pt-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Bulk add seats
              </p>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <input
                  type="number"
                  className="input"
                  min="1"
                  max="20"
                  value={bulk.rows}
                  onChange={(event) => setBulk({ ...bulk, rows: event.target.value })}
                  placeholder="Rows"
                />
                <input
                  type="number"
                  className="input"
                  min="1"
                  max="20"
                  value={bulk.cols}
                  onChange={(event) => setBulk({ ...bulk, cols: event.target.value })}
                  placeholder="Cols"
                />
                <input
                  type="number"
                  className="input"
                  min="0"
                  value={bulk.startRow}
                  onChange={(event) => setBulk({ ...bulk, startRow: event.target.value })}
                  placeholder="Start row"
                />
                <input
                  type="number"
                  className="input"
                  min="0"
                  value={bulk.startCol}
                  onChange={(event) => setBulk({ ...bulk, startCol: event.target.value })}
                  placeholder="Start col"
                />
              </div>
              <div className="mt-2 flex gap-2">
                <input
                  className="input"
                  value={prefix}
                  onChange={(event) => setPrefix(event.target.value.toUpperCase())}
                  maxLength={4}
                  placeholder="Prefix"
                />
                <button type="button" className="btn-ghost btn-sm shrink-0" onClick={bulkAdd} disabled={busy}>
                  Add
                </button>
              </div>
              <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
                Labels continue from the highest existing number, e.g. {nextLabel()}.
              </p>
            </div>

            <button
              type="button"
              className="btn-danger btn-sm mt-4 w-full"
              onClick={removeFloor}
              disabled={busy || !floorId}
            >
              Delete this floor
            </button>
          </section>
        </aside>

        <section className="card card-pad">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-white">{floor?.name || 'Floor'}</h2>
              <p className="text-xs text-slate-500">
                {seats.length} seats · grid {grid.cols}×{grid.rows} · click a cell to apply the
                current tool
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                className="btn-ghost btn-sm"
                onClick={() => loadFloors(floorId)}
                disabled={busy}
              >
                Reload
              </button>
              <button
                type="button"
                className="btn-primary btn-sm"
                onClick={saveLayout}
                disabled={busy || !floorId}
              >
                Save
              </button>
            </div>
          </div>

          <SeatGrid
            seats={seats.map((seat) => ({
              ...seat,
              zoneName: zones.find((zone) => zone._id === seat.zoneId)?.name,
            }))}
            rows={grid.rows}
            cols={grid.cols}
            layout={layout}
            isStaff
            onCellClick={onCellClick}
            zoneColors={zoneColors}
          />

          <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 border-t border-white/10 pt-3 text-[11px] text-slate-500">
            <span>Seat colour = its zone</span>
            <span>Strikethrough = blocked</span>
            <span>▮ wall</span>
            <span>▦ table</span>
            <span>⇥ door</span>
            <span>Row 2 is used as an aisle in the seed data</span>
          </div>
        </section>
      </div>
    </div>
  );
}
