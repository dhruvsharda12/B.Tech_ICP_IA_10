import { Link } from "react-router-dom";
export default function PlaceholderPage({ title }) {
  return <main className="grid min-h-screen place-items-center bg-canvas p-6"><section className="rounded-2xl bg-white p-10 text-center shadow-sm"><h1 className="text-3xl font-black">{title}</h1><p className="mt-3 text-slate-600">This screen is part of the foundation and is ready for the next implementation step.</p><Link to="/events" className="mt-5 inline-block font-bold text-indigo">Browse hackathons</Link></section></main>;
}
