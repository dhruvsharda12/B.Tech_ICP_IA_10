import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import { api } from "../lib/api.js";
import LoadingState from "../components/LoadingState.jsx";
import ErrorMessage from "../components/ErrorMessage.jsx";

const futureDate = (days) => {
  const date = new Date(Date.now() + days * 86400000);
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 16);
};
const toLocalInput = (value) => {
  const date = new Date(value);
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 16);
};

export default function OrganiserEventForm() {
  const { id } = useParams();
  const isEditing = Boolean(id);
  const navigate = useNavigate();
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    name: "", description: "", startAt: futureDate(30), endAt: futureDate(33),
    teamDeadline: futureDate(25), teamMin: 2, teamMax: 4, themes: "AI, EdTech, HealthTech"
  });
  const eventQuery = useQuery({
    queryKey: ["events", id],
    enabled: isEditing,
    queryFn: async () => (await api.get(`/events/${id}`)).data.data.event
  });

  useEffect(() => {
    if (!eventQuery.data) return;
    const event = eventQuery.data;
    setForm({
      name: event.name || "",
      description: event.description || "",
      startAt: toLocalInput(event.startAt),
      endAt: toLocalInput(event.endAt),
      teamDeadline: toLocalInput(event.teamDeadline),
      teamMin: event.teamMin,
      teamMax: event.teamMax,
      themes: (event.themes || []).join(", ")
    });
  }, [eventQuery.data]);

  const save = useMutation({
    mutationFn: async (payload) => isEditing
      ? (await api.patch(`/org/events/${id}`, payload)).data.data.event
      : (await api.post("/org/events", payload)).data.data.event,
    onSuccess: (event) => navigate(`/events/${event._id}`),
    onError: (err) => setError(err.message)
  });
  const update = (event) => setForm((current) => ({
    ...current,
    [event.target.name]: ["teamMin", "teamMax"].includes(event.target.name)
      ? Number(event.target.value)
      : event.target.value
  }));
  const submit = (event) => {
    event.preventDefault();
    setError("");
    if (new Date(form.endAt) <= new Date(form.startAt)) return setError("End date must be after start date.");
    if (new Date(form.teamDeadline) > new Date(form.endAt)) return setError("Team formation deadline must be on or before the event end.");
    if (form.teamMax < form.teamMin) return setError("Maximum team size must be at least the minimum team size.");
    save.mutate({
      ...form,
      themes: form.themes.split(",").map((theme) => theme.trim()).filter(Boolean),
      startAt: new Date(form.startAt).toISOString(),
      endAt: new Date(form.endAt).toISOString(),
      teamDeadline: new Date(form.teamDeadline).toISOString()
    });
  };

  if (isEditing && eventQuery.isLoading) return <main className="mx-auto max-w-3xl p-6"><LoadingState label="Loading hackathon…" /></main>;
  if (isEditing && eventQuery.error) return <main className="mx-auto max-w-3xl p-6"><ErrorMessage message={eventQuery.error.message} /></main>;

  return <main className="min-h-screen bg-canvas px-4 py-10"><div className="mx-auto max-w-3xl">
    <header className="mb-8 flex items-center justify-between"><Link to="/" className="text-2xl font-black">Team<span className="text-coral">Up</span></Link><Link to="/events" className="font-semibold text-indigo">Hackathons</Link></header>
    <form onSubmit={submit} className="rounded-3xl bg-white p-8 shadow-sm">
      <p className="font-bold text-indigo">ORGANISER</p><h1 className="mt-2 text-3xl font-black">{isEditing ? "Edit hackathon" : "Create a hackathon"}</h1>
      <div className="mt-5"><ErrorMessage message={error} /></div>
      <label className="mt-6 block text-sm font-semibold">Event name<input name="name" required minLength="3" maxLength="120" value={form.name} onChange={update} className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3" /></label>
      <label className="mt-4 block text-sm font-semibold">Description<textarea name="description" rows="3" value={form.description} onChange={update} className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3" /></label>
      <div className="mt-4 grid gap-4 sm:grid-cols-2"><label className="block text-sm font-semibold">Start date/time<input type="datetime-local" name="startAt" required value={form.startAt} onChange={update} className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3" /></label><label className="block text-sm font-semibold">End date/time<input type="datetime-local" name="endAt" required value={form.endAt} onChange={update} className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3" /></label></div>
      <label className="mt-4 block text-sm font-semibold">Team formation deadline<input type="datetime-local" name="teamDeadline" required value={form.teamDeadline} onChange={update} className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3" /></label>
      <div className="mt-4 grid gap-4 sm:grid-cols-2"><label className="block text-sm font-semibold">Minimum team size<input type="number" name="teamMin" min="2" max="12" value={form.teamMin} onChange={update} className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3" /></label><label className="block text-sm font-semibold">Maximum team size<input type="number" name="teamMax" min="2" max="12" value={form.teamMax} onChange={update} className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3" /></label></div>
      <label className="mt-4 block text-sm font-semibold">Themes (comma separated)<input name="themes" value={form.themes} onChange={update} className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3" /></label>
      <button disabled={save.isPending} className="mt-7 w-full rounded-xl bg-coral py-3.5 font-bold text-white disabled:opacity-60">{save.isPending ? "Saving…" : isEditing ? "Save changes" : "Create hackathon"}</button>
    </form>
  </div></main>;
}
