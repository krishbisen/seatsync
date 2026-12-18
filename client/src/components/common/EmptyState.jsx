export default function EmptyState({ title, hint, action }) {
  return (
    <div className="card card-pad flex flex-col items-center gap-2 py-12 text-center">
      <div className="grid h-12 w-12 place-items-center rounded-2xl bg-white/5 text-xl">🗂️</div>
      <h3 className="text-base font-semibold text-white">{title}</h3>
      {hint && <p className="max-w-md text-sm text-slate-400">{hint}</p>}
      {action}
    </div>
  );
}
