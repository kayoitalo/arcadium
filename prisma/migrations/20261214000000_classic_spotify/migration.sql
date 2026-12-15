-- O Clássico pelo Spotify: o disco achado lá e as faixas dele ouvidas por lá, por dia; apagado ao desconectar
ALTER TABLE "ClassicDay" ADD COLUMN "spotify" JSONB;
