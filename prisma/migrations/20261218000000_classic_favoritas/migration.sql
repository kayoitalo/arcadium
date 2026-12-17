-- As faixas favoritas de um disco do Clássico: a marca e, se quiser, uma anotação a lápis
CREATE TABLE "ClassicFavorita" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "albumKey" TEXT NOT NULL,
    "faixa" INTEGER NOT NULL,
    "nome" TEXT NOT NULL,
    "nota" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ClassicFavorita_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ClassicFavorita_userId_albumKey_faixa_key" ON "ClassicFavorita"("userId", "albumKey", "faixa");
ALTER TABLE "ClassicFavorita" ADD CONSTRAINT "ClassicFavorita_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
