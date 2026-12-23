-- O disco que o leitor ouviu distraído e devolveu pra fila: volta pela repescagem.
ALTER TABLE "ClassicDay" ADD COLUMN "devolvido" BOOLEAN NOT NULL DEFAULT false;
