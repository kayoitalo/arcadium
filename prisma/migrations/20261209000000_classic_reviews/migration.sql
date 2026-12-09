CREATE TABLE "ClassicReview" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "albumKey" TEXT NOT NULL,
    "rating" INTEGER NOT NULL,
    "comment" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ClassicReview_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ClassicReview_userId_albumKey_key" ON "ClassicReview"("userId", "albumKey");
ALTER TABLE "ClassicReview" ADD CONSTRAINT "ClassicReview_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
