import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../lib/api.js";
import LoadingState from "../components/LoadingState.jsx";
import ErrorMessage from "../components/ErrorMessage.jsx";

const roles = ["FRONTEND","BACKEND","FULLSTACK","ML","DESIGN","MOBILE","DEVOPS","PITCH/PM"];
const slots = ["WEEKDAY_MORNING","WEEKDAY_EVE","WEEKEND_DAY","WEEKEND_EVE"];
const initialForm = {
  headline:"", roles:[], interests:"", availability:[], experienceLevel:1,
  college:"", city:"", whatToBuild:"", skills:[],
  links:{ github:"", linkedin:"", portfolio:"" }
};

export default function ProfileFormPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [step,setStep] = useState(0);
  const [form,setForm] = useState(initialForm);
  const [error,setError] = useState("");

  const profileQuery = useQuery({
    queryKey:["profile","me"],
    queryFn:async () => (await api.get("/profile/me")).data.data.profile
  });
  const skillsQuery = useQuery({
    queryKey:["skills"],
    queryFn:async () => (await api.get("/skills")).data.data.items
  });

  useEffect(() => {
    const profile = profileQuery.data;
    if (!profile) return;
    setForm({
      headline:profile.headline || "",
      roles:profile.roles || [],
      interests:(profile.interests || []).join(", "),
      availability:profile.availability || [],
      experienceLevel:profile.experienceLevel || 1,
      college:profile.college || "",
      city:profile.city || "",
      whatToBuild:profile.whatToBuild || "",
      links:profile.links || { github:"", linkedin:"", portfolio:"" },
      skills:(profile.skills || []).map((item) => ({
        skillId:item.skillId?._id || item.skillId,
        level:item.level
      }))
    });
  },[profileQuery.data]);

  const update = (event) => setForm((current) => ({
    ...current,
    [event.target.name]:event.target.name === "experienceLevel" ? Number(event.target.value) : event.target.value
  }));
  const updateLink = (event) => setForm((current) => ({
    ...current,
    links:{ ...current.links, [event.target.name]:event.target.value }
  }));
  const toggleValue = (field,value) => setForm((current) => ({
    ...current,
    [field]:current[field].includes(value) ? current[field].filter((item) => item !== value) : [...current[field],value]
  }));
  const toggleSkill = (skillId) => setForm((current) => ({
    ...current,
    skills:current.skills.some((item) => item.skillId === skillId)
      ? current.skills.filter((item) => item.skillId !== skillId)
      : [...current.skills,{skillId,level:3}]
  }));
  const setSkillLevel = (skillId,level) => setForm((current) => ({
    ...current,
    skills:current.skills.map((item) => item.skillId === skillId ? {...item,level:Number(level)} : item)
  }));

  const photoUpload = useMutation({
    mutationFn:async (file) => {
      const data = new FormData();
      data.append("photo",file);
      return (await api.post("/profile/photo",data,{headers:{"Content-Type":"multipart/form-data"}})).data.data;
    },
    onSuccess:() => queryClient.invalidateQueries({queryKey:["profile","me"]}),
    onError:(err) => setError(err.message)
  });

  const saveProfile = useMutation({
    mutationFn:async () => {
      const payload = {
        ...form,
        interests:form.interests.split(",").map((item) => item.trim()).filter(Boolean)
      };
      return (await api.put("/profile/me",payload)).data.data.profile;
    },
    onSuccess:async () => {
      await queryClient.invalidateQueries({queryKey:["profile"]});
      navigate("/profile");
    },
    onError:(err) => setError(err.message)
  });

  if (profileQuery.isLoading || skillsQuery.isLoading) return <main className="mx-auto max-w-3xl p-6"><LoadingState label="Loading your profile…" /></main>;
  if (profileQuery.error || skillsQuery.error) return <main className="mx-auto max-w-3xl p-6"><ErrorMessage message={profileQuery.error?.message || skillsQuery.error?.message} /></main>;

  const profile = profileQuery.data;
  const stepNames = ["About you","Skills and roles","Build preferences"];
  return <main className="min-h-screen bg-canvas px-4 py-10">
    <div className="mx-auto max-w-3xl">
      <header className="mb-8 flex items-center justify-between"><Link to="/" className="text-2xl font-black">Team<span className="text-coral">Up</span></Link><Link to="/events" className="font-semibold text-indigo">Hackathons</Link></header>
      <section className="rounded-3xl bg-white p-6 shadow-sm sm:p-9">
        <p className="text-sm font-bold uppercase tracking-wide text-indigo">Builder onboarding</p>
        <h1 className="mt-2 text-3xl font-black">{profile?.completeness ? "Update your profile" : "Build your TeamUp profile"}</h1>
        <div className="mt-6 grid grid-cols-3 gap-2">{stepNames.map((name,index) => <button type="button" key={name} onClick={() => setStep(index)} className={`rounded-xl px-2 py-3 text-xs font-bold sm:text-sm ${step === index ? "bg-indigo text-white" : "bg-slate-100 text-slate-500"}`}><span className="block">{index+1}</span>{name}</button>)}</div>
        <div className="mt-5"><div className="mb-2 flex justify-between text-sm"><span className="font-semibold text-slate-600">Profile completeness</span><strong>{profile?.completeness || 0}%</strong></div><div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-coral" style={{width:`${profile?.completeness || 0}%`}} /></div></div>
        <div className="mt-5"><ErrorMessage message={error} /></div>
        <form onSubmit={(event) => {event.preventDefault(); setError(""); saveProfile.mutate();}} className="mt-6 space-y-6">
          {step === 0 && <>
            <div className="rounded-2xl border border-slate-200 p-4">
              <label className="block text-sm font-semibold">Profile photo (JPG, PNG or WebP, maximum 5 MB)
                <input type="file" accept="image/jpeg,image/png,image/webp" disabled={photoUpload.isPending} onChange={(event) => {const file=event.target.files?.[0];if(file)photoUpload.mutate(file);event.target.value="";}} className="mt-2 block w-full text-sm text-slate-600" />
              </label>
              {profile?.photoUrl && <img src={profile.photoUrl} alt="Current profile" className="mt-3 h-20 w-20 rounded-full object-cover" />}
              {photoUpload.isPending && <p className="mt-2 text-sm text-slate-500">Uploading photo…</p>}
              <div className="mt-2"><ErrorMessage message={photoUpload.error?.message} /></div>
            </div>
            <label className="block text-sm font-semibold">Headline<input name="headline" maxLength="140" value={form.headline} onChange={update} placeholder="e.g. Backend developer building useful products" className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3" /></label>
            <div className="grid gap-4 sm:grid-cols-2"><label className="block text-sm font-semibold">College<input name="college" value={form.college} onChange={update} className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3" /></label><label className="block text-sm font-semibold">City<input name="city" value={form.city} onChange={update} className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3" /></label></div>
            <label className="block text-sm font-semibold">Experience level<select name="experienceLevel" value={form.experienceLevel} onChange={update} className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3">{[1,2,3,4].map((n) => <option key={n} value={n}>Level {n}</option>)}</select></label>
            <fieldset className="rounded-2xl border border-slate-200 p-4">
              <legend className="px-1 text-sm font-semibold">Your links</legend>
              <p className="mb-3 text-xs text-slate-500">These links are private and are not shown on your public profile until the matching module confirms a mutual match.</p>
              <div className="space-y-3">
                <label className="block text-sm font-medium">GitHub<input name="github" type="url" value={form.links.github} onChange={updateLink} placeholder="https://github.com/username" className="mt-1 w-full rounded-xl border border-slate-200 px-4 py-3" /></label>
                <label className="block text-sm font-medium">LinkedIn<input name="linkedin" type="url" value={form.links.linkedin} onChange={updateLink} placeholder="https://linkedin.com/in/username" className="mt-1 w-full rounded-xl border border-slate-200 px-4 py-3" /></label>
                <label className="block text-sm font-medium">Portfolio<input name="portfolio" type="url" value={form.links.portfolio} onChange={updateLink} placeholder="https://yourportfolio.example" className="mt-1 w-full rounded-xl border border-slate-200 px-4 py-3" /></label>
              </div>
            </fieldset>
          </>}
          {step === 1 && <>
            <fieldset><legend className="text-sm font-semibold">Choose your skills and proficiency level</legend><div className="mt-3 grid gap-3 sm:grid-cols-2">{skillsQuery.data?.map((skill) => {
              const selected = form.skills.find((item) => item.skillId === skill._id);
              return <div key={skill._id} className="rounded-xl border border-slate-200 p-3"><label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" checked={Boolean(selected)} onChange={() => toggleSkill(skill._id)} />{skill.name}<span className="ml-auto text-xs text-slate-400">{skill.category}</span></label>{selected && <label className="mt-3 flex items-center gap-3 text-xs text-slate-500">Level <select value={selected.level} onChange={(event) => setSkillLevel(skill._id,event.target.value)} className="rounded-lg border border-slate-200 px-2 py-1">{[1,2,3,4,5].map((n) => <option key={n} value={n}>{n}/5</option>)}</select></label>}</div>;
            })}</div></fieldset>
            <fieldset><legend className="text-sm font-semibold">Builder roles</legend><div className="mt-3 flex flex-wrap gap-2">{roles.map((role) => <label key={role} className={`cursor-pointer rounded-full border px-3 py-2 text-sm ${form.roles.includes(role) ? "border-indigo bg-indigo/10 text-indigo" : "border-slate-200"}`}><input type="checkbox" className="sr-only" checked={form.roles.includes(role)} onChange={() => toggleValue("roles",role)} />{role}</label>)}</div></fieldset>
          </>}
          {step === 2 && <>
            <div className="rounded-2xl border border-indigo/20 bg-indigo/5 p-5">
              <p className="text-xs font-black uppercase tracking-wide text-indigo">Live profile preview</p>
              <div className="mt-3 flex items-center gap-3">
                <div className="grid h-12 w-12 place-items-center overflow-hidden rounded-full bg-white text-lg font-black text-indigo">
                  {profile?.photoUrl ? <img src={profile.photoUrl} alt="" className="h-full w-full object-cover" /> : profile?.name?.slice(0,1)}
                </div>
                <div><h2 className="font-black">{profile?.name}</h2><p className="text-sm text-slate-600">{form.headline || "Your headline will appear here"}</p></div>
              </div>
              <p className="mt-4 text-xs font-bold text-slate-500">ROLES</p>
              <p className="mt-1 text-sm text-slate-700">{form.roles.join(" · ") || "Select the roles you can play"}</p>
              <p className="mt-3 text-xs font-bold text-slate-500">SKILLS</p>
              <div className="mt-1 flex flex-wrap gap-2">{form.skills.map((item) => <span key={item.skillId} className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-slate-700">{skillsQuery.data?.find((skill) => skill._id === item.skillId)?.name || "Skill"} · {item.level}/5</span>)}</div>
              <p className="mt-3 text-xs font-bold text-slate-500">INTERESTS AND AVAILABILITY</p>
              <p className="mt-1 text-sm text-slate-700">{form.interests || "Your interests"} · {form.availability.join(", ") || "Your availability"}</p>
              <p className="mt-3 text-xs font-bold text-slate-500">WHAT I WANT TO BUILD</p>
              <p className="mt-1 text-sm text-slate-700">{form.whatToBuild || "Your build goal will appear here"}</p>
            </div>
            <label className="block text-sm font-semibold">Interests (comma separated)<input name="interests" value={form.interests} onChange={update} placeholder="AI, EdTech, HealthTech" className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3" /></label>
            <fieldset><legend className="text-sm font-semibold">Availability</legend><div className="mt-3 grid gap-3 sm:grid-cols-2">{slots.map((slot) => <label key={slot} className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-3 text-sm"><input type="checkbox" checked={form.availability.includes(slot)} onChange={() => toggleValue("availability",slot)} />{slot.replaceAll("_"," ").toLowerCase()}</label>)}</div></fieldset>
            <label className="block text-sm font-semibold">What do you want to build?<textarea name="whatToBuild" rows="4" maxLength="500" value={form.whatToBuild} onChange={update} className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3" /></label>
          </>}
          <div className="flex gap-3">
            {step > 0 && <button type="button" onClick={() => setStep((current) => current-1)} className="flex-1 rounded-xl border border-slate-200 py-3.5 font-bold">Back</button>}
            {step < 2
              ? <button type="button" onClick={() => setStep((current) => current+1)} className="flex-1 rounded-xl bg-indigo py-3.5 font-bold text-white">Continue</button>
              : <button disabled={saveProfile.isPending} className="flex-1 rounded-xl bg-coral py-3.5 font-bold text-white disabled:opacity-60">{saveProfile.isPending ? "Saving…" : "Save profile"}</button>}
          </div>
        </form>
      </section>
    </div>
  </main>;
}
