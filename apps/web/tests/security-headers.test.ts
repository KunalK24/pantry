import { describe, expect, it } from "vitest";

import nextConfig, { contentSecurityPolicy } from "../next.config";

function directives() {
  return new Map(contentSecurityPolicy.split("; ").map((directive) => {
    const [name, ...values] = directive.split(" ");
    return [name, values] as const;
  }));
}

describe("security headers", () => {
  it("sends the security headers on every page and API route", async () => {
    const rules = await nextConfig.headers!();
    expect(rules).toHaveLength(1);
    expect(rules[0].source).toBe("/:path*");
    expect(Object.fromEntries(rules[0].headers.map(({ key, value }) => [key, value]))).toMatchObject({
      "Content-Security-Policy": contentSecurityPolicy,
      "X-Frame-Options": "DENY",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "strict-origin-when-cross-origin",
      "Strict-Transport-Security": "max-age=63072000",
    });
  });

  it("blocks framing, plugins and foreign form posts", () => {
    const csp = directives();
    expect(csp.get("frame-ancestors")).toEqual(["'none'"]);
    expect(csp.get("object-src")).toEqual(["'none'"]);
    expect(csp.get("form-action")).toEqual(["'self'"]);
    expect(csp.get("base-uri")).toEqual(["'self'"]);
    expect(csp.get("connect-src")).toEqual(["'self'"]);
  });

  it("allows what Next and recipe photos need", () => {
    const csp = directives();
    expect(csp.get("script-src")).toEqual(["'self'", "'unsafe-inline'"]);
    expect(csp.get("style-src")).toEqual(["'self'", "'unsafe-inline'"]);
    // Imported recipe photos stay on their source sites; upload previews are data: and blob: URLs.
    expect(csp.get("img-src")).toEqual(["'self'", "https:", "data:", "blob:"]);
  });
});
