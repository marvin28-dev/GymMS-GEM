const { PrismaClient } = require('@prisma/client');
const { PrismaPg } = require('@prisma/adapter-pg');

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
// A package edit preserves the terms of the current membership until renewal.
async function membership({ args, query, operation }) {
  const includeTerms = args.select?.package || args.include?.package;
  const extra = args.select?.package && !args.select.packageSnapshot;
  if (extra) args.select.packageSnapshot = true;
  if (['update','updateMany'].includes(operation) && args.data.packageId !== undefined && args.data.packageSnapshot === undefined) {
    args.data.packageSnapshot = require('@prisma/client').Prisma.DbNull;
  }
  const result = await query(args);
  if (includeTerms) for (const row of Array.isArray(result) ? result : [result]) {
    if (row?.packageSnapshot && row.package) {
      for (const key of Object.keys(row.package)) {
        if (key in row.packageSnapshot) row.package[key] = row.packageSnapshot[key];
      }
    }
    if (row && (extra || !args.select)) delete row.packageSnapshot;
  }
  return result;
}
const prisma = new PrismaClient({ adapter }).$extends({ query: { member: {
  findMany: membership, findUnique: membership, findFirst: membership, update: membership, updateMany: membership,
} } });

module.exports = prisma;
