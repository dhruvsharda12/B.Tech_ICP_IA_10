const PARTS = [
  { key: 'complementarity', label: 'Role Complementarity', max: 40 },
  { key: 'interests', label: 'Shared Interests', max: 20 },
  { key: 'availability', label: 'Availability Overlap', max: 20 },
  { key: 'experience', label: 'Experience Balance', max: 10 },
  { key: 'proximity', label: 'Campus / City Proximity', max: 10 },
];

export default function WhyScoreSheet({ card, onClose }) {
  if (!card) return null;
  const why = card.why ?? {};

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#1e1b35]/50 p-3"
      role="dialog"
      aria-modal="true"
      aria-label="Compatibility score breakdown"
    >
      <div className="w-full max-w-md rounded-2xl bg-white border border-[#e9e7f2] p-5 shadow-2xl grid gap-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase text-[#4f46e5]">Explainable match</p>
            <h2 className="text-lg font-extrabold text-[#1e1b35]">Why {card.name}? ({card.score}%)</h2>
          </div>
          <button type="button" className="secondary text-sm" onClick={onClose}>Close</button>
        </div>

        <div className="grid gap-3">
          {PARTS.map(({ key, label, max }) => {
            const val = Number(why[key] ?? 0);
            const pct = Math.min(100, Math.round((val / max) * 100));
            return (
              <div key={key} className="grid gap-1 text-sm">
                <div className="flex justify-between">
                  <span className="font-medium">{label}</span>
                  <span className="font-bold text-[#4f46e5]">{val} / {max}</span>
                </div>
                <div className="h-2.5 rounded-full bg-[#f1efff] overflow-hidden">
                  <div className="h-full rounded-full bg-[#4f46e5]" style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
        </div>

        {why.reasons?.length > 0 && (
          <div className="rounded-xl bg-[#fafafb] border border-[#e9e7f2] p-3 grid gap-1">
            <span className="text-xs font-bold uppercase text-[#636178]">Key signals</span>
            <ul className="list-disc pl-4 text-sm text-[#1e1b35] grid gap-0.5">
              {why.reasons.map((reason) => <li key={reason}>{reason}</li>)}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
