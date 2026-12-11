const crypto = require('crypto');
const prisma = require('../utils/prisma');
const { attemptCounter, refuseTooMany } = require('../utils/attempts');
const { memberLanguage } = require('../utils/language');

const addresses = attemptCounter({ max: 30, windowMs: 900000 });
const accounts = attemptCounter({ max: 5, windowMs: 900000 });
const fields = {
  id: true, gymId: true, memberCode: true, firstName: true, lastName: true,
  language: true, cardVersion: true, endDate: true,
  gym: { select: { name: true, settings: true } },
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
    where: { gymId, id: qr.split('.')[1] }, select: { id: true, gymId: true, cardVersion: true },
  });
  return member && crypto.timingSafeEqual(Buffer.from(qr), Buffer.from(qrFor(member))) ? member : null;
}

function profile(res, m) {
  res.set('Cache-Control', 'no-store');
  return res.json({
    name: [m.firstName, m.lastName].filter(Boolean).join(' '), memberCode: m.memberCode,
    gym: m.gym.name, language: memberLanguage(m, m.gym), package: m.package,
    endDate: m.endDate, qr: qrFor(m),
  });
}

async function signIn(req, res) {
  const gym = String(req.body?.gymCode || '').trim().toLowerCase();
  const memberCode = String(req.body?.memberCode || '').trim().toUpperCase();
  const pin = String(req.body?.pin || '').trim();
  const key = gym + ':' + memberCode;
  const wait = addresses.lockedFor(req.ip) || accounts.lockedFor(key);
  if (wait) return refuseTooMany(res, wait);
  const valid = /^[a-z0-9-]{2,40}$/.test(gym) && /^GEM-[0-9]+$/.test(memberCode) && /^[0-9]{4,6}$/.test(pin);
  const m = valid && await prisma.member.findFirst({
    where: { memberCode, accessCode: pin, gym: { code: gym, lockedAt: null } }, select: fields,
  });
  if (!m) {
    addresses.miss(req.ip);
    if (valid) accounts.miss(key);
    return res.status(401).json({ error: 'Invalid member credentials' });
  }
  accounts.clear(key);
  return profile(res, m);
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
