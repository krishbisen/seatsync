import { useEffect, useState } from 'react';
import { api } from '../../api/client';
import { useToast } from '../../context/ToastContext';

const ZONE_TYPES = [
  ['reading_hall', 'Reading hall'],
  ['silent_zone', 'Silent zone'],
  ['group_room', 'Group discussion room'],
  ['incubation', 'Incubation center'],
  ['computer_lab', 'Computer lab'],
  ['custom', 'Custom'],
];

const emptyForm = (floorId = '') => ({
  floorId,
  name: '',
  type: 'reading_hall',
  color: '#38bdf8',
  bookingMode: 'seat',
  maxDurationMins: 240,
  minDurationMins: 30,
  requiresApproval: false,
  open: '07:00',
  close: '23:00',
  graceMinutes: 15,
});

export default function Zones() {
  const toast = useToast();
  const [floors, setFloors] = useState([]);
  const [zones, setZones] = useState([]);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyForm());
  const [busy, setBusy] = useState(false);

  const load = async () => {
    const [floorData, zoneData] = await Promise.all([api.floors.list(), api.zones.list()]);
    setFloors(floorData);
    setZones(zoneData);
    setForm((current) =>
      current.floorId ? current : { ...current, floorId: floorData[0]?._id || '' }
    );
  };

  useEffect(() => {
    load().catch((err) => toast.error(err.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selectZone = (zone) => {
    setEditingId(zone._id);
    setForm({
      floorId: zone.floorId,
      name: zone.name,
      type: zone.type,
      color: zone.color,
      bookingMode: zone.bookingMode,
      maxDurationMins: zone.rules?.maxDurationMins ?? 240,
      minDurationMins: zone.rules?.minDurationMins ?? 30,
      requiresApproval: Boolean(zone.rules?.requiresApproval),
      open: zone.rules?.openHours?.open || '07:00',
      close: zone.rules?.openHours?.close || '23:00',
      graceMinutes: zone.rules?.graceMinutes ?? 15,
    });
  };

  const resetForm = () => {
    setEditingId(null);
    setForm(emptyForm(floors[0]?._id || ''));
  };

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    const payload = {
      floorId: form.floorId,
      name: form.name,
      type: form.type,
      color: form.color,
      bookingMode: form.bookingMode,
      rules: {
        maxDurationMins: Number(form.maxDurationMins),
        minDurationMins: Number(form.minDurationMins),
        requiresApproval: form.requiresApproval,
        openHours: { open: form.open, close: form.close },
        graceMinutes: Number(form.graceMinutes),
      },
    };

    try {
      if (editingId) {
        await api.zones.update(editingId, payload);
        toast.success('Zone updated');
      } else {
        await api.zones.create(payload);
        toast.success('Zone created');
      }
      resetForm();
      await load();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (zone) => {
    setBusy(true);
    try {
      await api.zones.remove(zone._id);
      toast.success('Zone deleted');
      if (editingId === zone._id) resetForm();
      await load();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-2xl font-bold text-white sm:text-3xl">Zones</h1>
        <p className="mt-1 text-sm text-slate-400">
          Zone rules override library defaults. Exam mode, when enabled, overrides both.
        </p>
      </header>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-3">
          {zones.map((zone) => (
            <article key={zone._id} className="card card-pad">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <span
                    className="mt-1 h-4 w-4 rounded-full"
                    style={{ backgroundColor: zone.color }}
                  />
                  <div>
                    <h2 className="text-lg font-semibold text-white">{zone.name}</h2>
                    <p className="text-xs text-slate-500">
                      {floors.find((floor) => floor._id === zone.floorId)?.name} ·{' '}
                      {zone.type.replace('_', ' ')} · {zone.seatCount} seats
                    </p>
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    className="btn-ghost btn-sm"
                    onClick={() => selectZone(zone)}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    className="btn-danger btn-sm"
                    onClick={() => remove(zone)}
                    disabled={busy}
                  >
                    Delete
                  </button>
                </div>
              </div>

              <dl className="mt-4 grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
                <div>
                  <dt className="text-slate-500">Duration</dt>
                  <dd className="text-slate-200">
                    {zone.rules?.minDurationMins}–{zone.rules?.maxDurationMins} min
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Open hours</dt>
                  <dd className="text-slate-200">
                    {zone.rules?.openHours?.open}–{zone.rules?.openHours?.close}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Grace</dt>
                  <dd className="text-slate-200">{zone.rules?.graceMinutes ?? 15} min</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Approval</dt>
                  <dd className="text-slate-200">
                    {zone.rules?.requiresApproval ? 'Required' : 'Not required'}
                  </dd>
                </div>
              </dl>
            </article>
          ))}

          {!zones.length && (
            <p className="card card-pad text-sm text-slate-400">
              No zones yet. Create one to start placing seats.
            </p>
          )}
        </div>

        <form onSubmit={submit} className="card card-pad h-fit space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400">
              {editingId ? 'Edit zone' : 'New zone'}
            </h2>
            {editingId && (
              <button type="button" className="text-xs text-slate-400 hover:text-white" onClick={resetForm}>
                Clear
              </button>
            )}
          </div>

          <div>
            <label className="label" htmlFor="zone-name">Name</label>
            <input
              id="zone-name"
              className="input"
              required
              minLength={2}
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="label" htmlFor="zone-floor">Floor</label>
              <select
                id="zone-floor"
                className="input"
                value={form.floorId}
                onChange={(event) => setForm({ ...form, floorId: event.target.value })}
              >
                {floors.map((floor) => (
                  <option key={floor._id} value={floor._id}>{floor.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="zone-type">Type</label>
              <select
                id="zone-type"
                className="input"
                value={form.type}
                onChange={(event) => setForm({ ...form, type: event.target.value })}
              >
                {ZONE_TYPES.map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="label" htmlFor="zone-color">Colour</label>
              <input
                id="zone-color"
                type="color"
                className="input h-11 p-1"
                value={form.color}
                onChange={(event) => setForm({ ...form, color: event.target.value })}
              />
            </div>
            <div>
              <label className="label" htmlFor="zone-mode">Booking mode</label>
              <select
                id="zone-mode"
                className="input"
                value={form.bookingMode}
                onChange={(event) => setForm({ ...form, bookingMode: event.target.value })}
              >
                <option value="seat">Per seat</option>
                <option value="room">Per room</option>
                <option value="none">No bookings</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="label" htmlFor="zone-min">Min minutes</label>
              <input
                id="zone-min"
                type="number"
                min="15"
                className="input"
                value={form.minDurationMins}
                onChange={(event) => setForm({ ...form, minDurationMins: event.target.value })}
              />
            </div>
            <div>
              <label className="label" htmlFor="zone-max">Max minutes</label>
              <input
                id="zone-max"
                type="number"
                min="15"
                className="input"
                value={form.maxDurationMins}
                onChange={(event) => setForm({ ...form, maxDurationMins: event.target.value })}
              />
            </div>
            <div>
              <label className="label" htmlFor="zone-open">Opens</label>
              <input
                id="zone-open"
                type="time"
                className="input"
                value={form.open}
                onChange={(event) => setForm({ ...form, open: event.target.value })}
              />
            </div>
            <div>
              <label className="label" htmlFor="zone-close">Closes</label>
              <input
                id="zone-close"
                type="time"
                className="input"
                value={form.close}
                onChange={(event) => setForm({ ...form, close: event.target.value })}
              />
            </div>
            <div>
              <label className="label" htmlFor="zone-grace">Grace minutes</label>
              <input
                id="zone-grace"
                type="number"
                min="0"
                className="input"
                value={form.graceMinutes}
                onChange={(event) => setForm({ ...form, graceMinutes: event.target.value })}
              />
            </div>
            <div className="flex items-end">
              <label className="flex items-center gap-2 pb-2.5 text-sm text-slate-300">
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded border-white/20 bg-ink-800"
                  checked={form.requiresApproval}
                  onChange={(event) => setForm({ ...form, requiresApproval: event.target.checked })}
                />
                Needs approval
              </label>
            </div>
          </div>

          <button type="submit" className="btn-primary w-full" disabled={busy}>
            {busy ? 'Saving…' : editingId ? 'Save changes' : 'Create zone'}
          </button>
          <p className="text-[11px] leading-relaxed text-slate-500">
            Zones with seats cannot be deleted until the seats are moved or removed.
          </p>
        </form>
      </div>
    </div>
  );
}
