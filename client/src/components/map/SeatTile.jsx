import { SEAT_STATUS_META } from '../../utils/datetime';

const FEATURE_ICON = {
  power: '⚡',
  window: '🪟',
  quiet: '🤫',
  monitor: '🖥️',
  ergonomic: '💺',
};

export default function SeatTile({ seat, selected, onSelect, disabled }) {
  const meta = SEAT_STATUS_META[selected ? 'selected' : seat.status] || SEAT_STATUS_META.free;
  const clickable = !disabled && ['free', 'mine'].includes(seat.status);

  return (
    <button
      type="button"
      onClick={() => clickable && onSelect?.(seat)}
      disabled={!clickable}
      title={`${seat.label} · ${meta.label}${seat.features?.length ? ` · ${seat.features.join(', ')}` : ''}`}
      className={`group relative flex aspect-square flex-col items-center justify-center rounded-lg border text-[11px] font-semibold transition ${meta.tile} ${
        clickable ? 'cursor-pointer' : ''
      }`}
    >
      <span>{seat.label}</span>
      <span className="mt-0.5 text-[9px] opacity-80">
        {(seat.features || []).slice(0, 2).map((f) => FEATURE_ICON[f] || '•').join(' ')}
      </span>
    </button>
  );
}
