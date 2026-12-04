import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import SkillPicker from '../../components/swipe/SkillPicker.jsx';
import { useMyProfile, useUpdateProfile, useUploadAvatar } from '../../features/profiles/queries.js';

const ROLES = ['FRONTEND', 'BACKEND', 'FULLSTACK', 'ML', 'DESIGN', 'MOBILE', 'DEVOPS', 'PITCH/PM'];
const SLOTS = [
  { id: 'WEEKDAY_MORN', label: 'Weekday Mornings' },
  { id: 'WEEKDAY_AFT', label: 'Weekday Afternoons' },
  { id: 'WEEKDAY_EVE', label: 'Weekday Evenings' },
  { id: 'WEEKEND_MORN', label: 'Weekend Mornings' },
  { id: 'WEEKEND_DAY', label: 'Weekend Days' },
  { id: 'WEEKEND_EVE', label: 'Weekend Evenings' },
];
const INTEREST_SUGGESTIONS = ['AI', 'EdTech', 'HealthTech', 'FinTech', 'Climate', 'Web3', 'DevTools', 'Gaming'];

export default function OnboardingPage() {
  const profileQuery = useMyProfile();
  const updateProfile = useUpdateProfile();
  const uploadAvatar = useUploadAvatar();

  const [form, setForm] = useState({
    name: '',
    headline: '',
    wantToBuild: '',
    roles: [],
    skills: [],
    interests: [],
    availability: [],
    experienceLevel: 2,
    college: '',
    city: '',
    links: { github: '', linkedin: '', portfolio: '' },
  });
  const [interestInput, setInterestInput] = useState('');
  const [savedMsg, setSavedMsg] = useState('');

  useEffect(() => {
    const u = profileQuery.data?.user;
    if (!u) return;
    setForm({
      name: u.name ?? '',
      headline: u.headline ?? '',
      wantToBuild: u.wantToBuild ?? '',
      roles: u.roles ?? [],
      skills: u.skills ?? [],
      interests: u.interests ?? [],
      availability: u.availability ?? [],
      experienceLevel: u.experienceLevel ?? 2,
      college: u.college ?? '',
      city: u.city ?? '',
      links: {
        github: u.links?.github ?? '',
        linkedin: u.links?.linkedin ?? '',
        portfolio: u.links?.portfolio ?? '',
      },
    });
  }, [profileQuery.data]);

  const user = profileQuery.data?.user;
  const completeness = (() => {
    let score = 10;
    if (form.headline?.trim().length >= 6) score += 15;
    if (form.roles.length >= 1) score += 20;
    if (form.skills.length >= 2) score += 25;
    else if (form.skills.length === 1) score += 12;
    if (form.availability.length >= 1) score += 10;
    if (form.interests.length >= 1) score += 10;
    if (form.college?.trim() || form.city?.trim()) score += 5;
    if (form.wantToBuild?.trim() || form.links?.github || form.links?.linkedin) score += 5;
    return Math.min(100, score);
  })();

  function toggleArray(field, item) {
    setForm((prev) => ({
      ...prev,
      [field]: prev[field].includes(item) ? prev[field].filter((x) => x !== item) : [...prev[field], item],
    }));
  }

  function handlePhotoChange(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') uploadAvatar.mutate(reader.result);
    };
    reader.readAsDataURL(file);
  }

  function handleSubmit(e) {
    e.preventDefault();
    setSavedMsg('');
    updateProfile.mutate(form, {
      onSuccess() {
        setSavedMsg('Profile saved! Your deck recommendations are updated.');
      },
    });
  }

  if (profileQuery.isLoading) return <p className="muted">Loading your profile…</p>;
  if (profileQuery.isError) return <section className="panel p-5 grid gap-3"><p role="alert">Could not load your profile. Please try again.</p><button className="secondary" onClick={() => profileQuery.refetch()}>Retry</button></section>;

  return (
    <div className="grid gap-6">
      <div className="page-title">
        <div>
          <h1>Builder Profile Wizard</h1>
          <p className="muted text-sm">Profiles under 60% completeness cannot swipe yet.</p>
        </div>
        <Link to="/events" className="primary text-sm">Browse Hackathons →</Link>
      </div>

      <section className="panel p-5 grid gap-2">
        <div className="flex items-center justify-between text-sm font-bold">
          <span>Profile Completeness</span>
          <span className={completeness >= 60 ? 'text-[#22c55e]' : 'text-[#ff5a5f]'}>{completeness}%</span>
        </div>
        <div className="h-3 rounded-full bg-[#e9e7f2] overflow-hidden">
          <div
            className={`h-full transition-all ${completeness >= 60 ? 'bg-[#22c55e]' : 'bg-[#ff5a5f]'}`}
            style={{ width: `${completeness}%` }}
          />
        </div>
      </section>

      <div className="grid lg:grid-cols-[1.5fr_1fr] gap-6 items-start">
        <form onSubmit={handleSubmit} className="panel p-5 sm:p-6 grid gap-5">
          <div className="flex flex-wrap items-center gap-4">
            {user?.photoUrl ? (
              <img src={user.photoUrl} alt={form.name} className="h-16 w-16 rounded-2xl object-cover border" />
            ) : (
              <div className="h-16 w-16 rounded-2xl bg-[#ffeaee] text-[#9a2438] flex items-center justify-center text-xl font-black">
                {(form.name || 'B').slice(0, 1).toUpperCase()}
              </div>
            )}
            <label className="grid gap-1 text-sm">
              <span className="font-semibold">Profile photo (EXIF location stripped)</span>
              <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handlePhotoChange} className="text-xs" />
            </label>
            {uploadAvatar.isPending && <span className="text-xs text-[#4f46e5]">Uploading…</span>}
            {uploadAvatar.isError && <span className="feedback text-xs">{uploadAvatar.error.message}</span>}
          </div>

          <div className="grid sm:grid-cols-2 gap-4 text-sm">
            <label className="grid gap-1">
              <span className="font-semibold">Display name</span>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="rounded-lg border border-[#ccc7e2] px-3 py-2"
              />
            </label>
            <label className="grid gap-1">
              <span className="font-semibold">Experience level (1–4)</span>
              <select
                value={form.experienceLevel}
                onChange={(e) => setForm({ ...form, experienceLevel: Number(e.target.value) })}
              >
                <option value={1}>1 — First hackathon</option>
                <option value={2}>2 — Built 1–3 projects</option>
                <option value={3}>3 — Hackathon regular</option>
                <option value={4}>4 — Veteran / Shipped prod apps</option>
              </select>
            </label>
          </div>

          <label className="grid gap-1 text-sm">
            <span className="font-semibold">Headline</span>
            <input
              maxLength={160}
              value={form.headline}
              onChange={(e) => setForm({ ...form, headline: e.target.value })}
              placeholder="React + Motion dev looking to build AI tools"
              className="rounded-lg border border-[#ccc7e2] px-3 py-2"
            />
          </label>

          <label className="grid gap-1 text-sm">
            <span className="font-semibold">What I want to build</span>
            <textarea
              rows={2}
              maxLength={400}
              value={form.wantToBuild}
              onChange={(e) => setForm({ ...form, wantToBuild: e.target.value })}
              placeholder="An EdTech copilot with real-time collaboration..."
            />
          </label>

          <div className="grid gap-2 text-sm">
            <span className="font-semibold">Roles you can play</span>
            <div className="flex flex-wrap gap-1.5">
              {ROLES.map((role) => (
                <button
                  key={role}
                  type="button"
                  onClick={() => toggleArray('roles', role)}
                  className={`rounded-full px-3 py-1 text-xs font-bold border ${
                    form.roles.includes(role)
                      ? 'bg-[#4f46e5] text-white border-[#4f46e5]'
                      : 'bg-white text-[#1e1b35] border-[#dad6ec]'
                  }`}
                >
                  {role}
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-2 text-sm">
            <span className="font-semibold">Skills & levels</span>
            <SkillPicker value={form.skills} onChange={(skills) => setForm({ ...form, skills })} />
          </div>

          <div className="grid gap-2 text-sm">
            <span className="font-semibold">Availability slots</span>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {SLOTS.map((slot) => (
                <button
                  key={slot.id}
                  type="button"
                  onClick={() => toggleArray('availability', slot.id)}
                  className={`rounded-xl px-3 py-2 text-xs font-semibold border text-left ${
                    form.availability.includes(slot.id)
                      ? 'bg-[#f1efff] border-[#4f46e5] text-[#4f46e5]'
                      : 'bg-white border-[#dad6ec] text-[#636178]'
                  }`}
                >
                  {slot.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-2 text-sm">
            <span className="font-semibold">Hackathon interests</span>
            <div className="flex flex-wrap gap-1.5">
              {INTEREST_SUGGESTIONS.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => toggleArray('interests', item)}
                  className={`rounded-full px-3 py-1 text-xs font-semibold border ${
                    form.interests.includes(item)
                      ? 'bg-[#ff5a5f] text-white border-[#ff5a5f]'
                      : 'bg-white text-[#1e1b35] border-[#dad6ec]'
                  }`}
                >
                  {item}
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={interestInput}
                onChange={(e) => setInterestInput(e.target.value)}
                placeholder="Add custom interest"
                className="flex-1 rounded-lg border border-[#ccc7e2] px-3 py-1.5 text-sm"
              />
              <button
                type="button"
                className="secondary text-xs"
                onClick={() => {
                  const val = interestInput.trim();
                  if (val && !form.interests.includes(val)) {
                    setForm({ ...form, interests: [...form.interests, val] });
                    setInterestInput('');
                  }
                }}
              >
                Add
              </button>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4 text-sm">
            <label className="grid gap-1">
              <span className="font-semibold">College / Organization</span>
              <input
                value={form.college}
                onChange={(e) => setForm({ ...form, college: e.target.value })}
                placeholder="GLA University"
                className="rounded-lg border border-[#ccc7e2] px-3 py-2"
              />
            </label>
            <label className="grid gap-1">
              <span className="font-semibold">City</span>
              <input
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
                placeholder="Mathura"
                className="rounded-lg border border-[#ccc7e2] px-3 py-2"
              />
            </label>
          </div>

          <div className="grid sm:grid-cols-3 gap-3 text-sm">
            <label className="grid gap-1">
              <span className="font-semibold">GitHub URL (hidden until match)</span>
              <input
                type="url"
                value={form.links.github}
                onChange={(e) => setForm({ ...form, links: { ...form.links, github: e.target.value } })}
                placeholder="https://github.com/..."
                className="rounded-lg border border-[#ccc7e2] px-3 py-2"
              />
            </label>
            <label className="grid gap-1">
              <span className="font-semibold">LinkedIn URL</span>
              <input
                type="url"
                value={form.links.linkedin}
                onChange={(e) => setForm({ ...form, links: { ...form.links, linkedin: e.target.value } })}
                placeholder="https://linkedin.com/in/..."
                className="rounded-lg border border-[#ccc7e2] px-3 py-2"
              />
            </label>
            <label className="grid gap-1">
              <span className="font-semibold">Portfolio URL</span>
              <input
                type="url"
                value={form.links.portfolio}
                onChange={(e) => setForm({ ...form, links: { ...form.links, portfolio: e.target.value } })}
                placeholder="https://..."
                className="rounded-lg border border-[#ccc7e2] px-3 py-2"
              />
            </label>
          </div>

          {updateProfile.isError && <p className="feedback text-sm">{updateProfile.error.message}</p>}
          {savedMsg && <p className="text-sm font-semibold text-[#22c55e]">{savedMsg}</p>}

          <button type="submit" className="primary justify-center" disabled={updateProfile.isPending}>
            {updateProfile.isPending ? 'Saving profile…' : 'Save profile'}
          </button>
        </form>

        <aside className="panel p-5 grid gap-3 sticky top-4">
          <p className="text-xs font-bold uppercase text-[#4f46e5]">Live Card Preview</p>
          <div className="rounded-2xl bg-gradient-to-br from-[#4f46e5] to-[#ff5a5f] p-4 text-white">
            <h2 className="text-lg font-extrabold">{form.name || 'Your Name'}</h2>
            <p className="text-xs text-white/85">{[form.college, form.city].filter(Boolean).join(' · ') || 'Campus / City'}</p>
          </div>
          <p className="text-sm">{form.headline || 'Your headline appears here.'}</p>
          <div className="flex flex-wrap gap-1.5">
            {form.roles.map((r) => (
              <span key={r} className="rounded-full bg-[#f1efff] text-[#4f46e5] px-2.5 py-0.5 text-xs font-bold">{r}</span>
            ))}
          </div>
          <p className="text-xs text-[#636178]">
            Top skills: {form.skills.slice(0, 4).map((s) => `${s.name} (${s.level}/5)`).join(', ') || 'None yet'}
          </p>
          <p className="text-xs text-[#636178]">
            Contact links stay private until you mutually match.
          </p>
        </aside>
      </div>
    </div>
  );
}
