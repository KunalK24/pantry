import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { usePathname } = vi.hoisted(() => ({ usePathname: vi.fn<() => string>() }));
vi.mock("next/navigation", () => ({ usePathname, useRouter: () => ({}) }));

import AppFrame from "@/components/AppFrame";

function renderAt(pathname: string) {
  usePathname.mockReturnValue(pathname);
  return renderToStaticMarkup(<AppFrame><main>Page</main></AppFrame>);
}

describe("AppFrame", () => {
  beforeEach(() => usePathname.mockReset());

  // The server renders the landing page as /welcome and the browser sees "/", so both must agree.
  it.each(["/", "/welcome", "/recipe-ideas/r"])("leaves the header to the page at %s", (pathname) => {
    expect(renderAt(pathname)).toBe("<main>Page</main>");
  });

  it("shows the shared header on the sign-in page", () => {
    expect(renderAt("/sign-in")).toContain("<header");
  });
});
