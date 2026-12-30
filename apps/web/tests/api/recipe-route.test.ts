import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { createRecipeMock, listRecipesMock, listRecipeSummariesMock, requireAuthMock } = vi.hoisted(
  () => ({
    createRecipeMock: vi.fn(),
    listRecipesMock: vi.fn(),
    listRecipeSummariesMock: vi.fn(),
    requireAuthMock: vi.fn(),
  }),
);

vi.mock("@/services/recipe-service", () => ({
  createRecipe: createRecipeMock,
  listRecipes: listRecipesMock,
}));

vi.mock("@/services/recipe-summary-service", () => ({ listRecipeSummaries: listRecipeSummariesMock }));

vi.mock("@/lib/auth", () => ({
  requireAuth: requireAuthMock,
}));

import { GET, POST } from "@/app/api/recipes/route";
import { InvalidPageCursorError } from "@/lib/page-cursor";

const userId = "auth-user";
const authUser = { id: userId, email: "cook@example.com" };

describe("POST /api/recipes", () => {
  beforeEach(() => {
    createRecipeMock.mockReset();
    listRecipesMock.mockReset();
    requireAuthMock.mockReset();
    requireAuthMock.mockResolvedValue({ user: authUser, response: null });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("rejects a streamed body over 1 MiB with a false Content-Length", async () => {
    const request = new Request("http://localhost:3000/api/recipes", {
      method: "POST",
      headers: { "content-length": "2" },
      body: new ReadableStream({
        start(controller) {
          controller.enqueue(new Uint8Array(1024 * 1024 + 1));
          controller.close();
        },
      }),
      duplex: "half",
    } as RequestInit);

    const response = await POST(request);

    expect(response.status).toBe(413);
    await expect(response.json()).resolves.toEqual({
      error: "Request body is too large",
    });
    expect(createRecipeMock).not.toHaveBeenCalled();
  });

  it("creates a complete recipe with textual quantities", async () => {
    const input = {
      name: "Pad Kra Pao",
      description: "A spicy stir-fry",
      instructions: ["Heat the pan.", "Stir-fry the pork and basil.", "Serve over rice."],
      ingredients: [
        { name: "Ground pork", quantity: "1/2", unit: "lb" },
        { name: "Thai basil", quantity: "to taste" },
      ],
    };
    const recipe = {
      id: "recipe_1",
      ...input,
      ingredients: [
        { name: "Ground pork", quantity: "1/2", unit: "lb" },
        { name: "Thai basil", quantity: "to taste", unit: null },
      ],
      createdAt: "2026-09-24T12:00:00.000Z",
      updatedAt: "2026-09-24T12:00:00.000Z",
    };

    createRecipeMock.mockResolvedValue(recipe);

    const request = new Request("http://localhost:3000/api/recipes", {
      method: "POST",
      body: JSON.stringify(input),
    });

    const response = await POST(request);
    const data = await response.json();

    expect(response.status).toBe(201);
    expect(data).toEqual(recipe);
    expect(createRecipeMock).toHaveBeenCalledWith(userId, input);
  });

  it("rejects missing ingredients", async () => {
    const request = new Request("http://localhost:3000/api/recipes", {
      method: "POST",
      body: JSON.stringify({
        name: "Toast",
        instructions: ["Toast the bread."],
        ingredients: [],
      }),
    });

    const response = await POST(request);

    expect(response.status).toBe(400);
    expect(createRecipeMock).not.toHaveBeenCalled();
  });

  it("rejects blank instructions", async () => {
    const request = new Request("http://localhost:3000/api/recipes", {
      method: "POST",
      body: JSON.stringify({
        name: "Toast",
        instructions: ["   "],
        ingredients: [{ name: "Bread", quantity: "2", unit: "slices" }],
      }),
    });

    const response = await POST(request);

    expect(response.status).toBe(400);
    expect(createRecipeMock).not.toHaveBeenCalled();
  });

  it.each([
    [
      "recipe name",
      {
        name: "   ",
        instructions: ["Toast the bread."],
        ingredients: [{ name: "Bread", quantity: "2", unit: "slices" }],
      },
    ],
    [
      "ingredient name",
      {
        name: "Toast",
        instructions: ["Toast the bread."],
        ingredients: [{ name: "   ", quantity: "2", unit: "slices" }],
      },
    ],
  ])("rejects a blank %s", async (_field, input) => {
    const request = new Request("http://localhost:3000/api/recipes", {
      method: "POST",
      body: JSON.stringify(input),
    });

    const response = await POST(request);

    expect(response.status).toBe(400);
    expect(createRecipeMock).not.toHaveBeenCalled();
  });

  it.each(["2", "1/2", "1-2", "to taste"])(
    "accepts the textual quantity %s",
    async (quantity) => {
      const input = {
        name: "Toast",
        instructions: ["Toast the bread."],
        ingredients: [{ name: "Bread", quantity }],
      };
      createRecipeMock.mockResolvedValue({ id: "recipe_1", ...input });

      const request = new Request("http://localhost:3000/api/recipes", {
        method: "POST",
        body: JSON.stringify(input),
      });

      const response = await POST(request);

      expect(response.status).toBe(201);
      expect(createRecipeMock).toHaveBeenCalledWith(userId, input);
    },
  );

  it("rejects a numeric quantity", async () => {
    const request = new Request("http://localhost:3000/api/recipes", {
      method: "POST",
      body: JSON.stringify({
        name: "Toast",
        instructions: ["Toast the bread."],
        ingredients: [{ name: "Bread", quantity: 2, unit: "slices" }],
      }),
    });

    const response = await POST(request);

    expect(response.status).toBe(400);
    expect(createRecipeMock).not.toHaveBeenCalled();
  });

  it("accepts an ingredient without an amount", async () => {
    createRecipeMock.mockResolvedValue({ id: "recipe_1" });
    const request = new Request("http://localhost:3000/api/recipes", {
      method: "POST",
      body: JSON.stringify({
        name: "Toast",
        instructions: ["Toast the bread."],
        ingredients: [{ name: "Bread", quantity: "   " }, { name: "Butter" }],
      }),
    });

    const response = await POST(request);

    expect(response.status).toBe(201);
    expect(createRecipeMock).toHaveBeenCalledWith(userId, expect.objectContaining({
      ingredients: [{ name: "Bread", quantity: "" }, { name: "Butter", quantity: "" }],
    }));
  });

  it("accepts repeated names when the recipe uses separate ingredient lines", async () => {
    createRecipeMock.mockResolvedValue({ id: "recipe_1" });
    const request = new Request("http://localhost:3000/api/recipes", {
      method: "POST",
      body: JSON.stringify({
        name: "Seasoned Tomatoes",
        instructions: ["Combine everything."],
        ingredients: [
          { name: "Salt", quantity: "1/2", unit: "tsp" },
          { name: " salt ", quantity: "to taste" },
        ],
      }),
    });

    const response = await POST(request);
    expect(response.status).toBe(201);
    expect(createRecipeMock).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({
      ingredients: [
        { name: "Salt", quantity: "1/2", unit: "tsp" },
        { name: "salt", quantity: "to taste" },
      ],
    }));
  });

  it("accepts alias-equivalent lines for later quantity aggregation", async () => {
    createRecipeMock.mockResolvedValue({ id: "recipe_1" });
    const request = new Request("http://localhost:3000/api/recipes", {
      method: "POST",
      body: JSON.stringify({
        name: "Green Onion Pancakes",
        instructions: ["Mix and fry."],
        ingredients: [
          { name: "Scallions", quantity: "2", unit: "bunches" },
          { name: "green onions", quantity: "1", unit: "bunch" },
        ],
      }),
    });

    const response = await POST(request);

    expect(response.status).toBe(201);
    expect(createRecipeMock).toHaveBeenCalledOnce();
  });

  it("does not treat descriptive ingredient phrases as aliases", async () => {
    createRecipeMock.mockResolvedValue({ id: "recipe_1" });
    const request = new Request("http://localhost:3000/api/recipes", {
      method: "POST",
      body: JSON.stringify({
        name: "Green Onion Pancakes",
        instructions: ["Mix and fry."],
        ingredients: [
          { name: "Fresh scallions", quantity: "2", unit: "bunches" },
          { name: "green onion", quantity: "1", unit: "bunch" },
        ],
      }),
    });

    const response = await POST(request);

    expect(response.status).toBe(201);
    expect(createRecipeMock).toHaveBeenCalledOnce();
  });

  it("returns 400 for malformed JSON", async () => {
    const request = new Request("http://localhost:3000/api/recipes", {
      method: "POST",
      body: "{",
    });

    const response = await POST(request);

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({ error: "Malformed JSON" });
    expect(createRecipeMock).not.toHaveBeenCalled();
  });

  it("returns a generic 500 response when creation fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    createRecipeMock.mockRejectedValue(new Error("database connection failed"));

    const request = new Request("http://localhost:3000/api/recipes", {
      method: "POST",
      body: JSON.stringify({
        name: "Toast",
        instructions: ["Toast the bread."],
        ingredients: [{ name: "Bread", quantity: "2", unit: "slices" }],
      }),
    });

    const response = await POST(request);

    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toEqual({
      error: "Internal Server Error",
    });
  });
});

