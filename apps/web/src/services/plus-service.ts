import { prisma } from "@/lib/prisma";

/** Off until people can buy Plus, so imports stay open to everyone. */
export function isPlusRequiredForImports() {
  return process.env.PLUS_REQUIRED_FOR_IMPORTS === "true";
}

/** The one place that decides whether an account has Plus. Purchases belong here too once they exist. */
export async function hasPlus(userId: string): Promise<boolean> {
  const grant = await prisma.plusGrant.findUnique({ where: { userId }, select: { expiresAt: true } });
  return grant !== null && grant.expiresAt > new Date();
}
