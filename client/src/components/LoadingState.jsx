export default function LoadingState({ label = "Loading…" }) {
  return <div role="status" className="rounded-2xl bg-white p-6 text-center text-sm text-slate-500 shadow-sm">{label}</div>;
}
