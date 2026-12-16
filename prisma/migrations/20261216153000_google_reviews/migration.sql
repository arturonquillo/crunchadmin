-- CreateTable
CREATE TABLE "GoogleConnection" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "provider" TEXT NOT NULL DEFAULT 'google',
    "googleUserId" TEXT NOT NULL,
    "googleEmail" TEXT,
    "googleName" TEXT,
    "accessToken" TEXT NOT NULL,
    "refreshToken" TEXT,
    "tokenExpiresAt" DATETIME,
    "scopes" TEXT NOT NULL DEFAULT 'https://www.googleapis.com/auth/business.manage',
    "isMock" BOOLEAN NOT NULL DEFAULT false,
    "autoReplyEnabled" BOOLEAN NOT NULL DEFAULT false,
    "lastAutoReplyAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "GoogleLocation" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "connectionId" TEXT NOT NULL,
    "locationName" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "address" TEXT,
    "placeId" TEXT,
    "isSelected" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "GoogleLocation_connectionId_fkey" FOREIGN KEY ("connectionId") REFERENCES "GoogleConnection" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "GoogleReview" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "locationId" TEXT NOT NULL,
    "reviewName" TEXT NOT NULL,
    "reviewerName" TEXT,
    "starRating" INTEGER NOT NULL,
    "comment" TEXT,
    "reviewCreateTime" DATETIME,
    "status" TEXT NOT NULL DEFAULT 'UNREPLIED',
    "replyComment" TEXT,
    "replyUpdateTime" DATETIME,
    "draftsJson" TEXT,
    "selectedDraft" TEXT,
    "lastError" TEXT,
    "repliedBy" TEXT,
    "repliedVia" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "GoogleReview_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "GoogleLocation" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "GoogleLocation_connectionId_locationName_key" ON "GoogleLocation"("connectionId", "locationName");

-- CreateIndex
CREATE UNIQUE INDEX "GoogleReview_locationId_reviewName_key" ON "GoogleReview"("locationId", "reviewName");
