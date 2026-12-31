import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { startServer } from './helpers/server.mjs';
import { registerGym, addStaff, addMember, getMember, daysFromNow } from './helpers/fixtures.mjs';

let api, stop, gym, desk, coach;
const checkIn = (body, token = desk.token) => api.post('/api/attendance/checkin', body, { token });
const visitor = (passes = 5) => addMember(api, gym.token, {
  isVisitor: true, status: 'visitor', passesTotal: passes, passesRemaining: passes, endDate: daysFromNow(30),
  initialPayment: { amount: 10000, method: 'cash' },
});

beforeAll(async () => {
  ({ api, stop } = await startServer());
  gym = await registerGym(api);
  desk = await addStaff(api, gym, { role: 'front_desk' });
  coach = await addStaff(api, gym, { role: 'trainer' });
});
afterAll(() => stop());

describe('checking a member in', () => {
  it('spends one pass for a visitor, and refuses a second check-in within 30 minutes without spending another', async () => {
    const v = await visitor(5);
    const first = await checkIn({ memberId: v.id });
    expect(first.status).toBe(201);
    expect(first.body.kind).toBe('visitor_pass');
    expect(first.body.member.passesRemaining).toBe(4);
    const again = await checkIn({ memberId: v.id });
    expect(again.status).toBe(409);
    expect(again.body.alreadyCheckedIn).toBe(true);
    expect((await getMember(api, gym.token, v.id)).passesRemaining).toBe(4);
  });

  it('spends one pass when the same visitor is checked in twice at the same moment', async () => {
    const v = await visitor(5);
    const results = await Promise.all([checkIn({ memberId: v.id }), checkIn({ memberId: v.id }), checkIn({ memberId: v.id })]);
    expect(results.map(r => r.status).sort()).toEqual([201, 409, 409]);
    expect((await getMember(api, gym.token, v.id)).passesRemaining).toBe(4);
    const visits = (await api.get('/api/attendance', { token: desk.token })).body.filter(a => a.member?.id === v.id);
    expect(visits).toHaveLength(1);
  });

  it('checks a member in by their check-in code', async () => {
    const m = await addMember(api, gym.token, { accessCode: '7351' });
    const res = await checkIn({ accessCode: '7351' });
    expect(res.status).toBe(201);
    expect(res.body.member.id).toBe(m.id);
  });
});

describe('what the attendance list gives away', () => {
  it('never includes a member\'s check-in code', async () => {
    const m = await addMember(api, gym.token, { accessCode: '6248' });
    await checkIn({ memberId: m.id });
    const list = await api.get('/api/attendance', { token: desk.token });
    const visit = list.body.find(a => a.member?.id === m.id);
    expect(visit).toBeTruthy();
    expect(visit.member.accessCode).toBeUndefined();
  });

  it('gives a coach no balances', async () => {
    const m = await addMember(api, gym.token, { balance: 15000 });
    await checkIn({ memberId: m.id });
    const list = await api.get('/api/attendance', { token: coach.token });
    const visit = list.body.find(a => a.member?.id === m.id);
    expect(visit).toBeTruthy();
    expect(visit.member.balance).toBeUndefined();
    expect(visit.balanceAtCheckIn).toBeUndefined();
  });
});

describe('guessing codes at the desk', () => {
  it('stops an account after 10 unknown codes in a row of tries', async () => {
    const guesser = await addStaff(api, gym, { role: 'front_desk' });
    for (let i = 0; i < 10; i++) {
      const res = await checkIn({ accessCode: String(9000 + i) }, guesser.token);
      expect(res.status).toBe(404);
    }
    const locked = await checkIn({ accessCode: '9999' }, guesser.token);
    expect(locked.status).toBe(429);
    // Finding a member by name still works
    const m = await addMember(api, gym.token);
    expect((await checkIn({ memberId: m.id }, guesser.token)).status).toBe(201);
  });
});

describe('the list for one day', () => {
  // A zone whose date today differs from the UTC date, whatever the hour now
  const elsewhere = () => {
    const now = new Date();
    const tz = now.getUTCHours() >= 12 ? -720 : 720;
    const local = new Date(now.getTime() - tz * 60000);
    return { tz, date: local.toISOString().slice(0, 10) };
  };

  it("is the gym's local day when tz is given", async () => {
    const m = await addMember(api, gym.token, { firstName: 'Local', lastName: `Day ${Date.now()}` });
    const made = await checkIn({ memberId: m.id });
    expect(made.status).toBeLessThan(300);
    const { tz, date } = elsewhere();
    const res = await api.get(`/api/attendance?date=${date}&tz=${tz}`, { token: gym.token });
    expect(res.status).toBe(200);
    expect(res.body.some(v => v.memberId === m.id)).toBe(true);
  });

  it('is the UTC day without tz, as before', async () => {
    const m = await addMember(api, gym.token, { firstName: 'Utc', lastName: `Day ${Date.now()}` });
    await checkIn({ memberId: m.id });
    const res = await api.get(`/api/attendance?date=${new Date().toISOString().slice(0, 10)}`, { token: gym.token });
    expect(res.body.some(v => v.memberId === m.id)).toBe(true);
  });
});

// F-052: the refusal wrote the date in the server's own style and time zone
// ("11/3/2026" on Railway); it now writes it in full, on the day it was set
describe('a membership that has not started', () => {
  it('is refused with its start date written in full', async () => {
    const start = daysFromNow(10);
    const m = await addMember(api, gym.token, { startDate: start, endDate: daysFromNow(40) });
    expect((await getMember(api, gym.token, m.id)).status).toBe('pending');
    const res = await checkIn({ memberId: m.id });
    expect(res.status).toBe(403);
    const [y, mo, d] = start.split('-').map(Number);
    const month = new Date(Date.UTC(y, mo - 1, d)).toLocaleDateString('en-GB', { month: 'long', timeZone: 'UTC' });
    expect(res.body.error).toBe(`Membership not started yet (starts ${d} ${month} ${y})`);
  });
});

