// One place that decides what a given user may see of the notification feed.
// Every read, mark, and delete goes through this, so a handler cannot forget
// the filter and quietly expose or clobber someone else's notifications.

const FITNESS_ROLES = ['trainer', 'instructor', 'coach'];

// Only management receives unclassified operational notices.
const AUDIENCE_BY_ROLE = {
  general_manager: ['all', 'managers', 'owner'],
  manager: ['all', 'managers'],
  front_desk: ['all'],
};

function gymWideWhere(role, userId) {
  const allowed = AUDIENCE_BY_ROLE[role];
  const announcement = { type: 'system', audience: 'all' };
  if (!allowed) return { staffId: null, ...announcement };
  if (role === 'front_desk') return { staffId: null, OR: [announcement, { type: 'signup', OR: [{ audience: null }, { audience: 'all' }] }] };
  return {
    staffId: null,
    AND: [
      // Nobody hears about themselves. A notice addressed to them directly still
      // arrives: that is the branch below, not this one. A notice about nobody
      // must be named here: in SQL "not about me" is unknown, not true, when it
      // is about no one, which hid every new member and payment notice.
      { OR: [{ aboutStaffId: null }, { aboutStaffId: { not: userId } }] },
      { OR: [{ audience: null }, { audience: { in: allowed } }] },
    ],
  };
}

function visibilityWhere(user) {
  const direct = { staffId: user.id };
  if (!['general_manager', 'manager'].includes(user.role)) {
    direct.AND = [{ OR: [{ type: null }, { type: { in: ['task', 'system'] } }] }];
    if (user.role !== 'front_desk') {
      direct.OR = [
        { type: 'task' },
        { link: { in: ['/my-profile', '/support'] } },
        ...(FITNESS_ROLES.includes(user.role) ? [{ title: 'New client' }] : []),
      ];
    }
  }
  return {
    gymId: user.gymId,
    OR: [gymWideWhere(user.role, user.id), direct],
    dismissals: { none: { staffId: user.id } },
  };
}

module.exports = { visibilityWhere, FITNESS_ROLES };
