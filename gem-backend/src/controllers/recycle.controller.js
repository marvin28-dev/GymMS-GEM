const prisma = require('../utils/prisma');
const { logActivity } = require('../utils/activityLog');

async function recycleInactive(now = new Date(), gymId) {
  const cutoff = new Date(now);
  const day = cutoff.getUTCDate();
  cutoff.setUTCDate(1);
  cutoff.setUTCMonth(cutoff.getUTCMonth() - 6);
  const end = new Date(cutoff);
  end.setUTCMonth(end.getUTCMonth() + 1, 0);
  cutoff.setUTCDate(Math.min(day, end.getUTCDate()));
  const old = { ...(gymId ? { gymId } : {}), recycledAt: null, createdAt: { lte: cutoff }, OR: [{ restoredAt: null }, { restoredAt: { lte: cutoff } }] };
  await prisma.$transaction([
    prisma.member.updateMany({
      where: { ...old, status: 'cancelled', AND: [{ OR: [{ lastVisit: null }, { lastVisit: { lte: cutoff } }] }],
        attendances: { none: { checkIn: { gt: cutoff } } } },
      data: { recycledAt: now, disabledAt: now, cardVersion: { increment: 1 } },
    }),
    prisma.staff.updateMany({
      where: { ...old, role: { not: 'general_manager' }, AND: [{ OR: [{ lastLoginAt: null }, { lastLoginAt: { lte: cutoff } }] }] },
      data: { recycledAt: now, isActive: false, sessionVersion: { increment: 1 }, resetToken: null, resetTokenExpiry: null },
    }),
  ]);
}

async function list(req, res) {
  const where = { gymId: req.user.gymId, recycledAt: { not: null } };
  const select = { id: true, firstName: true, lastName: true, recycledAt: true };
  const [members, staff] = await Promise.all([
    prisma.member.findMany({ where, select: { ...select, memberCode: true } }),
    prisma.staff.findMany({ where, select: { ...select, role: true } }),
  ]);
  res.json({ members, staff });
}

async function change(req, res) {
  const { action, kind } = req.body;
  const where = { gymId: req.user.gymId, id: req.params.id, recycledAt: null };
  const now = new Date();
  let result;
  if (action === 'restore') {
    where.recycledAt = { not: null };
    const data = { recycledAt: null, restoredAt: now };
    result = kind === 'staff'
      ? await prisma.staff.updateMany({ where: { ...where, role: { not: 'general_manager' } }, data })
      : await prisma.member.updateMany({ where, data });
  } else if (action === 'recycle') {
    result = await prisma.member.updateMany({
      where: { ...where, status: 'cancelled', disabledAt: { not: null } },
      data: { recycledAt: now, cardVersion: { increment: 1 } },
    });
  } else if (action === 'disable' || action === 'enable') {
    result = await prisma.member.updateMany({ where, data: { disabledAt: action === 'disable' ? now : null } });
  }
  if (!result?.count) return res.status(409).json({ error: 'Account not eligible' });
  logActivity(req, { category: 'security', action: 'account.' + action, summary: action + ' account ' + where.id });
  res.json({ ok: true });
}

module.exports = { recycleInactive, list, change };
