-- Mock interview turns: how long each step took, and whether the spoken follow-up is ready
-- AlterTable
ALTER TABLE "MockTurn" ADD COLUMN     "timing" JSONB,
ADD COLUMN     "voiceState" TEXT;
