-- Amigos convidados: a conta própria criada pelo convite, os cadernos escolhidos no guia e o "ouvi" marcado à mão. Só acrescenta.
-- AlterTable
ALTER TABLE "User" ADD COLUMN     "classicCadernos" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- AlterTable
ALTER TABLE "VisitorInvite" ADD COLUMN     "guestUserId" TEXT;

-- CreateTable
CREATE TABLE "ClassicMarca" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "albumKey" TEXT NOT NULL,
    "faixa" INTEGER NOT NULL,
    "nome" TEXT NOT NULL,
    "artista" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ClassicMarca_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ClassicMarca_userId_at_idx" ON "ClassicMarca"("userId", "at");

-- CreateIndex
CREATE UNIQUE INDEX "VisitorInvite_guestUserId_key" ON "VisitorInvite"("guestUserId");

-- AddForeignKey
ALTER TABLE "ClassicMarca" ADD CONSTRAINT "ClassicMarca_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VisitorInvite" ADD CONSTRAINT "VisitorInvite_guestUserId_fkey" FOREIGN KEY ("guestUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

