// Before anything reads the clock: the server's days and times are Cameroon's
// unless TZ is set. Railway runs in UTC, an hour behind, so a clock-in on time
// was flagged early and typed times came back an hour late (D-19).
process.env.TZ = process.env.TZ || 'Africa/Douala';

const app = require('./app');
const { checkConfig } = require('./utils/config');
const { startPayrollReminders } = require('./jobs/payrollReminders');
const { startTaskReminders } = require('./jobs/taskReminders');
const { startLogRetention } = require('./jobs/logRetention');
const { startFreezeFees } = require('./jobs/freezeFees');
const { startScheduledMessages } = require('./jobs/scheduledMessages');
const { startMonthlyBills } = require('./jobs/monthlyBills');
const prisma = require('./utils/prisma');
const { closeGracefully } = require('./utils/shutdown');
const { logFailure } = require('./utils/bestEffort');

try {
  checkConfig().warnings.forEach(w => console.warn(`Warning: ${w}`));
} catch (err) {
  console.error(err.message);
  process.exit(1);
}

const PORT = process.env.PORT || 5000;
let jobs = [];
const server = app.listen(PORT, () => {
  console.log(`GEM backend running on http://localhost:${PORT}`);
  const recycle = () => require('./controllers/recycle.controller').recycleInactive().catch(e => console.error('Recycle failed', e.code));
  recycle();
  jobs = [setInterval(recycle, 86400000), startPayrollReminders(), startTaskReminders(), startLogRetention(), startFreezeFees(), startScheduledMessages(), startMonthlyBills()];
});

// A deploy stops this server with SIGTERM; Node's default is to quit on the
// spot, cutting off whatever is under way (F-180)
let stopping = false;
async function stop(signal) {
  if (stopping) return;
  stopping = true;
  console.log(`${signal}: finishing the requests under way, then stopping`);
  jobs.forEach(clearInterval);
  await closeGracefully(server);
  await prisma.$disconnect().catch(logFailure('Closing the database connections'));
  process.exit(0);
}
process.on('SIGTERM', () => stop('SIGTERM'));
process.on('SIGINT', () => stop('SIGINT'));
