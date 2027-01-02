import { notePapers } from "@pantry/shared/recipe";
import { expect, it } from "vitest";

it("shows the newest note first, and keeps each key when another note is deleted", () => {
  const papers = notePapers(["Less salt", "Freezes well", "Less salt"]);
  expect(papers.map(({ note }) => note)).toEqual(["Less salt", "Freezes well", "Less salt"]);
  expect(new Set(papers.map(({ key }) => key)).size).toBe(3);

  const [newest, oldest] = notePapers(["a", "b"]);
  expect(newest.note).toBe("b");
  expect(notePapers(["b"])).toEqual([newest]);
  expect(notePapers(["a"])).toEqual([oldest]);
});
