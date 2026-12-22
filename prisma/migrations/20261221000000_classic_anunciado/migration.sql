-- O anúncio de amanhã guardado na edição que o fez, e o disco trocado por "outro disco". Só acrescenta.
-- AlterTable
ALTER TABLE "ClassicDay" ADD COLUMN     "anunciado" TEXT,
ADD COLUMN     "pulado" TEXT;
