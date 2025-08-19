<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Simple HTML Page</title>
De La Salle G12 Fantasy League — Email Authentication + No GK
File: src/App.jsx (single-file React app)

Features added/changed from the previous app:
- Email/password sign-up & sign-in using Firebase Authentication (modular v9).
  - If you don't provide Firebase config, the app falls back to a simple localStorage "soft auth" (not recommended for production).
- GK position removed everywhere. Squad composition changed to 15 players split as:
  - DEF: 6
  - MID: 6
  - FWD: 3
- All pages require sign-in (protected). After sign-in, users can build squads, set lineups, and view points.

How to run:
1) Create a React app (Vite recommended).
2) Install dependencies:
   npm install firebase
3) Place this file at src/App.jsx and add basic styles (Tailwind optional).
4) Add your Firebase config to the FIREBASE_CONFIG constant below.

IMPORTANT: If you want a shared, server-backed leaderboard, connect the app to a Firestore/Realtime DB. This example only uses Firebase Auth for sign-in and keeps league state in Firestore-like localStorage for simplicity.
*/

import React, { useEffect, useState } from 'react';

// --- FIREBASE SETUP ---
// Replace with your Firebase config (or leave null to use local fallback soft-auth)
const FIREBASE_CONFIG = null; /*
Example:
const FIREBASE_CONFIG = {
  apiKey: "YOUR_API_KEY",
  authDomain: "your-app.firebaseapp.com",
  projectId: "your-app",
  appId: "1:...:web:...",
};
*/

let firebaseApp = null;
let firebaseAuth = null;
import('firebase/app').then(({ initializeApp }) => {
  if (FIREBASE_CONFIG) {
    firebaseApp = initializeApp(FIREBASE_CONFIG);
    import('firebase/auth').then(({ getAuth }) => {
      firebaseAuth = getAuth(firebaseApp);
    });
  }
});

// --- Constants (NO GK) ---
const DEFAULT_BUDGET = 100;
const POSITION_LIMITS = { DEF: 6, MID: 6, FWD: 3 }; // total 15
const FORMATIONS = [
  { code: '4-4-2', DEF: 4, MID: 4, FWD: 2 },
  { code: '4-3-3', DEF: 4, MID: 3, FWD: 3 },
  { code: '3-5-2', DEF: 3, MID: 5, FWD: 2 },
  { code: '3-4-3', DEF: 3, MID: 4, FWD: 3 }
];

function uid(){ return Math.random().toString(36).slice(2,10); }
function save(k,v){ localStorage.setItem(k, JSON.stringify(v)); }
function load(k,f){ try{ const v = localStorage.getItem(k); return v? JSON.parse(v) : f; }catch{return f;} }

// Minimal sample player pool (no GK entries)
const SAMPLE = [
  ['Gedion Wendemagegn','DEF',7.5],
  ['Million Seleshi','MID',9.5],
  ['Muse Million','FWD',10.5],
  ['Gelan Tadesse','DEF',9.5],
  ['Tanegeta Teshome','MID',10.5],
  ['Nathnael Bekure','MID',10.5],
  ['Nathnael Sisay','MID',10.5],
  ['Yishak Kassahun','DEF',9.5],
  ['Robsen Teklu','DEF',9.5],
  ['Semir Yussuf','FWD',8.5],
  ['Kirubel Melesse','MID',9.5],
  ['Fiker Shibru','DEF',7.5],
  ['Samuel Gemechu','FWD',8.5],
  ['Alazar Belachew','DEF',7.5],
  ['Amanuel Yared','MID',7.5],
].map(([n,p,pr])=>({ id: uid(), name:n, pos:p, price:pr }));

// --- Simple scoring (same as before) ---
function scoreForPlayer(pos, stats){
  const { mins=0, goals=0, assists=0, cs=false, penSave=0, penMiss=0, yc=0, rc=0, og=0 } = stats||{};
  let pts = 0; if(mins>=60) pts+=2; else if(mins>0) pts+=1; const gp = pos==='FWD'?4: pos==='MID'?5:6; pts+=goals*gp; pts+=assists*3; if((pos==='DEF')&&cs&&mins>=60) pts+=4; pts+=penSave*5; pts-=penMiss*2; pts-=yc; pts-=rc*3; pts-=og*2; return pts;
}

