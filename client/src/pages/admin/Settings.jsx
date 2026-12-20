import { useEffect, useState } from 'react';
import { api } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import Loader from '../../components/common/Loader';

export default function Settings() {
  const toast = useToast();
  const [library, setLibrary] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.library
      .get()
      .then(setLibrary)
      .catch((err) => toast.error(err.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!library) return <Loader label="Loading settings…" rows={3} />;

  const settings = library.settings || {};
  const exam = settings.examMode || {};

  const update = (patch) => setLibrary({ ...library, ...patch });
  const updateSettings = (patch) =>
    setLibrary({ ...library, settings: { ...settings, ...patch } });

  const save = async (event) => {
    event.preventDefault();
    setBusy(true);
    try {
      const updated = await api.library.update({
        name: library.name,
        address: library.address,
        timezone: library.timezone,
        openHours: library.openHours,
        settings,
      });
      setLibrary(updated);
      toast.success('Library settings saved');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-2xl font-bold text-white sm:text-3xl">Library settings</h1>
        <p className="mt-1 text-sm text-slate-400">
          These are the defaults every zone inherits. Exam mode overrides durations and daily caps
          library-wide.
        </p>
      </header>

      <form onSubmit={save} className="space-y-5">
        <section className="card card-pad space-y-4">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400">Library</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="lib-name">Name</label>
              <input
                id="lib-name"
                className="input"
                value={library.name}
                onChange={(event) => update({ name: event.target.value })}
                required
              />
            </div>
            <div>
              <label className="label" htmlFor="lib-address">Address</label>
              <input
                id="lib-address"
                className="input"
                value={library.address || ''}
                onChange={(event) => update({ address: event.target.value })}
              />
            </div>
            <div>
              <label className="label" htmlFor="lib-open">Opens</label>
              <input
                id="lib-open"
                type="time"
                className="input"
                value={library.openHours?.open || '07:00'}
                onChange={(event) =>
                  update({ openHours: { ...library.openHours, open: event.target.value } })
                }
              />
            </div>
            <div>
              <label className="label" htmlFor="lib-close">Closes</label>
              <input
                id="lib-close"
                type="time"
                className="input"
                value={library.openHours?.close || '23:00'}
                onChange={(event) =>
                  update({ openHours: { ...library.openHours, close: event.target.value } })
                }
              />
            </div>
            <div>
              <label className="label" htmlFor="lib-timezone">Timezone (IANA)</label>
              <input
                id="lib-timezone"
                className="input"
                value={library.timezone || 'Asia/Kolkata'}
                onChange={(event) => update({ timezone: event.target.value })}
                placeholder="Asia/Kolkata"
              />
              <p className="mt-1 text-[11px] text-slate-500">
                Opening hours and “today” are evaluated in this timezone.
              </p>
            </div>
          </div>
        </section>

        <section className="card card-pad space-y-4">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400">
            Booking rules
          </h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {[
              ['maxHoursPerDay', 'Daily cap (hours)', 0.5, 24],
              ['maxBookingsPerDay', 'Max bookings per day per member', 1, 20],
              ['maxDurationMins', 'Max booking (minutes)', 15, 720],
              ['minDurationMins', 'Min booking (minutes)', 15, 480],
              ['graceMinutes', 'Check-in grace (minutes)', 0, 120],
              ['strikeLimit', 'Strikes before suspension', 1, 10],
              ['suspensionHours', 'Suspension length (hours)', 1, 720],
              ['strikeWindowDays', 'Strike window (days)', 1, 365],
              ['maxAdvanceDays', 'Advance booking window (days)', 1, 365],
              ['maxActiveBookings', 'Max active bookings per member', 1, 20],
              ['lateCancelMins', 'Late-cancel strike window (mins)', 0, 240],
            ].map(([key, label, min, max]) => (
              <div key={key}>
                <label className="label" htmlFor={`setting-${key}`}>{label}</label>
                <input
                  id={`setting-${key}`}
                  type="number"
                  className="input"
                  min={min}
                  max={max}
                  step={key === 'maxHoursPerDay' ? '0.5' : '1'}
                  value={settings[key] ?? ''}
                  onChange={(event) => updateSettings({ [key]: Number(event.target.value) })}
                />
              </div>
            ))}
          </div>
        </section>

        <section className="card card-pad space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400">
                Exam mode
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Tightens every zone at once: shorter bookings and a lower daily cap.
              </p>
            </div>
            <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-300">
              <input
                type="checkbox"
                className="h-4 w-4"
                checked={Boolean(exam.enabled)}
                onChange={(event) =>
                  updateSettings({ examMode: { ...exam, enabled: event.target.checked } })
                }
              />
              Enabled
            </label>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="exam-duration">Max booking (minutes)</label>
              <input
                id="exam-duration"
                type="number"
                min="15"
                max="720"
                className="input"
                value={exam.maxDurationMins ?? 60}
                onChange={(event) =>
                  updateSettings({
                    examMode: { ...exam, maxDurationMins: Number(event.target.value) },
                  })
                }
              />
            </div>
            <div>
              <label className="label" htmlFor="exam-cap">Daily cap (hours)</label>
              <input
                id="exam-cap"
                type="number"
                min="0.5"
                max="24"
                step="0.5"
                className="input"
                value={exam.maxHoursPerDay ?? 2}
                onChange={(event) =>
                  updateSettings({
                    examMode: { ...exam, maxHoursPerDay: Number(event.target.value) },
                  })
                }
              />
            </div>
          </div>
        </section>

        <button type="submit" className="btn-primary" disabled={busy}>
          {busy ? 'Saving…' : 'Save settings'}
        </button>
      </form>
    </div>
  );
}
