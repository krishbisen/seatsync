import { useCallback, useEffect, useState } from 'react';
import { api } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import Loader from '../../components/common/Loader';
import EmptyState from '../../components/common/EmptyState';
import { formatDate } from '../../utils/datetime';

const TABS = [
  { key: 'pending', label: 'Pending' },
  { key: 'approved', label: 'Approved' },
  { key: 'rejected', label: 'Rejected' },
  { key: '', label: 'All' },
];

export default function Approvals() {
  const toast = useToast();
  const [tab, setTab] = useState('pending');
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setRows(await api.access.adminList(tab || undefined));
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, [tab, toast]);

  useEffect(() => {
    load();
  }, [load]);

  const decide = async (request, status) => {
    setBusy(true);
    try {
      await api.access.decide(request._id, status);
      toast.success(`Request ${status}`);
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
        <h1 className="text-2xl font-bold text-white sm:text-3xl">Access approvals</h1>
        <p className="mt-1 text-sm text-slate-400">
          Zones marked “requires approval” stay locked until a request here is approved.
        </p>
      </header>

      <div className="flex flex-wrap gap-2">
        {TABS.map((item) => (
          <button
            key={item.key || 'all'}
            type="button"
            onClick={() => setTab(item.key)}
            className={`chip ${
              tab === item.key
                ? 'border-sky-400/50 bg-sky-500/15 text-sky-200'
                : 'border-white/10 bg-white/5 text-slate-400 hover:text-slate-200'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {loading ? (
        <Loader label="Loading requests…" rows={3} />
      ) : rows.length === 0 ? (
        <EmptyState
          title="No requests in this view"
          hint="When a member requests access to an approval-gated zone it will appear here."
        />
      ) : (
        <section className="card overflow-x-auto">
          <table className="table-base">
            <thead>
              <tr>
                <th>Member</th>
                <th>Zone</th>
                <th>Reason</th>
                <th>Requested</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((request) => (
                <tr key={request._id}>
                  <td>
                    <p className="font-medium text-slate-200">{request.userName}</p>
                    <p className="text-xs text-slate-500">{request.userEmail}</p>
                  </td>
                  <td className="text-slate-400">
                    {request.zoneName}
                    <span className="block text-xs text-slate-500">{request.floorName}</span>
                  </td>
                  <td className="max-w-xs text-slate-400">{request.reason || '—'}</td>
                  <td className="text-slate-400">{formatDate(request.createdAt)}</td>
                  <td className="capitalize text-slate-300">{request.status}</td>
                  <td>
                    {request.status === 'pending' && (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          className="btn-primary btn-sm"
                          disabled={busy}
                          onClick={() => decide(request, 'approved')}
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          className="btn-danger btn-sm"
                          disabled={busy}
                          onClick={() => decide(request, 'rejected')}
                        >
                          Reject
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </div>
  );
}
