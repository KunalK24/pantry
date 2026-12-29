/** The configured public origin. Request headers are never trusted for links people send or receive. */
export function publicOrigin(): string | null {
  const configured = process.env.APP_ORIGIN;
  if (!configured) {
    return process.env.NODE_ENV === "production" ? null : "http://localhost:3000";
  }
  try {
    const url = new URL(configured);
    const isSecure = url.protocol === "https:" || url.hostname === "localhost";
    return isSecure && url.origin === configured ? url.origin : null;
  } catch {
    return null;
  }
}
