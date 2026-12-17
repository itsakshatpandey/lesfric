/**
 * Fills the development database with two users and some data. It goes through the real
 * API, so every validation and business rule applies.
 *
 *   pnpm seed            refuses to touch a database that already has data
 *   pnpm seed --reset    wipes the database first
 */
import type { AddressInfo } from 'node:net';
import mongoose from 'mongoose';
import { compose } from '../src/composition-root.js';
import { loadConfig } from '../src/config/env.js';
import { addDays, todayIn } from '../src/shared/time/dates.js';

const out = (line: string) => process.stdout.write(`${line}\n`);

const config = { ...loadConfig(), LOG_LEVEL: 'warn' as const };
if (config.NODE_ENV !== 'development') throw new Error('Seeding only runs in development');

const admin = await mongoose.createConnection(config.MONGO_URL).asPromise();
if (!admin.db) throw new Error('No database connection');
const hasData = (await admin.db.collection('users').countDocuments()) > 0;
if (hasData && !process.argv.includes('--reset')) {
  await admin.close();
  out(`Database "${admin.name}" already has data. Run "pnpm seed --reset" to wipe and reseed it.`);
  process.exit(1);
}
await admin.dropDatabase();
await admin.close();

const { app, shutdown } = await compose(config);
const server = app.listen(0);
await new Promise<void>((resolve) => server.once('listening', resolve));
const base = `http://127.0.0.1:${String((server.address() as AddressInfo).port)}/api/v1`;

async function call(method: string, path: string, body: unknown, token?: string) {
  const res = await fetch(base + path, {
    method,
    headers: {
      'content-type': 'application/json',
      ...(token && { authorization: `Bearer ${token}` }),
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${method} ${path} -> ${String(res.status)} ${await res.text()}`);
  return (await res.json()) as { id: string; accessToken: string };
}

const password = 'password1234';
const timezone = 'Asia/Kolkata';
const today = todayIn(timezone, { now: () => new Date() });
const day = (offset: number) => addDays(today, offset);

async function register(email: string, displayName: string) {
  const { accessToken } = await call('POST', '/users', { email, password, displayName, timezone });
  const commit = '/reflect/commit';
  return {
    goal: async (name: string, parentGoalId?: string, extra: object = {}) =>
      (await call('POST', `${commit}/goals`, { name, parentGoalId, ...extra }, accessToken)).id,
    task: async (goalId: string, body: object) =>
      (await call('POST', `${commit}/goals/${goalId}/tasks`, body, accessToken)).id,
    complete: (taskId: string) =>
      call('PATCH', `${commit}/tasks/${taskId}`, { status: 'completed' }, accessToken),
    done: (taskId: string, date: string) =>
      call('POST', `${commit}/tasks/${taskId}/completions`, { date }, accessToken),
    capture: (method: string, path: string, body: object) =>
      call(method, `/reflect/capture${path}`, body, accessToken),
  };
}

try {
  const alice = await register('alice@dev.local', 'Alice');
  const life = await alice.goal('Life');
  const career = await alice.goal('Career', life, {
    deadline: day(180),
    autoPauseMode: 'on',
    autoPauseAfterDays: 10,
  });
  const swe = await alice.goal('Get a SWE job', career, { deadline: day(120) });
  const dsa = await alice.goal('DSA', swe);
  const design = await alice.goal('System design', swe);
  const health = await alice.goal('Health', life);

  const arrays = await alice.task(dsa, { name: 'Arrays and hashing' });
  const trees = await alice.task(dsa, { name: 'Trees' });
  await alice.task(dsa, { name: 'Graphs', deadline: day(60) });
  await alice.task(design, { name: 'Read about caching' });
  await alice.task(design, { name: 'Design a URL shortener', deadline: day(45) });
  await alice.task(health, { name: 'Book a checkup', deadline: day(14) });
  await alice.complete(arrays);
  await alice.complete(trees);

  const leetcode = await alice.task(dsa, {
    name: 'Daily LeetCode',
    kind: 'recurring',
    recurrence: { type: 'daily' },
    startsOn: day(-30),
  });
  const gym = await alice.task(health, {
    name: 'Gym',
    kind: 'recurring',
    recurrence: { type: 'weekly', daysOfWeek: [1, 3, 5] },
    startsOn: day(-30),
  });
  for (let i = 1; i <= 14; i++) await alice.done(leetcode, day(-i * 2));
  for (let i = 1; i <= 6; i++) await alice.done(gym, day(-i * 4));

  const joy = await alice.capture('POST', '/feeling-types', {
    name: 'Joy',
    color: '#c3a15c',
    tone: 2,
  });
  const anxious = await alice.capture('POST', '/feeling-types', {
    name: 'Anxious',
    color: '#bf7a8a',
    tone: -1,
  });
  const interview = await alice.capture('POST', '/events', {
    description: 'Got the interview call',
  });
  await alice.capture('POST', '/feelings', {
    feelingTypeId: anxious.id,
    note: 'I have not revised system design at all',
    eventIds: [interview.id],
    moment: 'end',
  });
  await alice.capture('POST', '/feelings', { feelingTypeId: joy.id, note: 'They called back!' });
  await alice.capture('POST', '/thoughts', { text: 'I should sleep earlier this week' });
  await alice.capture('PUT', `/plans/${today}`, { text: 'Caching in the morning, gym at 7' });
  await alice.capture('POST', '/progress', { text: 'DP finally clicked', goalIds: [dsa] });

  const bob = await register('bob@dev.local', 'Bob');
  const music = await bob.goal('Learn guitar');
  await bob.task(music, { name: 'Buy strings' });

  out('Seeded:');
  out(`  alice@dev.local / ${password}  (6 goals, 8 tasks, 20 completions)`);
  out(`  bob@dev.local   / ${password}  (1 goal, 1 task)`);
} finally {
  server.close();
  await shutdown();
}
