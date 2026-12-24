-- Free Pantry Plus access given to one account until a date, such as for beta testers.
CREATE TABLE "PlusGrant" (
    "userId" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PlusGrant_pkey" PRIMARY KEY ("userId")
);

ALTER TABLE "PlusGrant" ADD CONSTRAINT "PlusGrant_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
