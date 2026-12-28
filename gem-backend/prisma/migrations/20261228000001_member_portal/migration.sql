ALTER TABLE "Gym" ADD COLUMN "billingRateCurrency" TEXT;
UPDATE "Gym" SET "billingRateCurrency" = COALESCE((SELECT currency FROM "PlatformSettings" WHERE id=1),'XAF') WHERE "billingRate" IS NOT NULL;
ALTER TABLE "Member" ADD COLUMN "recycledAt" TIMESTAMP(3), ADD COLUMN "restoredAt" TIMESTAMP(3), ADD COLUMN "disabledAt" TIMESTAMP(3), ADD COLUMN "packageSnapshot" JSONB;
ALTER TABLE "Staff" ADD COLUMN "recycledAt" TIMESTAMP(3), ADD COLUMN "restoredAt" TIMESTAMP(3), ADD COLUMN "lastLoginAt" TIMESTAMP(3);
UPDATE "Staff" s SET "lastLoginAt" = (SELECT MAX("createdAt") FROM "ActivityLog" WHERE "actorId"=s.id AND action='auth.login');
-- Missing historical logs are not proof of inactivity.
UPDATE "Staff" SET "restoredAt"=CURRENT_TIMESTAMP WHERE "lastLoginAt" IS NULL;
CREATE TABLE "MemberLogin" (
  "memberId" TEXT PRIMARY KEY REFERENCES "Member"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "gymId" TEXT NOT NULL, "email" TEXT NOT NULL, "passwordHash" TEXT NOT NULL
);
CREATE UNIQUE INDEX "MemberLogin_gymId_email_key" ON "MemberLogin"("gymId","email");
