export function healthCheck(accounts) {
  if (!accounts.length) return { hasHistory: false, usage: null, actions: [
    { key: 'fd-card', text: 'Ask your bank for a credit card backed by a fixed deposit.' },
    { key: 'small-spend', text: 'Put one small monthly expense on it, such as a phone recharge.' },
    { key: 'autopay', text: 'Turn on auto-pay for the full bill.' }] };
  const cards = accounts.filter(a => a.type === 'card');
  const limit = cards.reduce((s, c) => s + c.credit_limit, 0);
  const used = cards.reduce((s, c) => s + c.balance, 0);
  const usage = limit ? Math.round(used / limit * 100) : null;
  const actions = [];
  for (const a of accounts) if (a.overdue > 0)
    actions.push({ key: `overdue-${a.id}`, text: `Pay the overdue ₹${a.overdue} on ${a.name} first.` });
  for (const c of cards) {
    const extra = c.balance - Math.floor(c.credit_limit * 0.3);
    if (extra > 0) actions.push({ key: `usage-${c.id}`, text: `Pay ₹${extra} on ${c.name} to get under 30% of its limit.` });
  }
  actions.push({ key: 'no-new', text: 'Avoid applying for several loans or cards close together.' });
  return { hasHistory: true, usage, actions: actions.slice(0, 3) };
}

// Overdue amounts first, then the most heavily used cards, down to 30%.
export function paydownPlan(accounts, spare) {
  let left = spare;
  const plan = [];
  const balance = new Map(accounts.map(a => [a.id, a.balance]));
  const pay = (a, want, why) => {
    const amount = Math.min(left, want);
    if (amount <= 0) return;
    left -= amount;
    balance.set(a.id, balance.get(a.id) - amount);
    plan.push({ name: a.name, amount, why });
  };
  for (const a of accounts) pay(a, a.overdue, 'overdue');
  const cards = accounts.filter(a => a.type === 'card' && a.credit_limit > 0)
    .sort((x, y) => y.balance / y.credit_limit - x.balance / x.credit_limit);
  for (const c of cards) pay(c, balance.get(c.id) - Math.floor(c.credit_limit * 0.3), 'lower card usage');
  return { plan, leftover: left };
}

// Lender reporting dates: 9th, 16th, 23rd and month end.
export function nextReportingDate(today = new Date()) {
  const y = today.getFullYear(), m = today.getMonth(), d = today.getDate();
  const last = new Date(y, m + 1, 0).getDate();
  const day = [9, 16, 23, last].find(x => x > d);
  const date = day ? new Date(y, m, day) : new Date(y, m + 1, 9);
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'long' });
}
