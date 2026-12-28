import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const database = vi.hoisted(() => ({
  findUser: vi.fn(),
  findUsers: vi.fn(),
  findApproval: vi.fn(),
  findApprovals: vi.fn(),
  saveApproval: vi.fn(),
  deleteApproval: vi.fn(),
  deleteSessions: vi.fn(),
  connect: vi.fn(),
  answer: vi.fn(),
}));

const prisma = vi.hoisted(() => ({
  user: { findUnique: database.findUser, findMany: database.findUsers },
  approvedEmail: {
    findUnique: database.findApproval,
    findMany: database.findApprovals,
    upsert: database.saveApproval,
    deleteMany: database.deleteApproval,
  },
  session: { deleteMany: database.deleteSessions },
  $transaction: (operations: unknown[]) => Promise.all(operations),
  $disconnect: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({ prisma }));
vi.mock("./access-database", () => ({
  connectToDatabase: database.connect,
  createProductionSettings: vi.fn(),
}));
vi.mock("node:readline/promises", () => ({
  createInterface: () => ({ question: database.answer, close: vi.fn() }),
}));

import { hashInvitationToken } from "@/services/auth-service";

import { runInvite } from "./invite";

const EMAIL = "person@example.com";

describe("invite command", () => {
  const originalIsTTY = process.stdin.isTTY;
  let output: string[];

  beforeEach(() => {
    vi.resetAllMocks();
    output = [];
    vi.spyOn(console, "log").mockImplementation((line: string) => void output.push(line));
    database.connect.mockResolvedValue({ prisma, origin: "https://pantry.example.com" });
    database.findUser.mockResolvedValue(null);
    database.findApproval.mockResolvedValue(null);
    process.stdin.isTTY = true;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    process.stdin.isTTY = originalIsTTY;
  });

  it("approves a new person in production and prints a link that matches the saved token", async () => {
    await runInvite([" Person@Example.com "]);

    expect(database.connect).toHaveBeenCalledWith(false);
    const saved = database.saveApproval.mock.calls[0][0];
    expect(saved.where).toEqual({ email: EMAIL });
    expect(saved.update.tokenUsedAt).toBeNull();
    const token = output.join("\n").match(/https:\/\/pantry\.example\.com\/sign-up\?invite=([\w-]{43})\n/)?.[1];
    expect(hashInvitationToken(token ?? "")).toBe(saved.create.tokenHash);
  });

  it("says that a new link replaces the earlier one", async () => {
    database.findApproval.mockResolvedValue({ email: EMAIL });

    await runInvite([EMAIL]);

    expect(database.saveApproval).toHaveBeenCalledOnce();
    expect(output.join("\n")).toContain("Any earlier link has stopped working");
  });

  it("changes nothing for someone who already has access", async () => {
    database.findUser.mockResolvedValue({ id: "user" });
    database.findApproval.mockResolvedValue({ email: EMAIL });

    await runInvite([EMAIL]);

    expect(database.saveApproval).not.toHaveBeenCalled();
  });

  it("restores a revoked account without printing a link", async () => {
    database.findUser.mockResolvedValue({ id: "user" });

    await runInvite([EMAIL]);

    expect(database.saveApproval.mock.calls[0][0].create.tokenUsedAt).toBeInstanceOf(Date);
    expect(output.join("\n")).toContain("Restored access");
    expect(output.join("\n")).not.toContain("https://");
  });

  it("lists joined, invited, expired and revoked people", async () => {
    const past = new Date("2020-01-02T12:00:00Z");
    const future = new Date("2099-01-02T12:00:00Z");
    database.findUsers.mockResolvedValue([
      { email: "joined@example.com", createdAt: past },
      { email: "revoked@example.com", createdAt: past },
    ]);
    database.findApprovals.mockResolvedValue([
      { email: "joined@example.com", tokenExpiresAt: past },
      { email: "invited@example.com", tokenExpiresAt: future },
      { email: "expired@example.com", tokenExpiresAt: past },
    ]);

    await runInvite(["--list"]);

    expect(output).toEqual([
      "expired@example.com  link expired Jan 2, 2020",
      "invited@example.com  invited, link works until Jan 2, 2099",
      "joined@example.com   joined Jan 2, 2020",
      "revoked@example.com  no access (has an account)",
    ]);
  });

  it("removes access and sessions only after a yes", async () => {
    database.findApproval.mockResolvedValue({ email: EMAIL });
    database.answer.mockResolvedValueOnce("");
    await runInvite(["--revoke", EMAIL]);
    expect(database.deleteApproval).not.toHaveBeenCalled();

    database.answer.mockResolvedValueOnce("y");
    await runInvite(["--revoke", EMAIL]);
    expect(database.deleteApproval).toHaveBeenCalledWith({ where: { email: EMAIL } });
    expect(database.deleteSessions).toHaveBeenCalledWith({ where: { user: { email: EMAIL } } });
  });

  it.each([[[]], [["not-an-email"]], [["--list", EMAIL]], [["--list", "--revoke"]], [[EMAIL, "other@example.com"]]])(
    "rejects %j before connecting",
    async (args: string[]) => {
      await expect(runInvite(args)).rejects.toThrow();
      expect(database.connect).not.toHaveBeenCalled();
    },
  );
});
