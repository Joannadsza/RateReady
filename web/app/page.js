'use client';
import { useState } from 'react';
const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
const rupees = n => '₹' + Math.round(n).toLocaleString('en-IN');
const emi = (p, rate, years) => { const r = rate / 1200, n = years * 12; return p * r / (1 - (1 + r) ** -n); };

export default function Home() {
  const [token, setToken] = useState('');
  const [data, setData] = useState(null);
  const [plan, setPlan] = useState(null);
  const [error, setError] = useState('');
  const [type, setType] = useState('card');
  const [tab, setTab] = useState('Overview');
  const [extra, setExtra] = useState(0);
  const [loan, setLoan] = useState({ lakh: 50, years: 20, now: 9, next: 8.5 });

  async function call(path, method = 'GET', body, t = token) {
    setError('');
    try {
      const res = await fetch(API + path, { method, body: body && JSON.stringify(body),
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}` } });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      return json;
    } catch (e) { setError(e.message); return null; }
  }
  const load = async t => { const d = await call('/health-check', 'GET', undefined, t); if (d) setData(d); };
  const form = e => { e.preventDefault(); return Object.fromEntries(new FormData(e.target)); };

  async function auth(e) {
    const mode = e.nativeEvent.submitter.value;
    const r = await call(`/auth/${mode}`, 'POST', form(e));
    if (r) { setToken(r.token); load(r.token); }
  }
  async function add(e) {
    const f = form(e), el = e.target;
    const ok = await call('/accounts', 'POST', { type, name: f.name, credit_limit: Number(f.limit || 0),
      balance: Number(f.balance || 0), overdue: Number(f.overdue || 0) });
    if (ok) { el.reset(); setPlan(null); load(token); }
  }

  if (!data) return <main className="login"><h1>RateReady</h1><p>Find your next credit step.</p>
    <form onSubmit={auth} className="card">
      <input name="email" type="email" placeholder="Email" required />
      <input name="password" type="password" placeholder="Password (8+ characters)" minLength={8} required />
      <button value="login">Log in</button><button value="signup">Sign up</button>
      <p role="alert">{error}</p>
    </form></main>;

  const cards = data.accounts.filter(a => a.type === 'card');
  const sum = (list, k) => list.reduce((t, a) => t + a[k], 0);
  const limit = sum(cards, 'credit_limit'), used = sum(cards, 'balance');
  const owed = sum(data.accounts, 'balance'), overdue = sum(data.accounts, 'overdue');
  const done = data.actions.filter(a => a.done).length;
  const latest = data.scores.at(-1)?.score;
  const after = limit ? Math.round(Math.max(0, used - extra) / limit * 100) : 0;
  const saving = (emi(loan.lakh * 1e5, loan.now, loan.years) - emi(loan.lakh * 1e5, loan.next, loan.years)) * loan.years * 12;
  const colors = ['#8b7bff', '#35d6a4', '#ffb648', '#ff6b7d', '#4fb8ff'];
  let start = 0;
  const slices = data.accounts.map((a, i) => { const from = start; start += owed ? a.balance / owed * 100 : 0; return `${colors[i % 5]} ${from}% ${start}%`; }).join(',');
  const donut = (bg, label) => <div className="donut" style={{ background: `conic-gradient(${bg})` }}><span>{label}</span></div>;

  return <div className="shell">
    <nav><strong>RateReady</strong>{['Overview', 'Accounts', 'Planner', 'Loan savings'].map(t =>
      <button key={t} aria-current={tab === t} onClick={() => setTab(t)}>{t}</button>)}
      <button onClick={() => { setToken(''); setData(null); setPlan(null); }}>Log out</button></nav>
    <main><h1>{tab}</h1><p role="alert">{error}</p>

    {tab === 'Overview' && <div className="grid">
      <section className="card wide"><h2>Your score</h2>
        <div className="big">{latest ?? 'Not added'}</div>
        {latest && <div className="band"><i style={{ left: `${(latest - 300) / 6}%` }} /></div>}
        {data.scores.length > 1 && <svg viewBox="0 0 300 80" role="img" aria-label="Score history">
          <polyline fill="none" stroke="#35d6a4" strokeWidth="3" points={data.scores.map((x, i) => `${i / (data.scores.length - 1) * 300},${80 - (x.score - 300) / 600 * 80}`).join(' ')} /></svg>}
        <form onSubmit={async e => { const f = form(e), el = e.target; if (await call('/scores', 'POST', { score: Number(f.score) })) { el.reset(); load(token); } }}>
          <input name="score" type="number" min="300" max="900" placeholder="Score from your report" required /><button>Save score</button></form>
      </section>
      <section className="card"><h2>Card limit used</h2>
        {data.usage === null ? <p>Add a card to see this.</p> : donut(`${data.usage > 30 ? '#ff6b7d' : '#35d6a4'} ${data.usage}%, var(--line) 0`, `${data.usage}%`)}
        <p>Aim for under 30%.</p></section>
      <section className="card"><h2>Where you owe</h2>
        {owed ? <>{donut(slices, rupees(owed))}{data.accounts.map((a, i) => <p key={a.id} style={{ color: colors[i % 5] }}>{a.name}: {rupees(a.balance)}</p>)}</> : <p>Nothing owed yet.</p>}</section>
      <section className="card"><h2>Overdue</h2><div className="big" style={{ color: overdue ? '#ff6b7d' : '#35d6a4' }}>{rupees(overdue)}</div>
        <p>Next reporting date: {data.reportingDate}</p></section>
      <section className="card wide"><h2>{data.hasHistory ? 'Your next steps' : 'Build your first score'}</h2>
        <progress max={data.actions.length} value={done} /><p>{done} of {data.actions.length} done</p>
        {data.actions.map(a => <p key={a.key} className="row"><span>{a.text}</span>{a.done ? <b>Done</b> :
          <button onClick={async () => { await call(`/actions/${a.key}`, 'PATCH'); load(token); }}>Mark done</button>}</p>)}</section>
    </div>}

    {tab === 'Accounts' && <div className="grid">
      {data.accounts.map(a => <section className="card" key={a.id}><h2>{a.name}</h2><div className="big">{rupees(a.balance)}</div>
        {a.type === 'card' && <><meter min="0" max="100" high="30" optimum="0" value={a.balance / a.credit_limit * 100} /><p>of {rupees(a.credit_limit)} limit</p></>}
        {a.overdue > 0 && <p style={{ color: '#ff6b7d' }}>{rupees(a.overdue)} overdue</p>}
        <button onClick={async () => { await call(`/accounts/${a.id}`, 'DELETE'); setPlan(null); load(token); }}>Remove</button></section>)}
      <section className="card wide"><h2>Add a card or loan</h2><form onSubmit={add}>
        <select value={type} onChange={e => setType(e.target.value)}><option value="card">Card</option><option value="loan">Loan</option></select>
        <input name="name" placeholder="Name, e.g. HDFC card" required />
        {type === 'card' && <input name="limit" type="number" min="1" placeholder="Card limit" required />}
        <input name="balance" type="number" min="0" placeholder="Amount owed" required />
        <input name="overdue" type="number" min="0" placeholder="Overdue amount" />
        <button>Add account</button></form></section>
    </div>}

    {tab === 'Planner' && <div className="grid">
      <section className="card wide"><h2>Spare money planner</h2>
        <form onSubmit={async e => { const f = form(e); const r = await call('/paydown-plan', 'POST', { spare: Number(f.spare) }); if (r) setPlan(r); }}>
          <input name="spare" type="number" min="0" placeholder="Money you can spare" required /><button>Make plan</button></form>
        {plan && <>{plan.plan.map((p, i) => <p key={i} className="row"><span>{p.name} ({p.why})</span><b>{rupees(p.amount)}</b></p>)}<p>Left over: {rupees(plan.leftover)}</p></>}</section>
      <section className="card wide"><h2>What if you pay down your cards?</h2>
        <input type="range" min="0" max={used} step="500" value={Math.min(extra, used)} onChange={e => setExtra(Number(e.target.value))} aria-label="Amount to pay" />
        <p>Pay {rupees(Math.min(extra, used))} and card usage goes from {data.usage ?? 0}% to <b>{after}%</b>.</p></section>
    </div>}

    {tab === 'Loan savings' && <section className="card">
      <h2>What a lower rate is worth</h2>
      {[['lakh', 'Loan in lakh', 5, 200, 5], ['years', 'Years', 5, 30, 1], ['now', 'Current rate %', 7, 14, 0.1], ['next', 'New rate %', 7, 14, 0.1]].map(([k, label, min, max, step]) =>
        <label key={k}>{label}: {loan[k]}<input type="range" min={min} max={max} step={step} value={loan[k]} onChange={e => setLoan({ ...loan, [k]: Number(e.target.value) })} /></label>)}
      <div className="big">{rupees(saving)}</div><p>Estimated difference in total payments. Lenders decide the rate, and switching has fees.</p></section>}
    </main></div>;
}