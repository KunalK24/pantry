import sharp from "sharp";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getSessionUser: vi.fn(), findUser: vi.fn(), updateUser: vi.fn(), findPhoto: vi.fn(), deletePhotos: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    user: { findUnique: mocks.findUser, update: mocks.updateUser },
    userPhoto: { findUnique: mocks.findPhoto, deleteMany: mocks.deletePhotos },
  },
}));
vi.mock("@/services/auth-service", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/services/auth-service")>()),
  getSessionUser: mocks.getSessionUser,
}));

import { DELETE, GET, POST } from "@/app/api/account/photo/route";
import { PATCH } from "@/app/api/account/profile/route";

const token = "a".repeat(43);
const user = { id: "user-1", email: "cook@example.com" };
const updatedAt = new Date("2026-12-27T00:00:00.000Z");
const bearer = { authorization: `Bearer ${token}` };
const hostile = { cookie: `pantry_session=${token}`, origin: "https://evil.example" };

function request(method: string, body?: unknown, headers: Record<string, string> = bearer, query = "") {
  return new Request(`http://localhost:3000/api/account/photo${query}`, {
    method,
    headers: { "content-type": "application/json", ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function jpeg() {
  const photo = await sharp({ create: { width: 80, height: 40, channels: 3, background: "#cfdccb" } }).jpeg().toBuffer();
  return { data: photo.toString("base64"), mimeType: "image/jpeg" };
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.unstubAllEnvs();
  vi.stubEnv("APP_ORIGIN", "");
  mocks.getSessionUser.mockResolvedValue(user);
  mocks.updateUser.mockResolvedValue({ ...user, name: "Sam", photo: { updatedAt } });
  mocks.findUser.mockResolvedValue({ ...user, name: "Sam", photo: null });
});

describe("PATCH /api/account/profile", () => {
  it("saves a cleaned name for the signed-in account only", async () => {
    const response = await PATCH(request("PATCH", { name: "  Sam ", id: "someone-else" }));
    expect(response.status).toBe(200);
    expect(mocks.updateUser.mock.calls[0][0]).toMatchObject({ where: { id: user.id }, data: { name: "Sam" } });
    expect((await response.json()).user).toMatchObject({ name: "Sam", photoVersion: expect.any(String) });
  });

  it("rejects a blank name", async () => {
    expect((await PATCH(request("PATCH", { name: " " }))).status).toBe(400);
    expect(mocks.updateUser).not.toHaveBeenCalled();
  });
});

describe("/api/account/photo", () => {
  it("stores a square WebP copy", async () => {
    const response = await POST(request("POST", await jpeg()));
    expect(response.status).toBe(200);
    const { where, data } = mocks.updateUser.mock.calls[0][0];
    expect(where).toEqual({ id: user.id });
    expect(await sharp(data.photo.upsert.create.data).metadata()).toMatchObject({ format: "webp", width: 512, height: 512 });
  });

  it("rejects files that are not the image they claim to be, and oversized requests", async () => {
    const fake = { data: Buffer.from("<svg/>").toString("base64"), mimeType: "image/png" };
    expect((await POST(request("POST", fake))).status).toBe(400);
    expect((await POST(request("POST", { ...await jpeg(), mimeType: "image/svg+xml" }))).status).toBe(400);
    expect((await POST(request("POST", { data: "a".repeat(2 * 1024 * 1024), mimeType: "image/jpeg" }))).status).toBe(413);
    expect(mocks.updateUser).not.toHaveBeenCalled();
  });

  it("returns only the signed-in account's photo, cached privately", async () => {
    mocks.findPhoto.mockResolvedValue({ data: new Uint8Array([1, 2, 3]) });
    const response = await GET(request("GET", undefined, bearer, "?v=1"));
    expect(mocks.findPhoto.mock.calls[0][0].where).toEqual({ userId: user.id });
    expect(response.headers.get("content-type")).toBe("image/webp");
    expect(response.headers.get("cache-control")).toContain("private");
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3]));

    mocks.findPhoto.mockResolvedValue(null);
    expect((await GET(request("GET"))).status).toBe(404);
  });

  it("removes a photo, and is fine when there is none", async () => {
    mocks.deletePhotos.mockResolvedValue({ count: 0 });
    const response = await DELETE(request("DELETE"));
    expect(response.status).toBe(200);
    expect(mocks.deletePhotos).toHaveBeenCalledWith({ where: { userId: user.id } });
    expect((await response.json()).user.photoVersion).toBeNull();
  });
});

describe.each([["PATCH name", PATCH, "PATCH"], ["POST photo", POST, "POST"], ["DELETE photo", DELETE, "DELETE"]] as const)("%s", (_, handler, method) => {
  it("needs a session and a trusted origin", async () => {
    expect((await handler(request(method, { name: "Sam" }, hostile))).status).toBe(403);
    mocks.getSessionUser.mockResolvedValue(null);
    expect((await handler(request(method, { name: "Sam" }))).status).toBe(401);
    expect(mocks.updateUser).not.toHaveBeenCalled();
    expect(mocks.deletePhotos).not.toHaveBeenCalled();
  });
});
