import type { Prisma } from "@/generated/prisma/client";
import { legalDetails } from "@/lib/legal";

type Suspension = { until: Date | null };

/** A ban has no end date. A suspension ends by itself, without anyone having to lift it. */
export function isSuspended(suspension: Suspension | null): suspension is Suspension {
  return suspension !== null && (suspension.until === null || suspension.until > new Date());
}

/** The same rule for database lookups, so a suspended person disappears from friends' screens. */
export const notSuspended = () => ({
  OR: [{ suspension: null }, { suspension: { until: { lte: new Date() } } }],
}) satisfies Prisma.UserWhereInput;

export class AccountSuspendedError extends Error {
  constructor(until: Date | null) {
    const status = until
      ? `Your account is suspended until ${until.toLocaleDateString("en-US", { dateStyle: "long", timeZone: "UTC" })}.`
      : "Your account has been closed because it broke Pantry’s terms.";
    const contact = legalDetails.supportEmail ? ` If you think this is a mistake, email ${legalDetails.supportEmail}.` : "";
    super(status + contact);
    this.name = "AccountSuspendedError";
  }
}

export function accountSuspendedResponse(error: AccountSuspendedError, headers?: HeadersInit) {
  return Response.json({ error: error.message, code: "ACCOUNT_SUSPENDED" }, { status: 403, headers });
}
