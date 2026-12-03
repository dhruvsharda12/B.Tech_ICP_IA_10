import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../services/api.js';
import { useSession } from '../../store/session.js';
import { usePublicProfile } from '../../features/profiles/queries.js';
import { useMyTeams, useTeam, useMyInvites, useRespondInvite, useRespondJoinRequest, useLeaveTeam, useTransferCaptain, useUpdateOpenRoles } from '../../features/teams/queries.js';
import { useOrganiserStats, useBroadcastAnnouncement } from '../../features/events/queries.js';

const roles = ['FRONTEND','BACKEND','FULLSTACK','ML','DESIGN','MOBILE','DEVOPS','PITCH/PM'];
function State({ query }) { return query.isLoading ? <p>Loading…</p> : query.isError ? <p className="feedback">{query.error.message}</p> : null; }
function ActionError({ mutation }) { return mutation.isError ? <p className="feedback">{mutation.error.message}</p> : null; }

export function TeamsPage() {
  const q = useMyTeams();
  return <section className="grid gap-4"><h1>My teams</h1><Link to="/events">Find a hackathon to create a team</Link><Link to="/invitations">Invitations</Link><State query={q}/>{q.data?.items.map(t => <Link className="panel p-4" key={t.id} to={'/teams/'+t.id}>{t.name} · {t.members.length}/{t.maxSize} · {t.status}</Link>)}</section>;
}
export function TeamPage() {
  const { id } = useParams();
  const me = useSession(s => s.user);
  const q = useTeam(id), leave = useLeaveTeam(id), transfer = useTransferCaptain(id), update = useUpdateOpenRoles(id), respond = useRespondJoinRequest(id);
  const t = q.data?.team;
  if (!t) return <State query={q}/>;
  const captain = t.captainId === me?.id, member = t.members.some(m => m.userId === me?.id);
  return <section className="grid gap-4"><h1>{t.name}</h1><p>{t.description} · {t.status} · {t.members.length}/{t.maxSize}</p><Link to={'/events/'+t.eventId}>Event</Link>
    <div className="panel p-4 grid gap-2"><h2>Members</h2>{t.members.map(m => <div key={m.userId}>{m.displayName} — {m.role}{m.isCaptain?' (captain)':''}{captain && !m.isCaptain && t.status !== 'LOCKED' && <button className="secondary" disabled={transfer.isPending} onClick={()=>transfer.mutate(m.userId)}>Transfer captain</button>}</div>)}</div>
    <div className="panel p-4"><h2>Open roles</h2>{roles.map(role => <button key={role} className={t.openRoles.includes(role)?'primary':'secondary'} disabled={!captain || update.isPending || t.status==='LOCKED'} onClick={()=>update.mutate(t.openRoles.includes(role)?t.openRoles.filter(r=>r!==role):[...t.openRoles,role])}>{role}</button>)}</div>
    {captain && <div className="panel p-4"><h2>Join requests</h2>{t.requests?.map(req=><div key={req.id}>{req.displayName} — {req.role}{['ACCEPT','DECLINE'].map(action=><button key={action} className="secondary" disabled={respond.isPending} onClick={()=>respond.mutate({requestId:req.id,action})}>{action}</button>)}</div>)}</div>}
    {member && t.status !== 'LOCKED' && <button className="secondary" disabled={leave.isPending} onClick={()=>{if(window.confirm('Leave this team?'))leave.mutate();}}>Leave team</button>}
    {[leave,transfer,update,respond].map((m,i)=><ActionError key={i} mutation={m}/>)}
  </section>;
}
export function InvitationsPage() {
  const q=useMyInvites(), respond=useRespondInvite();
  return <section className="grid gap-4"><h1>Invitations</h1><State query={q}/><ActionError mutation={respond}/>{q.data?.items.map(i=><article className="panel p-4" key={i.id}><h2>{i.teamName}</h2><p>{i.role} · expires {new Date(i.expiresAt).toLocaleString()}</p>{['ACCEPT','DECLINE'].map(action=><button key={action} className="secondary" disabled={respond.isPending} onClick={()=>respond.mutate({inviteId:i.id,action})}>{action}</button>)}</article>)}{q.isSuccess&&!q.data.items.length&&<p>No pending invitations.</p>}</section>;
}
export function OrganiserPage() {
  const {id}=useParams(), q=useOrganiserStats(id), announce=useBroadcastAnnouncement(id);
  const [message,setMessage]=useState(''), [target,setTarget]=useState('ALL'), [error,setError]=useState('');
  async function csv() {
    try {const origin=(import.meta.env.VITE_API_ORIGIN??'').replace(/\/$/,'');const res=await fetch(origin+'/api/v1/org/events/'+id+'/export.csv',{headers:{Authorization:'Bearer '+useSession.getState().accessToken}});if(!res.ok)throw new Error('Export failed');const url=URL.createObjectURL(await res.blob());const a=document.createElement('a');a.href=url;a.download='teams.csv';a.click();URL.revokeObjectURL(url);}catch(e){setError(e.message);}
  }
  if(!q.data)return <State query={q}/>;
  const d=q.data;
  return <section className="grid gap-4"><h1>{d.event.name} — organiser dashboard</h1><div className="grid sm:grid-cols-4 gap-2">{Object.entries(d.kpis).map(([k,v])=><div key={k} className="panel p-4"><strong>{v}</strong><p>{k}</p></div>)}</div><div className="panel p-4"><h2>Role supply / demand</h2>{d.roleDistribution.map(r=><div key={r.role}>{r.role}: {r.supply} / {r.demand}</div>)}</div><div className="panel p-4"><h2>Teams</h2>{d.teams.map(t=><p key={t.id}>{t.name} — {t.memberCount}/{t.maxSize} — {t.status}</p>)}<button className="secondary" onClick={csv}>Export CSV</button>{error&&<p className="feedback">{error}</p>}</div><div className="panel p-4"><h2>Solo builders</h2>{d.soloBuilders.map(u=><p key={u.id}>{u.displayName} — {u.roles.join(', ')}</p>)}</div><form className="panel p-4 grid gap-2" onSubmit={e=>{e.preventDefault();announce.mutate({target,message},{onSuccess:()=>setMessage('')});}}><h2>Announcement</h2><select value={target} onChange={e=>setTarget(e.target.value)}><option value="ALL">Everyone</option><option value="SOLO">Solo builders</option></select><textarea required minLength={3} maxLength={500} value={message} onChange={e=>setMessage(e.target.value)}/><button className="primary" disabled={announce.isPending}>Send</button><ActionError mutation={announce}/>{announce.isSuccess&&<p>Announcement submitted.</p>}</form></section>;
}
export function AdminPage() {
  const me=useSession(s=>s.user), cache=useQueryClient();
  const [page,setPage]=useState(1);
  const users=useQuery({queryKey:['admin','users',page],queryFn:()=>api('/admin/users',{query:{page}}),enabled:me?.role==='ADMIN'});
  const reports=useQuery({queryKey:['admin','reports'],queryFn:()=>api('/admin/reports'),enabled:me?.role==='ADMIN'});
  const change=useMutation({mutationFn:({path,body})=>api(path,{method:'PATCH',body}),onSuccess:()=>cache.invalidateQueries({queryKey:['admin']})});
  if(me?.role!=='ADMIN')return <p>Administrator access required.</p>;
  return <section className="grid gap-4"><h1>Admin dashboard</h1><State query={users}/><State query={reports}/><ActionError mutation={change}/><div className="panel p-4 grid gap-2"><h2>Users and organiser approvals</h2>{users.data?.items.map(u=><div key={u.id}>{u.name||u.displayName} — {u.role} {u.role==='ORGANISER'&&<button className="secondary" disabled={change.isPending} onClick={()=>change.mutate({path:'/admin/users/'+u.id,body:{isApproved:!u.isApproved}})}>{u.isApproved?'Revoke approval':'Approve'}</button>}{u.id!==me.id&&<button className="secondary" disabled={change.isPending} onClick={()=>change.mutate({path:'/admin/users/'+u.id,body:{isBanned:!u.isBanned}})}>{u.isBanned?'Unban':'Ban'}</button>}</div>)}<button disabled={page===1} onClick={()=>setPage(p=>p-1)}>Previous</button><button disabled={page>=(users.data?.totalPages??1)} onClick={()=>setPage(p=>p+1)}>Next</button></div><div className="panel p-4"><h2>Reports</h2>{reports.data?.items.map(r=><div key={r.id}>{r.reported.displayName} — {r.reason} — {r.status}<button className="secondary" disabled={change.isPending} onClick={()=>change.mutate({path:'/admin/reports/'+r.id,body:{status:'RESOLVED'}})}>Resolve</button></div>)}</div></section>;
}
export function PublicProfilePage() {
  const {username}=useParams(), q=usePublicProfile(username), p=q.data?.profile;
  if(!p)return <State query={q}/>;
  return <section className="panel p-5"><h1>{p.displayName||p.name||username}</h1><p>{p.headline}</p><p>{p.roles?.join(', ')}</p><p>{p.wantToBuild}</p>{p.skills?.map((s,i)=><p key={i}>{s.name} — {s.level}/5</p>)}{Object.entries(p.links??{}).filter(([,v])=>typeof v==='string'&&/^https?:\/\//i.test(v)).map(([k,v])=><p key={k}><a href={v} rel="noreferrer" target="_blank">{k}</a></p>)}</section>;
}
