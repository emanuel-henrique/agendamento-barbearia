-- Cliente excluído que tinha histórico no caixa: os dados pessoais são apagados e o cadastro some das listas
ALTER TABLE "Customer" ADD COLUMN "deletedAt" TIMESTAMP(3);
