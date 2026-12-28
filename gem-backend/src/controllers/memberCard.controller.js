const crypto = require('crypto');
const prisma = require('../utils/prisma');
const { attemptCounter, refuseTooMany } = require('../utils/attempts');
const { memberLanguage } = require('../utils/language');

const addresses = attemptCounter({ max: 30, windowMs: 900000 });
const accounts = attemptCounter({ max: 5, windowMs: 900000 });
const fields = {
  id: true, gymId: true, memberCode: true, firstName: true, lastName: true,
  photo: true, packageSnapshot: true, language: true, cardVersion: true, endDate: true,
  gym: { select: { currency: true, name: true, settings: true } },
  package: { select: { name: true, access: true } },
};

// Only a check-in credential. No PIN, sign-in token or personal details.
function qrFor(member) {
  const signature = crypto.createHmac('sha256', process.env.JWT_SECRET)
    .update(JSON.stringify(['gem-card-v1', member.gymId, member.id, member.cardVersion]))
    .digest('base64url');
  return 'GEM1.' + member.id + '.' + signature;
}

async function cardOwner(gymId, qr) {
  if (typeof qr !== 'string' || !/^GEM1[.][a-zA-Z0-9_-]{1,64}[.][a-zA-Z0-9_-]{43}$/.test(qr)) return null;
  const member = await prisma.member.findFirst({
    where: { gymId, recycledAt: null, disabledAt: null, id: qr.split('.')[1] }, select: { id: true, gymId: true, photo: true, accessCode: true, cardVersion: true },
  });
  return member && crypto.timingSafeEqual(Buffer.from(qr), Buffer.from(qrFor(member))) ? member : null;
}

function profile(res, m, extra = {}) {
  res.set('Cache-Control', 'no-store');
  return res.json({
    name: [m.firstName, m.lastName].filter(Boolean).join(' '), memberCode: m.memberCode,
    gym: m.gym.name, language: memberLanguage(m, m.gym), photo: m.photo, package: m.packageSnapshot ? { name: m.packageSnapshot.name, access: m.packageSnapshot.access } : m.package, ...extra,
    endDate: m.endDate, qr: qrFor(m),
  });
}

async function signIn(req, res) {
  const gym = String(req.body?.gymCode || '').trim().toLowerCase();
  const memberCode = String(req.body?.memberCode || '').trim().toUpperCase();
  const pin = String(req.body?.pin || '').trim();
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = req.body?.password;
  const bcrypt = require('bcryptjs');
  const key = gym + ':' + (memberCode || email);
  const wait = addresses.lockedFor(req.ip) || accounts.lockedFor(key);
  if (wait) return refuseTooMany(res, wait);
  const valid = /^[a-z0-9-]{2,40}$/.test(gym);
  const where = { gym: { code: gym, lockedAt: null }, recycledAt: null, disabledAt: null, status: { not: 'deactivated' } };
  const select = {
    ...fields, email: true, portal: { select: { passwordHash: true } },
    payments: { orderBy: { createdAt: 'desc' }, select: { createdAt: true, method: true, amount: true, type: true } },
    progressLogs: { where: { kind: { in: ['measure','session'] } }, orderBy: { date: 'desc' }, select: { date: true, weight: true, waist: true, bodyFat: true, durationMin: true } },
  };
  let m;
  if (valid && /^GEM-[0-9]+$/.test(memberCode) && /^[0-9]{4,6}$/.test(pin)) {
    m = await prisma.member.findFirst({ where: { ...where, memberCode, accessCode: pin }, select });
    if (m && req.body.newPassword !== undefined) {
      const next = req.body.newPassword;
      if (m.portal || !email || email !== m.email?.trim().toLowerCase() || typeof next !== 'string' || next.length < 8 || Buffer.byteLength(next) > 72) {
        return res.status(400).json({ error: 'Check your registered email and password length.' });
      }
      try {
        m.portal = await prisma.memberLogin.create({ data: { memberId: m.id, gymId: m.gymId, email, passwordHash: await bcrypt.hash(next, 12) } });
      } catch (e) {
        if (e.code !== 'P2002') throw e;
        return res.status(409).json({ error: 'Account unavailable' });
      }
    }
  } else if (valid && email && typeof password === 'string' && Buffer.byteLength(password) <= 72) {
    m = await prisma.member.findFirst({ where: { ...where, portal: { email }, email: { equals: email, mode: 'insensitive' } }, select });
    if (!m?.portal || !await bcrypt.compare(password, m.portal.passwordHash)) m = null;
  }
  if (!m) {
    addresses.miss(req.ip);
    if (valid) accounts.miss(key);
    return res.status(401).json({ error: 'Invalid member credentials' });
  }
  accounts.clear(key);
  const schedule = await prisma.calendarEvent.findMany({
    where: { memberId: m.id, gymId: m.gymId, isPrivate: false }, orderBy: { date: 'desc' },
    select: { title: true, date: true, time: true, location: true },
  });
  return profile(res, m, { canRegister: Boolean(m.email && !m.portal), currency: m.gym.currency, schedule, payments: m.payments, progress: m.progressLogs });
}

async function manage(req, res) {
  const where = { id: req.params.id, gymId: req.user.gymId };
  const m = await prisma.member.findFirst({ where, select: fields });
  if (!m) return res.status(404).json({ error: 'Member not found' });
  if (req.method === 'POST') {
    const updated = await prisma.member.update({ where, data: { cardVersion: { increment: 1 } }, select: fields });
    return profile(res, updated);
  }
  return profile(res, m);
}

module.exports = { cardOwner, signIn, manage };