// --- Auth Helper (Firebase or local fallback) ---
async function signUpEmail(email,password){
  if(firebaseAuth){
    const { createUserWithEmailAndPassword } = await import('firebase/auth');
    return createUserWithEmailAndPassword(firebaseAuth, email, password);
  }
  // local fallback: store in localStorage (not secure!)
  const users = load('dls_users', {});
  if(users[email]) throw new Error('User already exists (local fallback)');
  users[email] = { password, id: uid() };
  save('dls_users', users);
  return { user: { email, uid: users[email].id } };
}
async function signInEmail(email,password){
  if(firebaseAuth){
    const { signInWithEmailAndPassword } = await import('firebase/auth');
    return signInWithEmailAndPassword(firebaseAuth, email, password);
  }
  const users = load('dls_users', {});
  if(!users[email] || users[email].password !== password) throw new Error('Invalid credentials (local fallback)');
  return { user: { email, uid: users[email].id } };
}

// --- App ---
export default function App(){
  const [authUser, setAuthUser] = useState(load('dls_auth_user', null));
  const [players, setPlayers] = useState(()=> load('dls_players', SAMPLE));
  const [teams, setTeams] = useState(()=> load('dls_teams', [ { id: uid(), name: 'Team A', squad: [], starters: [], captain: null, vice: null, history: [] } ]));
  const [budget,setBudget] = useState(()=> load('dls_budget', DEFAULT_BUDGET));
  const [activeTeamId, setActiveTeamId] = useState(()=> load('dls_active', teams[0]?.id));
  const [gw, setGw] = useState(()=> load('dls_gw', 1));

  useEffect(()=> save('dls_players', players), [players]);
  useEffect(()=> save('dls_teams', teams), [teams]);
  useEffect(()=> save('dls_budget', budget), [budget]);
  useEffect(()=> save('dls_active', activeTeamId), [activeTeamId]);
  useEffect(()=> save('dls_gw', gw), [gw]);
  useEffect(()=> save('dls_auth_user', authUser), [authUser]);

  // Auth state listener for Firebase (if configured)
  useEffect(()=>{
    if(!FIREBASE_CONFIG) return;
    let unsub = null;
    (async ()=>{
      const { getAuth, onAuthStateChanged } = await import('firebase/auth');
      const a = getAuth();
      unsub = onAuthStateChanged(a, (u)=>{ if(u) setAuthUser({ email: u.email, uid: u.uid }); else setAuthUser(null); });
    })();
    return ()=> unsub && unsub();
  },[]);

  if(!authUser) return <AuthScreen onSigned={(u)=> setAuthUser(u)} />;

  const activeTeam = teams.find(t=>t.id===activeTeamId) || teams[0];
  function saveTeam(next){ setTeams(teams.map(t=> t.id===next.id? next : t)); }

  return (
    <div className="min-h-screen bg-emerald-50 p-4">
      <div className="max-w-6xl mx-auto">
        <header className="flex justify-between items-center mb-4">
          <div>
            <h1 className="text-2xl font-bold">De La Salle G12 Fantasy — No GK</h1>
            <div className="text-sm text-slate-600">Signed in as <b>{authUser.email||authUser.uid}</b></div>
          </div>
          <div className="flex gap-2">
            <button onClick={()=>{ save('dls_auth_user', null); setAuthUser(null); alert('Signed out'); }} className="px-3 py-2 rounded bg-rose-600 text-white">Sign out</button>
          </div>
        </header>

        <div className="grid md:grid-cols-3 gap-3 mb-4">
          <div className="bg-white rounded-xl p-3">
            <div className="text-sm mb-1">Active Team</div>
            <select value={activeTeam?.id} onChange={(e)=> setActiveTeamId(e.target.value)} className="w-full p-2 rounded border">
              {teams.map(t=> <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
            <div className="flex gap-2 mt-2">
              <button onClick={()=> setTeams([...teams, { id: uid(), name: `Team ${String.fromCharCode(65+teams.length)}`, squad: [], starters: [], history: [] }])} className="flex-1 px-3 py-2 rounded bg-emerald-600 text-white">Add Team</button>
              <button onClick={()=> setTeams(teams.filter(t=>t.id!==activeTeam.id))} className="px-3 py-2 rounded bg-rose-600 text-white">Delete</button>
            </div>
          </div>

          <div className="bg-white rounded-xl p-3">
            <div className="text-sm mb-1">Gameweek</div>
            <div className="flex items-center gap-2">
              <button onClick={()=> setGw(Math.max(1, gw-1))} className="px-3 py-2 rounded bg-slate-200">-</button>
              <div className="px-3 py-2 rounded border">GW {gw}</div>
              <button onClick={()=> setGw(gw+1)} className="px-3 py-2 rounded bg-slate-200">+</button>
            </div>
          </div>

          <div className="bg-white rounded-xl p-3">
            <div className="text-sm mb-1">Players</div>
            <div className="flex gap-2">
              <button onClick={()=>{ const txt = prompt('Paste CSV: Name,Position,Price'); if(!txt) return; const rows = txt.split(/\r?\n/).map(r=>r.trim()).filter(Boolean).map(r=>{ const [n,p,pr]=r.split(/,|\t/).map(s=>s.trim()); return { id: uid(), name:n, pos:(p||'').toUpperCase(), price: parseFloat((pr||'').replace(/[^0-9.]/g,''))||0 }; }); setPlayers([...players, ...rows]); }} className="px-3 py-2 rounded bg-blue-600 text-white">Import CSV</button>
              <button onClick={()=> setPlayers(SAMPLE)} className="px-3 py-2 rounded bg-slate-200">Load Sample</button>
              <button onClick={()=> setPlayers([])} className="px-3 py-2 rounded bg-rose-100 text-rose-700">Clear</button>
            </div>
          </div>
        </div>

        {/* Player Catalog */}
        <div className="bg-white rounded-xl p-4 mb-4">
          <h2 className="font-semibold mb-2">Player Catalog (No GK)</h2>
          <div className="grid grid-cols-12 gap-2 font-semibold text-xs text-slate-600 uppercase pb-1">
            <div className="col-span-6">Name</div>
            <div className="col-span-2">Pos</div>
            <div className="col-span-2">Price</div>
            <div className="col-span-2"/>
          </div>
          {players.map(p=> (
            <div key={p.id} className="grid grid-cols-12 gap-2 items-center py-2 border-t">
              <div className="col-span-6">{p.name}</div>
              <div className="col-span-2">{p.pos}</div>
              <div className="col-span-2 font-mono">{p.price.toFixed(1)}</div>
              <div className="col-span-2 text-right"><button onClick={()=>{ if(activeTeam.squad.find(x=>x.id===p.id)) return alert('Already in squad'); const counts = activeTeam.squad.reduce((m,s)=> (m[s.pos]=(m[s.pos]||0)+1, m), {}); if((counts[p.pos]||0) >= POSITION_LIMITS[p.pos]) return alert('Position limit reached'); if(activeTeam.squad.length>=15) return alert('Squad full'); if(activeTeam.squad.reduce((s,x)=>s+x.price,0)+p.price > budget) return alert('Budget exceeded'); saveTeam({...activeTeam, squad:[...activeTeam.squad, p]}); }}>Add</button></div>
            </div>
          ))}
        </div>

        {/* Squad builder */}
        <div className="bg-white rounded-xl p-4 mb-4">
          <h2 className="font-semibold mb-2">Squad Builder — {activeTeam.name}</h2>
          <div className="text-sm mb-2">Pick 15 players: DEF 6 • MID 6 • FWD 3. Budget: <b>{budget}</b></div>
          <div className="grid md:grid-cols-2 gap-3">
            {activeTeam.squad.map(p=> (
              <div key={p.id} className="flex items-center justify-between border rounded px-3 py-2">
                <div>{p.name} <span className="text-slate-500">({p.pos})</span></div>
                <div className="flex items-center gap-2"><div className="font-mono">{p.price.toFixed(1)}</div><button onClick={()=> saveTeam({...activeTeam, squad: activeTeam.squad.filter(x=>x.id!==p.id)})} className="px-2 py-1 rounded bg-rose-600 text-white">Remove</button></div>
              </div>
            ))}
          </div>
        </div>

        {/* Lineup & captain */}
        <div className="bg-white rounded-xl p-4 mb-4">
          <h2 className="font-semibold mb-2">Matchday Lineup</h2>
          <MatchdayEditor team={activeTeam} saveTeam={saveTeam} players={players} />
        </div>

        {/* Gameweek scoring input (admin) simplified */}
        <div className="bg-white rounded-xl p-4 mb-4">
          <h2 className="font-semibold mb-2">Gameweek Scoring (Admin)</h2>
          <GWScorer players={players} teams={teams} setTeams={setTeams} gw={gw} />
        </div>

        {/* Leaderboard */}
        <div className="bg-white rounded-xl p-4 mb-4">
          <h2 className="font-semibold mb-2">Leaderboard</h2>
          <Leaderboard teams={teams} />
        </div>

      </div>
    </div>
  );
}

// --- Auth Screen Component ---
function AuthScreen({ onSigned }){
  const [email,setEmail] = useState('');
  const [pass,setPass] = useState('');
  const [mode,setMode] = useState('signin');

  async function submit(){
    try{
      if(mode==='signup'){
        const res = await signUpEmail(email, pass);
        const user = res.user? { email: res.user.email, uid: res.user.uid } : { email, uid: res.user.uid || res.user?.id };
        onSigned(user);
      } else {
        const res = await signInEmail(email, pass);
        const user = res.user? { email: res.user.email, uid: res.user.uid } : { email, uid: res.user.uid || res.user?.id };
        onSigned(user);
      }
    }catch(e){ alert(e.message || e); }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-b from-sky-100 to-emerald-50 p-4">
      <div className="w-full max-w-md bg-white rounded-xl p-6 shadow">
        <h2 className="text-xl font-semibold mb-2">Sign {mode==='signup'? 'up' : 'in'}</h2>
        <div className="text-sm text-slate-600 mb-4">Use email & password. If Firebase is not configured this uses a local fallback (not secure).</div>
        <input className="w-full p-2 rounded border mb-2" placeholder="Email" value={email} onChange={(e)=>setEmail(e.target.value)} />
        <input type="password" className="w-full p-2 rounded border mb-4" placeholder="Password" value={pass} onChange={(e)=>setPass(e.target.value)} />
        <div className="flex gap-2">
          <button onClick={submit} className="flex-1 px-3 py-2 rounded bg-emerald-600 text-white">{mode==='signup'? 'Create account' : 'Sign in'}</button>
          <button onClick={()=> setMode(mode==='signup'?'signin':'signup')} className="px-3 py-2 rounded bg-slate-200">{mode==='signup'? 'Have account? Sign in' : 'Create account'}</button>
        </div>
      </div>
    </div>
  );
}

// --- Matchday Editor ---
function MatchdayEditor({ team, saveTeam, players }){
  const [formation, setFormation] = useState(FORMATIONS[0]);
  const starters = new Set(team.starters || team.squad.slice(0,11).map(x=>x.id));

  function toggle(id){ const s = new Set(starters); s.has(id)? s.delete(id) : s.add(id); saveTeam({...team, starters: Array.from(s)}); }
  function setC(id){ saveTeam({...team, captain: id}); }
  function setV(id){ saveTeam({...team, vice: id}); }

  const counts = team.squad.reduce((m,p)=>{ if((team.starters||team.squad.slice(0,11).map(x=>x.id)).includes(p.id)) m[p.pos]=(m[p.pos]||0)+1; return m; }, {});
  const valid = (counts['DEF']===formation.DEF) && (counts['MID']===formation.MID) && (counts['FWD']===formation.FWD) && (team.squad.length===15);

  return (
    <div>
      <div className="flex items-center gap-2 mb-2">
        <label>Formation<select value={formation.code} onChange={(e)=> setFormation(FORMATIONS.find(f=>f.code===e.target.value))} className="ml-2 p-2 border rounded">
          {FORMATIONS.map(f=> <option key={f.code} value={f.code}>{f.code}</option>)}
        </select></label>
        <div className={`px-2 py-1 rounded ${valid? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>{valid? 'Valid lineup' : 'Invalid (ensure 15 players & formation matches)'}</div>
      </div>
      <div className="grid md:grid-cols-2 gap-2">
        {team.squad.map(p=>{
          const isStarter = (team.starters||team.squad.slice(0,11).map(x=>x.id)).includes(p.id);
          return (
            <div key={p.id} className={`flex items-center justify-between p-2 border rounded ${isStarter? 'bg-green-50' : 'bg-slate-50'}`}>
              <div>{p.name} <span className="text-slate-500">({p.pos})</span></div>
              <div className="flex gap-2">
                <button onClick={()=> toggle(p.id)} className="px-2 py-1 rounded bg-slate-200">{isStarter? 'Bench':'Start'}</button>
                <button onClick={()=> setC(p.id)} className={`px-2 py-1 rounded ${team.captain===p.id? 'bg-amber-500 text-white':'bg-slate-200'}`}>C</button>
                <button onClick={()=> setV(p.id)} className={`px-2 py-1 rounded ${team.vice===p.id? 'bg-amber-300 text-black':'bg-slate-200'}`}>VC</button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// --- GW Scorer (admin-lite) ---
function GWScorer({ players, teams, setTeams, gw }){
  const [stats, setStats] = useState({});
  function setP(id, field, val){ setStats(s=> ({ ...s, [id]: { ...(s[id]||{}), [field]: val } })); }

  function calculate(){
    const points = {};
    players.forEach(p=> points[p.id] = scoreForPlayer(p.pos, stats[p.id]));
    const next = teams.map(t=>{
      const starters = new Set(t.starters || t.squad.slice(0,11).map(x=>x.id));
      const cap = t.captain || Array.from(starters)[0];
      const vc = t.vice || Array.from(starters)[1] || cap;
      const capPlayed = (stats[cap]?.mins||0) > 0;
      const actualCap = capPlayed ? cap : vc;
      let total = 0;
      t.squad.forEach(p=>{ if(starters.has(p.id)){ let pts = points[p.id]||0; if(p.id===actualCap) pts *= 2; total += pts; } });
      const history = [...(t.history||[])]; history[gw-1] = total; return { ...t, history };
    });
    setTeams(next);
    alert(`GW${gw} calculated`);
  }

  return (
    <div>
      <div className="grid grid-cols-12 gap-2 font-semibold text-xs text-slate-600 uppercase pb-1">
        <div className="col-span-4">Player</div>
        <div className="col-span-1">Pos</div>
        <div className="col-span-1">Min</div>
        <div className="col-span-1">G</div>
        <div className="col-span-1">A</div>
        <div className="col-span-1">CS</div>
        <div className="col-span-1">PSv</div>
        <div className="col-span-1">PM</div>
        <div className="col-span-1">YC</div>
        <div className="col-span-1">RC</div>
        <div className="col-span-1">OG</div>
      </div>
      {players.map(p=> (
        <div key={p.id} className="grid grid-cols-12 gap-2 items-center py-1 border-b text-sm">
          <div className="col-span-4">{p.name}</div>
          <div className="col-span-1">{p.pos}</div>
          <input className="col-span-1 p-1 border rounded" onChange={e=> setP(p.id,'mins', parseInt(e.target.value||0))} />
          <input className="col-span-1 p-1 border rounded" onChange={e=> setP(p.id,'goals', parseInt(e.target.value||0))} />
          <input className="col-span-1 p-1 border rounded" onChange={e=> setP(p.id,'assists', parseInt(e.target.value||0))} />
          <select className="col-span-1 p-1 border rounded" onChange={e=> setP(p.id,'cs', e.target.value==='1')}><option value="0">No</option><option value="1">Yes</option></select>
          <input className="col-span-1 p-1 border rounded" onChange={e=> setP(p.id,'penSave', parseInt(e.target.value||0))} />
          <input className="col-span-1 p-1 border rounded" onChange={e=> setP(p.id,'penMiss', parseInt(e.target.value||0))} />
          <input className="col-span-1 p-1 border rounded" onChange={e=> setP(p.id,'yc', parseInt(e.target.value||0))} />
          <input className="col-span-1 p-1 border rounded" onChange={e=> setP(p.id,'rc', parseInt(e.target.value||0))} />
          <input className="col-span-1 p-1 border rounded" onChange={e=> setP(p.id,'og', parseInt(e.target.value||0))} />
        </div>
      ))}
      <div className="mt-3"><button onClick={calculate} className="px-3 py-2 rounded bg-indigo-600 text-white">Calculate GW</button></div>
    </div>
  );
}

// --- Leaderboard ---
function Leaderboard({ teams }){
  const rows = teams.map(t=>({ name: t.name, total: (t.history||[]).reduce((a,b)=>a+(b||0),0), byGW: (t.history||[]) }));
  rows.sort((a,b)=> b.total - a.total);
  return (
    <div>
      <table className="w-full text-sm">
        <thead><tr className="text-left text-xs text-slate-600"><th className="py-2">Rank</th><th>Team</th><th>Total</th><th>GW</th></tr></thead>
        <tbody>
          {rows.map((r,i)=> (
            <tr key={r.name} className="border-t"><td className="py-2">{i+1}</td><td>{r.name}</td><td className="font-semibold">{r.total}</td><td className="font-mono">{r.byGW.map((x,idx)=>(<span key={idx} className="mr-2">GW{idx+1}:{x||0}</span>))}</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
</body>
</html>
