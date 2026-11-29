-- Thumbs up/down on parts of a report
CREATE TABLE "FeedbackVote" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "target" TEXT NOT NULL,
    "vote" INTEGER NOT NULL,
    "context" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "FeedbackVote_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "FeedbackVote_sessionId_target_key" ON "FeedbackVote"("sessionId", "target");
CREATE INDEX "FeedbackVote_userId_idx" ON "FeedbackVote"("userId");
CREATE INDEX "FeedbackVote_target_idx" ON "FeedbackVote"("target");
ALTER TABLE "FeedbackVote" ADD CONSTRAINT "FeedbackVote_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "Session"("id") ON DELETE CASCADE ON UPDATE CASCADE;
