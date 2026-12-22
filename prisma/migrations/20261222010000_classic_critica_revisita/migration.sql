-- A crítica pode sair sem estrela, com o quanto o leitor já conhecia o disco e onde ouviu.
ALTER TABLE "ClassicReview" ALTER COLUMN "rating" DROP NOT NULL;
ALTER TABLE "ClassicReview" ADD COLUMN "familiaridade" TEXT;
ALTER TABLE "ClassicReview" ADD COLUMN "contexto" TEXT;

-- As críticas de antes, guardadas quando o leitor escreve a de uma volta ao disco.
CREATE TABLE "ClassicRevisita" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "albumKey" TEXT NOT NULL,
    "rating" INTEGER,
    "comment" TEXT,
    "familiaridade" TEXT,
    "contexto" TEXT,
    "escritaEm" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ClassicRevisita_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ClassicRevisita_userId_albumKey_idx" ON "ClassicRevisita"("userId", "albumKey");

ALTER TABLE "ClassicRevisita" ADD CONSTRAINT "ClassicRevisita_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
