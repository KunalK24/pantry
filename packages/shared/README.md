# @pantry/shared

The API response types used by both apps, with the checks that validate them.
The web server builds its responses from these types, and both clients check what they receive with the same functions.

Keep this package free of dependencies, React, and calculation logic. Grocery and availability calculations run on the server only, in `apps/web/src/lib/grocery-list.ts`.

Three files are not API types. `food-art.ts` picks the drawing for a food or recipe, so both apps show the same one.
`qr.ts` turns the squares of a QR code into shapes both apps can draw. Each app has its own copy of the generator, `toqr`.
`ingredient-bank.ts` lists everyday foods to offer while someone types a pantry item, and searches them.
