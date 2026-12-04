-- AlterTable
ALTER TABLE "Appointment" ADD COLUMN     "completedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Customer" ALTER COLUMN "phone" DROP NOT NULL;

-- CreateIndex
CREATE INDEX "Appointment_tenantId_completedAt_idx" ON "Appointment"("tenantId", "completedAt");

-- Atendimentos já concluídos: considera concluídos no horário marcado (ou agora, se foi adiantado)
UPDATE "Appointment" SET "completedAt" = LEAST("startsAt", NOW()) WHERE "status" = 'COMPLETED';
