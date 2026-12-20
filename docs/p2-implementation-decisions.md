# P2 implementation decisions

This note records the P2 workflow changes in the current uncommitted worktree. Web and mobile use the same authenticated API and preserve the existing visual and navigation patterns.

| Item | Decision and tradeoff |
| --- | --- |
| 6. Ingredient availability | Extend the existing grocery ingredient matching and quantity logic for full, partial, missing, and unknown availability. Show it on recipe details, in recipe filtering, and in meal pickers. The mobile app reads the same server-derived availability, avoiding a second matching implementation. Unknown or incomparable quantities are not counted as ready to cook. |
| 7. Shopping | Persist purchase checks through the grocery item endpoint with revision checks and failure feedback. Show unpurchased items first, progress, and the existing pantry deduction breakdown. Category grouping remains deferred because pantry data has no reliable shopping taxonomy. |
| 8. Servings | Add nullable recipe yield and planned serving counts, preserve stated yields from imports, and scale grocery amounts using the existing rational quantity logic. A recipe without a yield still means one full batch; the grocery control is labeled as recipe batches. Nullable fields keep existing recipes and older clients compatible. |
| 9. Pantry image import | Reuse web image resizing so a source image up to 20 MiB can be prepared for the existing 3 MiB request limit. Keep server limits and validation; surface unsupported formats and resizing failures. Place the existing import action in the empty pantry state. Mobile already prepares photos before upload. |
| 10. Meal planner | Use a compact desktop week grid while retaining a vertical small-screen layout. Keep planning actions accessible, add meal-type filtering, and support duplicating meals across days without changing the 70-meal limit. Mobile retains its native day-based layout with corresponding workflow controls. |
| 11. Grocery to pantry | Review checked items before transfer, including quantity, unit, location, expiry, and create versus compatible merge. An atomic backend transaction checks ownership, list revision, shopping cycle, and eligible line identity. A server-owned transfer ledger prevents a line from being added twice in one cycle. A new explicit shopping cycle clears purchase checks and permits another transfer; a genuinely regenerated line receives a new instance identity. The grocery save service carries identities across its delete-and-recreate write for unchanged lines. Incompatible units or different locations/expiry require a separate pantry item. Web and mobile use the same transfer endpoints. |

## Schema and rollout

The additive migrations add nullable serving fields to recipes, planned meals, and grocery recipe selections, plus grocery shopping cycle and purchase instance identifiers and a transfer ledger. The migrations are present in the worktree but **have not been applied**. Deploy the schema migration before code that reads the new columns. Existing clients can omit the new serving fields; transfer metadata is server owned.

## Validation limits

Repository tests and type checks can verify calculations, API conflicts, and component behavior. Desktop and mobile browser checks, a native device or simulator pass, and a migrated database smoke test remain necessary before treating these workflows as validated in production. No deployed-environment validation is claimed here.