it('checks in a member by card, confined to their gym and replaceable', async () => {
  const m = await addMember(api, gym.token, { accessCode: '88692', language: 'fr' });
  const login = pin => api.post('/api/members/card/sign-in', { gymCode: gym.gymCode, memberCode: m.memberCode, pin });
  expect((await login('11111')).status).toBe(401);
  const { body } = await login('88692');
  expect(body.language).toBe('fr');
  expect(body.qr).toMatch(/^GEM1[.]/);
  expect(body.accessCode).toBeUndefined();
  const foreign = await registerGym(api);
  expect((await checkIn({ qr: body.qr }, foreign.token)).status).toBe(400);
  const path = '/api/members/' + m.id + '/card/replace';
  expect((await api.post(path, {}, { token: desk.token })).status).toBe(403);
  const replaced = await api.post(path, {}, { token: gym.token });
  expect(replaced.status).toBe(200);
  expect((await checkIn({ qr: body.qr })).status).toBe(400);
  expect((await checkIn({ qr: replaced.body.qr })).body.code).toBe('PIN_REQUIRED');
  expect((await checkIn({ qr: replaced.body.qr, accessCode: '12345' })).status).toBe(400);
  expect((await checkIn({ qr: replaced.body.qr, accessCode: '88692' })).body.member.id).toBe(m.id);
});

it('Other staff can read personal profile sections without gym-wide calendar access', async () => {
  const person = await addStaff(api, gym, { role: 'other' });
  const auth = { token: person.token };
  for (const path of ['tasks?mine=true', 'calendar?mine=true', 'payroll/staff/' + person.id, 'timecards?staffId=' + person.id, 'pay-adjustments/staff/' + person.id]) {
    expect((await api.get('/api/' + path, auth)).status, path).toBe(200);
  }
  expect((await api.get('/api/calendar', auth)).status).toBe(403);
});

it('a password change invalidates both active sessions immediately', async () => {
  const owner = await registerGym(api);
  const { gymCode, email, password, token } = owner;
  const second = await api.post('/api/auth/login', { gymCode, email, password });
  expect(second.status).toBe(200);
  expect((await api.post('/api/auth/change-password', { currentPassword: password, newPassword: 'Updated-test-123' }, { token })).status).toBe(200);
  for (const old of [token, second.body.token]) expect((await api.get('/api/auth/me', { token: old })).status).toBe(401);
  expect((await api.post('/api/auth/login', { gymCode, email, password: 'Updated-test-123' })).status).toBe(200);
});

it('sets an optional password only with a valid member PIN and matching email', async () => {
  const email = 'profile@example.test';
  const m = await addMember(api, gym.token, { accessCode: '88693', email });
  const signIn = body => api.post('/api/members/card/sign-in', { gymCode: gym.gymCode, email, ...body });
  const setup = { memberCode: m.memberCode, newPassword: 'Sample-password-11', pin: '88693' };
  expect((await signIn({ ...setup, email: 'other@example.test' })).status).toBe(400);
  expect((await signIn(setup)).status).toBe(200);
  expect((await signIn(setup)).status).toBe(400);
  const login = await signIn({ password: setup.newPassword });
  expect(login.body.memberCode).toBe(m.memberCode);
  expect(login.body.portal).toBeUndefined();
  expect((await signIn({ password: 'incorrect' })).status).toBe(401);
});

it('binds email setup, login and password changes to the gym in the member link', async () => {
  const email = 'twogyms@example.test';
  const second = await registerGym(api);
  const a = await addMember(api, gym.token, { email, accessCode: '45671' });
  await addMember(api, second.token, { email, accessCode: '45672' });
  const post = (action, data, owner = gym) => api.post('/api/members/card/' + action, { gymCode: 'g_' + owner.user.gymId, ...data });
  expect((await post('lookup', {})).body.key).toBe(gym.gymCode);
  expect((await post('lookup', { email })).body).toEqual({ hasPassword: false });
  const password = 'First-member-password';
  const newPassword = 'Next-member-password';
  expect((await post('sign-in', { email, pin: '45672', newPassword: password })).status).toBe(401);
  expect((await post('sign-in', { email, pin: '45671', newPassword: password })).body.memberCode).toBe(a.memberCode);
  expect((await post('lookup', { email })).body).toEqual({ hasPassword: true });
  expect((await post('lookup', { email }, second)).body).toEqual({ hasPassword: false });
  expect((await post('sign-in', { email, password }, second)).status).toBe(401);
  const change = { memberCode: a.memberCode, pin: '45671', newPassword };
  expect((await post('change-password', change, second)).status).toBe(401);
  expect((await post('change-password', { ...change, pin: '45672' })).status).toBe(401);
  expect((await post('change-password', { memberCode: a.memberCode, password, newPassword })).status).toBe(401);
  expect((await post('sign-in', { email, password })).body.memberCode).toBe(a.memberCode);
  expect((await post('change-password', { ...change, newPassword: password })).status).toBe(400);
  expect((await post('change-password', change)).status).toBe(204);
  expect((await post('sign-in', { email, password })).status).toBe(401);
  expect((await post('sign-in', { email, password: newPassword })).body.memberCode).toBe(a.memberCode);
});
