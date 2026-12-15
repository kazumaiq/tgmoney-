CREATE TABLE "Story" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "data" BYTEA NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL
);
CREATE INDEX "Story_expiresAt_idx" ON "Story"("expiresAt");
