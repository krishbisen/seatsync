import SeatTile from './SeatTile';

export default function SeatGrid({
  seats = [],
  rows = 6,
  cols = 10,
  layout = {},
  selectedId,
  onSelect,
  isStaff = false,
  onCellClick,
  zoneColors = {},
}) {
  const byCell = new Map(seats.map((seat) => [`${seat.x}:${seat.y}`, seat]));
  const walls = new Set((layout.walls || []).map((w) => `${w.x}:${w.y}`));
  const tables = new Set((layout.tables || []).map((t) => `${t.x}:${t.y}`));
  const doors = new Set((layout.doors || []).map((d) => `${d.x}:${d.y}`));

  const cells = [];
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      const key = `${x}:${y}`;
      const seat = byCell.get(key);
      if (seat) {
        if (isStaff) {
          cells.push(
            <button
              key={key}
              type="button"
              onClick={() => onCellClick?.({ x, y, seat })}
              className={`grid aspect-square place-items-center rounded-md border text-[10px] font-semibold transition hover:brightness-125 ${
                seat.isBlocked
                  ? 'border-slate-600 bg-slate-700/60 text-slate-400 line-through'
                  : 'border-white/20 bg-white/10 text-slate-100'
              }`}
              style={
                !seat.isBlocked
                  ? { borderColor: zoneColors[seat.zoneId] || undefined, backgroundColor: `${zoneColors[seat.zoneId] || '#38bdf8'}22` }
                  : undefined
              }
              title={`${seat.label} — click to use the current tool`}
            >
              {seat.label}
            </button>
          );
        } else {
          cells.push(
            <SeatTile
              key={key}
              seat={seat}
              selected={seat._id === selectedId}
              onSelect={onSelect}
              disabled={isStaff}
            />
          );
        }
      } else if (walls.has(key)) {
        cells.push(
          <div
            key={key}
            className="grid aspect-square place-items-center rounded-md bg-slate-700/70 text-[10px] text-slate-300"
            title="Wall"
          >
            ▮
          </div>
        );
      } else if (tables.has(key)) {
        cells.push(
          <div
            key={key}
            className="grid aspect-square place-items-center rounded-md border border-amber-500/30 bg-amber-500/10 text-[10px] text-amber-300"
            title="Table"
          >
            ▦
          </div>
        );
      } else if (doors.has(key)) {
        cells.push(
          <div
            key={key}
            className="grid aspect-square place-items-center rounded-md border border-sky-500/30 bg-sky-500/10 text-[10px] text-sky-300"
            title="Door"
          >
            ⇥
          </div>
        );
      } else {
        cells.push(
          <button
            key={key}
            type="button"
            onClick={() => onCellClick?.({ x, y, seat: null })}
            className={`aspect-square rounded-md border border-white/5 ${
              isStaff ? 'bg-white/[0.03] hover:border-sky-400/50 hover:bg-sky-500/10' : 'bg-transparent'
            }`}
            aria-label={`Cell ${x},${y}`}
          />
        );
      }
    }
  }

  return (
    <div className="thin-scroll overflow-x-auto pb-1">
      <div
        className="grid min-w-[520px] gap-1.5"
        style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
      >
        {cells}
      </div>
    </div>
  );
}
