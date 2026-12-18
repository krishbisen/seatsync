import { STATUS_META } from '../../utils/datetime';

export default function StatusPill({ status }) {
  const meta = STATUS_META[status] || {
    label: status,
    tone: 'bg-slate-500/15 text-slate-300 border-slate-500/30',
  };
  return <span className={`chip ${meta.tone}`}>{meta.label}</span>;
}
