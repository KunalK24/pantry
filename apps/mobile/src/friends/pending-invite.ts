let pending: string | null = null;

/** Remembers an invite while someone signs in. */
export function keepPendingInvite(token: string) { pending = token; }

export function hasPendingInvite() { return pending !== null; }

export function takePendingInvite(): string | null {
  const token = pending;
  pending = null;
  return token;
}
