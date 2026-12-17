-- As voltas a um disco do Clássico depois do dia dele: as faixas ouvidas de novo; as do Spotify apagadas ao desconectar
CREATE TABLE "ClassicVolta" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "albumKey" TEXT NOT NULL,
    "ouvidas" JSONB NOT NULL DEFAULT '[]',
    "spotify" JSONB NOT NULL DEFAULT '[]',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ClassicVolta_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ClassicVolta_userId_albumKey_key" ON "ClassicVolta"("userId", "albumKey");
ALTER TABLE "ClassicVolta" ADD CONSTRAINT "ClassicVolta_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
