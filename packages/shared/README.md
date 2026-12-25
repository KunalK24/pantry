# @pantry/shared

The API response types used by both apps, with the checks that validate them.
The web server builds its responses from these types, and both clients check what they receive with the same functions.

Keep this package free of dependencies, React, and calculation logic. Grocery and availability calculations run on the server only, in `apps/web/src/lib/grocery-list.ts`.

`food-art.ts` is the one exception to API types: it picks the drawing for a food or recipe, so both apps show the same one.