describe("GET /api/recipes", () => {
  beforeEach(() => {
    listRecipesMock.mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each([
    ["an empty library", []],
    [
      "a populated library",
      [
        {
          id: "recipe_1",
          name: "Tomato Soup",
          description: "A quick soup",
          updatedAt: "2026-09-25T12:00:00.000Z",
          ingredients: [
            { name: "Tomatoes", quantity: "2", unit: "cans" },
            { name: "Salt", quantity: "to taste", unit: null },
          ],
        },
      ],
    ],
  ])("returns %s", async (_case, recipes) => {
    listRecipesMock.mockResolvedValue(recipes);

    const response = await GET(
      new Request("http://localhost:3000/api/recipes"),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ recipes });
    expect(listRecipesMock).toHaveBeenCalledWith(userId);
  });

  it("returns a generic 500 when listing fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    listRecipesMock.mockRejectedValue(new Error("database details"));

    const response = await GET(
      new Request("http://localhost:3000/api/recipes"),
    );

    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toEqual({
      error: "Internal Server Error",
    });
  });

  it("returns 401 when unauthenticated", async () => {
    requireAuthMock.mockResolvedValue({
      user: null,
      response: Response.json({ error: "Unauthorized" }, { status: 401 }),
    });

    const response = await GET(
      new Request("http://localhost:3000/api/recipes"),
    );

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({ error: "Unauthorized" });
    expect(listRecipesMock).not.toHaveBeenCalled();
  });
});

describe("GET /api/recipes?view=summary", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    requireAuthMock.mockResolvedValue({ user: authUser, response: null });
  });

  it("passes validated filters to the summary list", async () => {
    const page = { recipes: [], nextCursor: null, total: 0 };
    listRecipeSummariesMock.mockResolvedValue(page);
    const response = await GET(new Request("http://localhost/api/recipes?view=summary&limit=5&q=soup"));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(page);
    expect(listRecipeSummariesMock).toHaveBeenCalledWith(userId, { limit: 5, q: "soup" });
    expect(listRecipesMock).not.toHaveBeenCalled();
  });

  it("rejects bad filters and cursors", async () => {
    expect((await GET(new Request("http://localhost/api/recipes?view=summary&limit=x"))).status).toBe(400);
    expect((await GET(new Request("http://localhost/api/recipes?view=other"))).status).toBe(400);
    listRecipeSummariesMock.mockRejectedValue(new InvalidPageCursorError());
    expect((await GET(new Request("http://localhost/api/recipes?view=summary&cursor=bad"))).status).toBe(400);
  });
});
