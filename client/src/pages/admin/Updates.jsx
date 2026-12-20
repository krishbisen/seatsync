import { useEffect, useState } from 'react';
import { api } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import Loader from '../../components/common/Loader';
import { formatDate } from '../../utils/datetime';

export default function Updates() {
  const toast = useToast();
  const [rows, setRows] = useState([]);
  const [suggestions, setSuggestions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ title: '', body: '', pinned: false });

  const load = async () => {
    setLoading(true);
    try {
      const [list, ideas] = await Promise.all([
        api.announcements.adminList(),
        api.announcements.suggestions(),
      ]);
      setRows(list);
      setSuggestions(ideas);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const create = async (event) => {
    event.preventDefault();
    setBusy(true);
    try {
      await api.announcements.create(form);
      toast.success('Update published');
      setForm({ title: '', body: '', pinned: false });
      await load();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const applySuggestion = (suggestion) => {
    // Load it into the editor: the librarian edits and assigns it, nothing is posted automatically.
    setForm({ title: suggestion.title, body: suggestion.body, pinned: Boolean(suggestion.pinned) });
    toast.info(`Loaded the “${suggestion.tag}” suggestion — edit it, then publish`);
  };

  const togglePin = async (row) => {
    setBusy(true);
    try {
      await api.announcements.update(row._id, { pinned: !row.pinned });
      await load();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (row) => {
    if (!window.confirm(`Delete “${row.title}”?`)) return;
    setBusy(true);
    try {
      await api.announcements.remove(row._id);
      toast.success('Update deleted');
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
        <h1 className="text-2xl font-bold text-white sm:text-3xl">College updates</h1>
        <p className="mt-1 text-sm text-slate-400">
          Notices posted here appear on every student dashboard, newest and pinned first.
        </p>
      </header>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-3">
          {loading ? (
            <Loader label="Loading updates…" rows={3} />
          ) : rows.length === 0 ? (
            <p className="card card-pad text-sm text-slate-400">No updates yet.</p>
          ) : (
            rows.map((row) => (
              <article key={row._id} className="card card-pad">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-semibold text-white">
                      {row.title}
                      {row.pinned && (
                        <span className="ml-2 chip border-amber-400/30 bg-amber-500/10 text-[10px] text-amber-300">
                          pinned
                        </span>
                      )}
                    </h2>
                    <p className="text-[11px] text-slate-500">
                      {row.authorName} · {formatDate(row.createdAt)}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      className="btn-ghost btn-sm"
                      disabled={busy}
                      onClick={() => togglePin(row)}
                    >
                      {row.pinned ? 'Unpin' : 'Pin'}
                    </button>
                    <button
                      type="button"
                      className="btn-danger btn-sm"
                      disabled={busy}
                      onClick={() => remove(row)}
                    >
                      Delete
                    </button>
                  </div>
                </div>
                <p className="mt-3 text-sm leading-relaxed text-slate-300">{row.body}</p>
              </article>
            ))
          )}
        </div>

        <form onSubmit={create} className="card card-pad h-fit space-y-3">
          <div>
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400">
              Suggested updates
            </h2>
            <p className="mt-1 text-[11px] text-slate-500">
              Tap one to load it into the editor. Review the details, then publish — nothing is
              posted until you do.
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {suggestions.map((suggestion) => (
                <button
                  key={suggestion.id}
                  type="button"
                  className="chip border-white/10 bg-white/5 text-[10px] text-slate-300 hover:border-sky-400/40 hover:text-sky-200"
                  onClick={() => applySuggestion(suggestion)}
                  title={suggestion.title}
                >
                  {suggestion.tag}
                </button>
              ))}
            </div>
          </div>

          <h2 className="border-t border-white/10 pt-3 text-sm font-semibold uppercase tracking-wider text-slate-400">
            New update
          </h2>
          <div>
            <label className="label" htmlFor="title">Title</label>
            <input
              id="title"
              className="input"
              required
              minLength={3}
              maxLength={120}
              value={form.title}
              onChange={(event) => setForm({ ...form, title: event.target.value })}
              placeholder="Library closes at 5 PM today"
            />
          </div>
          <div>
            <label className="label" htmlFor="body">Message</label>
            <textarea
              id="body"
              className="input min-h-[110px]"
              required
              minLength={3}
              maxLength={2000}
              value={form.body}
              onChange={(event) => setForm({ ...form, body: event.target.value })}
              placeholder="Write the notice students should see…"
            />
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-300">
            <input
              type="checkbox"
              className="h-4 w-4"
              checked={form.pinned}
              onChange={(event) => setForm({ ...form, pinned: event.target.checked })}
            />
            Pin to the top
          </label>
          <button type="submit" className="btn-primary w-full" disabled={busy}>
            {busy ? 'Publishing…' : 'Publish update'}
          </button>
        </form>
      </div>
    </div>
  );
}
