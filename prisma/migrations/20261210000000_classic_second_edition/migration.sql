-- A 2ª edição: um segundo disco no mesmo dia, depois que o do dia fechou
ALTER TABLE "ClassicDay" ADD COLUMN "slot" INTEGER NOT NULL DEFAULT 0;

DROP INDEX "ClassicDay_userId_dayKey_key";
CREATE UNIQUE INDEX "ClassicDay_userId_dayKey_slot_key" ON "ClassicDay"("userId", "dayKey", "slot");
