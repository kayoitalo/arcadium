-- Convites de visitante: o link só leitura pro Arcadium do dono, e a sessão aberta por ele
CREATE TABLE "VisitorInvite" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "lastUsedAt" TIMESTAMP(3),
    "visits" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "VisitorInvite_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "VisitorInvite_tokenHash_key" ON "VisitorInvite"("tokenHash");
CREATE INDEX "VisitorInvite_userId_createdAt_idx" ON "VisitorInvite"("userId", "createdAt" DESC);
ALTER TABLE "VisitorInvite" ADD CONSTRAINT "VisitorInvite_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "AppSession" ADD COLUMN "inviteId" TEXT;
CREATE INDEX "AppSession_inviteId_idx" ON "AppSession"("inviteId");
ALTER TABLE "AppSession" ADD CONSTRAINT "AppSession_inviteId_fkey" FOREIGN KEY ("inviteId") REFERENCES "VisitorInvite"("id") ON DELETE CASCADE ON UPDATE CASCADE;
