import express from 'express';
import cors from 'cors';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { MongoClient, ObjectId } from 'mongodb';
import { healthCheck, paydownPlan, nextReportingDate } from './rules.js';

const { MONGODB_URI, JWT_SECRET, WEB_ORIGIN } = process.env;
if (!MONGODB_URI || !JWT_SECRET) throw new Error('Set MONGODB_URI and JWT_SECRET in .env');
const client = new MongoClient(MONGODB_URI);
await client.connect();
const db = client.db('rateready');
const users = db.collection('users'), accountsDb = db.collection('accounts'), doneDb = db.collection('done_actions');
await users.createIndex({ email: 1 }, { unique: true });
await accountsDb.createIndex({ userId: 1 });
await doneDb.createIndex({ userId: 1, key: 1 }, { unique: true });

const app = express();
app.use(cors({ origin: WEB_ORIGIN }), express.json());
const wrap = fn => (req, res, next) => fn(req, res).catch(next);
const fail = (res, code, error) => res.status(code).json({ error });
const token = id => ({ token: jwt.sign({ id }, JWT_SECRET, { expiresIn: '1d' }) });

app.post('/auth/:mode', wrap(async (req, res) => {
  const { email, password } = req.body;
  if (typeof email !== 'string' || typeof password !== 'string' || !email.includes('@') || password.length < 8)
    return fail(res, 400, 'Enter a valid email and a password of 8 or more characters.');
  const mail = email.trim().toLowerCase();
  if (req.params.mode === 'signup') {
    try {
      const r = await users.insertOne({ email: mail, passwordHash: await bcrypt.hash(password, 10) });
      return res.json(token(String(r.insertedId)));
    } catch (e) {
      if (e.code === 11000) return fail(res, 409, 'That email already has an account. Log in instead.');
      throw e;
    }
  }
  const user = await users.findOne({ email: mail });
  if (!user || !await bcrypt.compare(password, user.passwordHash)) return fail(res, 401, 'Wrong email or password.');
  res.json(token(String(user._id)));
}));

app.use((req, res, next) => {
  try { req.userId = jwt.verify(req.headers.authorization?.split(' ')[1], JWT_SECRET).id; next(); }
  catch { fail(res, 401, 'Please log in again.'); }
});
const accountsOf = async userId => (await accountsDb.find({ userId }).sort({ _id: 1 }).toArray())
  .map(({ _id, ...a }) => ({ ...a, id: String(_id) }));
const money = v => Number.isInteger(v) && v >= 0 && v <= 100000000;

app.get('/health-check', wrap(async (req, res) => {
  const accounts = await accountsOf(req.userId);
  const done = (await doneDb.find({ userId: req.userId }).toArray()).map(r => r.key);
  const result = healthCheck(accounts);
  result.actions = result.actions.map(a => ({ ...a, done: done.includes(a.key) }));
  const scores = await db.collection('scores').find({ userId: req.userId }).sort({ _id: -1 }).limit(12).toArray();
  res.json({ ...result, accounts, reportingDate: nextReportingDate(),
    scores: scores.reverse().map(x => ({ score: x.score, date: x.date })) });
}));
app.post('/accounts', wrap(async (req, res) => {
  const { type, name, credit_limit = 0, balance = 0, overdue = 0 } = req.body;
  if (!['card', 'loan'].includes(type) || typeof name !== 'string' || !name.trim() ||
      ![credit_limit, balance, overdue].every(money) || (type === 'card' && !credit_limit))
    return fail(res, 400, 'Add a name and whole rupee amounts. Cards need a limit.');
  await accountsDb.insertOne({ userId: req.userId, type, name: name.trim(), credit_limit, balance, overdue });
  res.status(201).json({ ok: true });
}));
app.delete('/accounts/:id', wrap(async (req, res) => {
  if (ObjectId.isValid(req.params.id))
    await accountsDb.deleteOne({ _id: new ObjectId(req.params.id), userId: req.userId });
  res.json({ ok: true });
}));
app.patch('/actions/:key', wrap(async (req, res) => {
  const item = { userId: req.userId, key: req.params.key };
  await doneDb.updateOne(item, { $setOnInsert: item }, { upsert: true });
  res.json({ ok: true });
}));
app.post('/scores', wrap(async (req, res) => {
  const { score } = req.body;
  if (!Number.isInteger(score) || score < 300 || score > 900) return fail(res, 400, 'Enter a score from 300 to 900.');
  await db.collection('scores').insertOne({ userId: req.userId, score, date: new Date() });
  res.status(201).json({ ok: true });
}));
app.post('/paydown-plan', wrap(async (req, res) => {
  if (!money(req.body.spare)) return fail(res, 400, 'Enter a whole rupee amount.');
  res.json(paydownPlan(await accountsOf(req.userId), req.body.spare));
}));
app.use((err, req, res, next) => { console.error(err); fail(res, 500, 'Something went wrong. Try again.'); });
app.listen(4000, () => console.log('API on http://localhost:4000'));