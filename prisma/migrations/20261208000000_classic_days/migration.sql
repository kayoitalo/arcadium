CREATE TABLE "ClassicDay" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "dayKey" TEXT NOT NULL,
    "timezone" TEXT NOT NULL,
    "albumKey" TEXT NOT NULL,
    "genre" TEXT NOT NULL,
    "nextGenre" TEXT,
    "edition" JSONB,
    "storyStatus" TEXT,
    "story" JSONB,
    "result" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ClassicDay_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ClassicDay_userId_dayKey_key" ON "ClassicDay"("userId", "dayKey");
CREATE INDEX "ClassicDay_userId_albumKey_idx" ON "ClassicDay"("userId", "albumKey");
ALTER TABLE "ClassicDay" ADD CONSTRAINT "ClassicDay_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
