import { accountInitial, accountNameError, accountPhotoPath, cleanAccountName, isAccountResponse, MAX_NAME_LENGTH } from "@pantry/shared/account";
import sharp from "sharp";
import { describe, expect, it } from "vitest";

import { makeProfilePhoto, PROFILE_PHOTO_SIZE } from "@/lib/profile-photo";
import { signUpSchema } from "@/schemas/auth";

describe("account names", () => {
  it("trims a name and drops characters that would break or reorder a line", () => {
    expect(cleanAccountName("  Sam\n  Rivera\u202e ")).toBe("Sam Rivera");
    expect(cleanAccountName("Zoë O’Neil-Núñez")).toBe("Zoë O’Neil-Núñez");
  });

  it.each([["Sam", null], ["美咲", null], ["   ", "Enter your name."], ["…", "Enter your name."]])("checks %j", (name, error) => {
    expect(accountNameError(name)).toBe(error);
  });

  it("limits the length after trimming", () => {
    expect(accountNameError(` ${"a".repeat(MAX_NAME_LENGTH)} `)).toBeNull();
    expect(accountNameError("a".repeat(MAX_NAME_LENGTH + 1))).toContain("60");
  });

  it("is required and cleaned at sign-up", () => {
    const input = { email: "cook@example.com", password: "password123", inviteToken: "a".repeat(43) };
    expect(signUpSchema.safeParse(input).success).toBe(false);
    expect(signUpSchema.safeParse({ ...input, name: "  " }).success).toBe(false);
    expect(signUpSchema.parse({ ...input, name: " Sam " }).name).toBe("Sam");
  });
});

describe("account photos and initials", () => {
  it("uses the name's first letter, then the email's", () => {
    expect(accountInitial({ name: "élodie", email: "cook@example.com" })).toBe("É");
    expect(accountInitial({ name: null, email: "cook@example.com" })).toBe("C");
  });

  it("gives each photo version its own address", () => {
    expect(accountPhotoPath(null)).toBeNull();
    expect(accountPhotoPath("a:b")).toBe("/api/account/photo?v=a%3Ab");
  });

  it("rejects a response without the profile fields", () => {
    const user = { id: "user-1", email: "cook@example.com" };
    expect(isAccountResponse({ user })).toBe(false);
    expect(isAccountResponse({ user: { ...user, name: null, photoVersion: null } })).toBe(true);
  });
});

describe("makeProfilePhoto", () => {
  it("returns an upright square without the photo's metadata", async () => {
    // Left half red, right half blue, marked as needing a quarter turn: upright, red is at the top.
    const photo = await sharp({ create: { width: 400, height: 400, channels: 3, background: "#ff0000" } })
      .composite([{ input: { create: { width: 200, height: 400, channels: 3, background: "#0000ff" } }, left: 200, top: 0 }])
      .jpeg()
      .withExif({ IFD0: { Copyright: "secret" } })
      .withMetadata({ orientation: 6 })
      .toBuffer();
    const result = await makeProfilePhoto(photo);
    const metadata = await sharp(result).metadata();

    expect(metadata).toMatchObject({ format: "webp", width: PROFILE_PHOTO_SIZE, height: PROFILE_PHOTO_SIZE });
    expect(metadata.exif).toBeUndefined();
    const top = await sharp(result).extract({ left: 250, top: 50, width: 1, height: 1 }).raw().toBuffer();
    expect(top[0]).toBeGreaterThan(200);
    expect(top[2]).toBeLessThan(60);
  });

  it("rejects data that is not an image", async () => {
    await expect(makeProfilePhoto(Buffer.from("not an image"))).rejects.toThrow();
  });
});
