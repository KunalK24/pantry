import { execFile } from "node:child_process";
import { randomBytes } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { createInterface } from "node:readline/promises";

type Photo = { data: Uint8Array; mimeType: string };

const PAGE = `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<title>Reported photo</title>
<style>
  body { font: 16px system-ui; margin: 32px; }
  label { cursor: pointer; }
  .frame { display: block; margin-top: 16px; overflow: hidden; width: fit-content; }
  img { display: block; filter: blur(60px); max-height: 80vh; max-width: 90vw; }
  input:checked ~ .frame img { filter: none; }
</style>
<label><input type="checkbox"> Show the photo clearly<span class="frame"><img alt="Reported photo" src="photo"></span></label>
</html>`;

/** Serves one photo to this computer only, at an address nobody can guess. Nothing is written to disk. */
export async function servePhoto({ data, mimeType }: Photo) {
  const path = `/${randomBytes(24).toString("base64url")}/`;
  const server = createServer((request, response) => {
    const isPage = request.url === path;
    if (!isPage && request.url !== `${path}photo`) {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, {
      "Content-Type": isPage ? "text/html; charset=utf-8" : mimeType,
      "Cache-Control": "no-store",
      "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'",
      "Referrer-Policy": "no-referrer",
      "X-Content-Type-Options": "nosniff",
    });
    response.end(isPage ? PAGE : data);
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const { port } = server.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${port}${path}`,
    close: () => {
      server.close();
      server.closeAllConnections();
    },
  };
}

/** Opens the photo, blurred, in the browser until Enter is pressed. */
export async function showPhoto(photo: Photo) {
  if (!process.stdin.isTTY) {
    throw new Error("Run this in a terminal so you can close the photo again.");
  }
  const { url, close } = await servePhoto(photo);
  const terminal = createInterface({ input: process.stdin, output: process.stdout });
  try {
    execFile("open", [url], (error) => {
      if (error) {
        console.log(`Open this address in your browser: ${url}`);
      }
    });
    await terminal.question("The photo is open in your browser, blurred. Close that tab, then press Enter here. ");
  } finally {
    terminal.close();
    close();
  }
}
