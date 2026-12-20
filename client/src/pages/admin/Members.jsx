import { useCallback, useEffect, useState } from 'react';
import { api } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import Loader from '../../components/common/Loader';
import { formatDate } from '../../utils/datetime';

export default function Members() {
  const toast = useToast();
  const [members, setMembers] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (needle = '') => {
    setLoading(true);
    try {
      setMembers(await api.admin.members(needle));
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const suspend = async (member) => {
    if (!window.confirm(`Suspend ${member.name} for 24 hours?`)) return;
    setBusy(true);
    try {
      await api.admin.suspend(member._id, 24);
      toast.success(`${member.name} suspended for 24 hours`);
      await load(search);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const resetPin = async (member) => {
    if (!window.confirm(`Issue a new sign-in PIN for ${member.name}? The old PIN stops working.`)) {
      return;
    }
    setBusy(true);
    try {
      const result = await api.admin.resetPin(member._id);
      window.alert(`New PIN for ${member.name}: ${result.pin}\n\nShare it with the student.`);
      toast.success(`${member.name}'s PIN was reset`);
      await load();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const unsuspend = async (member) => {
    setBusy(true);
    try {
      await api.admin.unsuspend(member._id);
      toast.success(`${member.name} reinstated and strikes cleared`);
      await load(search);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-2xl font-bold text-white sm:text-3xl">Members</h1>
        <p className="mt-1 text-sm text-slate-400">
          Strike counts decay automatically. Suspending a member blocks new bookings immediately.
        </p>
      </header>

      <section className="card card-pad">
        <form
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            load(search);
          }}
        >
          <input
            className="input"
            placeholder="Search name, email or member id"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          <button type="submit" className="btn-ghost shrink-0">Search</button>
        </form>
      </section>

      {loading ? (
        <Loader label="Loading members…" rows={4} />
      ) : (
        <>
          {/* Phones: one card per member with the actions stacked and full-width. */}
          <div className="space-y-3 md:hidden">
            {members.map((member) => (
              <article key={`m-${member._id}`} className="card card-pad">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-slate-100">{member.name}</p>
                    <p className="truncate text-xs text-slate-500">{member.email || member.memberId}</p>
                  </div>
                  <span className="chip shrink-0 border-white/10 bg-white/5 capitalize text-slate-300">
                    {member.role}
                  </span>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                  <span>{member.activeBookings} active</span>
                  <span aria-hidden="true">·</span>
                  <span>{member.activeStrikes} strikes</span>
                  {member.isSuspended ? (
                    <span className="chip border-rose-400/30 bg-rose-500/10 text-rose-300">
                      Until {formatDate(member.suspendedUntil)}
                    </span>
                  ) : (
                    <span className="chip border-emerald-400/30 bg-emerald-500/10 text-emerald-300">
                      Active
                    </span>
                  )}
                </div>
                <div className="mt-3 flex flex-col gap-2">
                  {member.role === 'student' && (
                    <button
                      type="button"
                      className="btn-ghost btn-sm w-full"
                      onClick={() => resetPin(member)}
                      disabled={busy}
                    >
                      {member.hasPin === false ? 'Set PIN' : 'Reset PIN'}
                    </button>
                  )}
                  {member.role === 'admin' ? null : member.isSuspended ? (
                    <button
                      type="button"
                      className="btn-ghost btn-sm w-full"
                      onClick={() => unsuspend(member)}
                      disabled={busy}
                    >
                      Reinstate
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn-danger btn-sm w-full"
                      onClick={() => suspend(member)}
                      disabled={busy}
                    >
                      Suspend 24h
                    </button>
                  )}
                </div>
              </article>
            ))}
            {!members.length && (
              <p className="card card-pad text-center text-sm text-slate-500">
                No members match that search.
              </p>
            )}
          </div>

          <section className="card hidden overflow-x-auto md:block">
          <table className="table-base">
            <thead>
              <tr>
                <th>Member</th>
                <th>Role</th>
                <th>Active bookings</th>
                <th>Strikes</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {members.map((member) => (
                <tr key={member._id}>
                  <td>
                    <p className="font-medium text-slate-200">{member.name}</p>
                    <p className="text-xs text-slate-500">
                      {member.email} · {member.memberId}
                    </p>
                  </td>
                  <td className="capitalize text-slate-400">{member.role}</td>
                  <td className="text-slate-400">{member.activeBookings}</td>
                  <td className="text-slate-400">{member.activeStrikes}</td>
                  <td>
                    {member.isSuspended ? (
                      <span className="chip border-rose-400/30 bg-rose-500/10 text-rose-300">
                        Until {formatDate(member.suspendedUntil)}
                      </span>
                    ) : (
                      <span className="chip border-emerald-400/30 bg-emerald-500/10 text-emerald-300">
                        Active
                      </span>
                    )}
                  </td>
                  <td>
                    <div className="flex flex-wrap gap-2">
                      {member.role === 'student' && (
                        <button
                          type="button"
                          className="btn-ghost btn-sm"
                          onClick={() => resetPin(member)}
                          disabled={busy}
                          title={member.hasPin === false ? 'No PIN set yet' : 'Issue a new PIN'}
                        >
                          {member.hasPin === false ? 'Set PIN' : 'Reset PIN'}
                        </button>
                      )}
                      {member.role === 'admin' ? null : member.isSuspended ? (
                        <button
                          type="button"
                          className="btn-ghost btn-sm"
                          onClick={() => unsuspend(member)}
                          disabled={busy}
                        >
                          Reinstate
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="btn-danger btn-sm"
                          onClick={() => suspend(member)}
                          disabled={busy}
                        >
                          Suspend 24h
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {!members.length && (
                <tr>
                  <td colSpan={6} className="px-5 py-8 text-center text-slate-500">
                    No members match that search.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          </section>
        </>
      )}
    </div>
  );
}
