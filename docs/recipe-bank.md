# Recipe ideas

Pantry has its own collection of 54 recipes. They match against a person's pantry on Home and in Recipes, with no AI. They live in `apps/web/src/data/recipe-bank.json`, not in the database. Saving one makes an ordinary recipe whose `savedFromRecipeId` is the collection ID.

Checked on 2026-12-31. This was a careful read of each page, not kitchen testing or legal advice.

## Where they come from

All recipes are from the National Heart, Lung, and Blood Institute (NHLBI), part of the US government. Some are read through MedlinePlus, which republishes them.

- [NHLBI's rules](https://www.nhlbi.nih.gov/about/contact/trademark-branding-and-logo) say most of its website is in the public domain. It asks for a credit line, no logo, and no use in product endorsement or advertising.
- [MedlinePlus's rules](https://medlineplus.gov/about/using/usingcontent/) list its healthy recipes as public domain.

So the app:

- shows NHLBI's credit line and a link to the original on every recipe, and says NHLBI does not endorse Pantry
- uses no photos, because some belong to other people
- makes no health claims, and uses our own short descriptions

**Do not use these recipes in ads or App Store pictures.**

MedlinePlus also has 220 recipes labelled Food Hero. Oregon State University holds the copyright, so none are used.

## How each one was checked

1. The full page was read for missing steps, unsafe temperatures, raw or badly cooled food, and amounts that look wrong.
2. A script compared every ingredient amount, serving count and time with the original page.
3. Temperatures follow the [USDA chart](https://www.fsis.usda.gov/food-safety/safe-food-handling-and-preparation/food-safety-basics/safe-temperature-chart): poultry 165 °F, ground meat 160 °F, fish and whole cuts 145 °F.
4. Where the page left out something important, the first step is a "Pantry's note". `tests/recipe-bank.test.ts` checks these notes.

Broken references to other steps, tips and typing mistakes were also fixed. The recipes are not checked for allergies.

## Filters

Recipe ideas can be narrowed to what is ready to cook or missing 3 ingredients or fewer, or to a diet, and can leave out foods. The food rules are in `apps/web/src/lib/recipe-bank-avoid.ts`.

- A group covers foods usually made with it. Mayonnaise counts as eggs, chicken broth as meat, and Worcestershire sauce as fish, gluten and soy.
- When brands differ, the recipe is left out. Optional ingredients count too.
- Cooking oils do not count as soy.
- A diet leaves out several groups at once: meat for pescatarian; fish and shellfish too for vegetarian; and dairy, eggs, honey and gelatin too for vegan. Cheese counts as vegetarian, though some is made with animal rennet.
- It is not an allergy check, and the app says so.
- Filters are not saved to the account, and Home does not use them.

## Adding one

Add only recipes whose reuse rules you have read. Do the checks above, add it to the JSON file with a new ID, then run the tests. Add it to the expected foods in `tests/recipe-bank.test.ts`, and give any new ingredient the right groups. Keep an ID once it is released, because saved copies point to it. If a recipe turns out to be unsafe, remove it from the file. Copies people already saved stay in their books.

## Left out

| Recipe | Why |
| --- | --- |
| Turkey Club Burger | Says 160 °F. Turkey needs 165 °F |
| New Orleans Red Beans | Dry red beans without soaking or a hard boil |
| Vietnamese Spring Rolls | Raw sprouts |
| Fresh Lumpia | Cooked meat cools at room temperature, and the sauce amounts do not add up |
| Alaska Salmon Salad | No cooking temperature or time |
| Chicken Salad | No cooking temperature or time |
| Garden Potato Salad | Missing cooking step |
| Pinto Beans | Missing cooking time |
| Minestrone | Dry spaghetti cooked for only 2 to 3 minutes |
| Adobong Manok | 2 tablespoons of pepper looks like a mistake |
| Grapesicles | Choking risk for young children |

## The recipes

| Recipe | Pantry's note |
| --- | --- |
| [20-Minute Chicken Creole](https://www.nhlbi.nih.gov/health/heart-healthy-living/healthy-foods/healthy-eating-recipes/20-minute-chicken-creole) | Cook the chicken until the thickest part reaches 165 °F. |
| [Apple Coffee Cake](https://www.nhlbi.nih.gov/health/heart-healthy-living/healthy-foods/healthy-eating-recipes/apple-coffee-cake) |  |
| [Asian-Style Steamed Salmon](https://www.nhlbi.nih.gov/health/heart-healthy-living/healthy-foods/healthy-eating-recipes/asian-style-steamed-salmon) |  |
| [Asparagus With Lemon Sauce](https://www.nhlbi.nih.gov/health/heart-healthy-living/healthy-foods/healthy-eating-recipes/asparagus-lemon-sauce) |  |
| [Autumn Salad](https://www.nhlbi.nih.gov/health/heart-healthy-living/healthy-foods/healthy-eating-recipes/autumn-salad) |  |
| [Baby Spinach With Golden Raisins and Pine Nuts](https://www.nhlbi.nih.gov/health/heart-healthy-living/healthy-foods/healthy-eating-recipes/baby-spinach-golden-raisins-and) |  |
| [Baked Fish](https://www.nhlbi.nih.gov/health/heart-healthy-living/healthy-foods/healthy-eating-recipes/baked-fish) | Cook the fish until the thickest part reaches 145 °F. |
| [Baked French Fries](https://www.nhlbi.nih.gov/health/heart-healthy-living/healthy-foods/healthy-eating-recipes/baked-french-fries) | Allow 1 extra hour for chilling. |
| [Baked Salmon Dijon](https://www.nhlbi.nih.gov/health/heart-healthy-living/healthy-foods/healthy-eating-recipes/baked-salmon-dijon) |  |
| [Baked Tilapia With Tomatoes](https://www.nhlbi.nih.gov/health/heart-healthy-living/healthy-foods/healthy-eating-recipes/baked-tilapia-tomatoes) | Cook the fish until the thickest part reaches 145 °F. |
| [Braised Cod With Leeks](https://www.nhlbi.nih.gov/health/heart-healthy-living/healthy-foods/healthy-eating-recipes/braised-cod-leeks) |  |
| [Caribbean Pink Beans](https://www.nhlbi.nih.gov/health/heart-healthy-living/healthy-foods/healthy-eating-recipes/caribbean-pink-beans) | Soak the beans overnight first. |
| [Chicken and Mushroom Fricassee](https://www.nhlbi.nih.gov/health/heart-healthy-living/healthy-foods/healthy-eating-recipes/chicken-and-mushroom-fricassee) |  |
| [Chicken and Rice](https://medlineplus.gov/recipes/chicken-and-rice/) | Cook the chicken until the thickest part reaches 165 °F. |
| [Chicken Chile Stew](https://www.nhlbi.nih.gov/health/heart-healthy-living/healthy-foods/healthy-eating-recipes/chicken-chile-stew) | Cook the chicken until the thickest part reaches 165 °F. |
| [Chicken Picadillo](https://www.nhlbi.nih.gov/health/heart-healthy-living/healthy-foods/healthy-eating-recipes/chicken-picadillo) | Cook the chicken until the thickest part reaches 165 °F. |
| [Classic Honey Flan](https://medlineplus.gov/recipes/classic-honey-flan/) | Don’t give honey to children under 1. |
| [Classic Macaroni and Cheese](https://medlineplus.gov/recipes/classic-macaroni-and-cheese/) |  |
| [Cold Fusilli Pasta with Summer Vegetables](https://www.nhlbi.nih.gov/health/heart-healthy-living/healthy-foods/healthy-eating-recipes/cold-fusilli-pasta-summer) |  |
| [Couscous With Carrots, Walnuts, and Raisins](https://www.nhlbi.nih.gov/health/heart-healthy-living/healthy-foods/healthy-eating-recipes/couscous-carrots-walnuts-and) |  |
| [Creamy Squash Soup With Shredded Apples](https://www.nhlbi.nih.gov/health/heart-healthy-living/healthy-foods/healthy-eating-recipes/creamy-squash-soup-shredded-apples) |  |
| [Flavorful Green Beans](https://www.nhlbi.nih.gov/health/heart-healthy-living/healthy-foods/healthy-eating-recipes/flavorful-green-beans) |  |
| [Grilled Tuna With Chickpea and Spinach Salad](https://www.nhlbi.nih.gov/health/heart-healthy-living/healthy-foods/healthy-eating-recipes/grilled-tuna-chickpea-and-spinach) |  |
| [Hawaiian Huli Huli Chicken](https://www.nhlbi.nih.gov/health/heart-healthy-living/healthy-foods/healthy-eating-recipes/hawaiian-huli-huli-chicken) | Don’t give honey to children under 1. |
| [Heavenly Chicken With Angel Hair Pasta](https://www.nhlbi.nih.gov/health/heart-healthy-living/healthy-foods/healthy-eating-recipes/heavenly-chicken-angel-hair-pasta) | Cook the chicken until the thickest part reaches 165 °F. |
| [Homemade Turkey Soup](https://www.nhlbi.nih.gov/health/heart-healthy-living/healthy-foods/healthy-eating-recipes/homemade-turkey-soup) |  |
| [Lentil Soup](https://www.nhlbi.nih.gov/health/heart-healthy-living/healthy-foods/healthy-eating-recipes/lentil-soup) |  |
| [Mango Shake](https://www.nhlbi.nih.gov/health/heart-healthy-living/healthy-foods/healthy-eating-recipes/mango-shake) |  |
| [Mushroom Penne](https://www.nhlbi.nih.gov/health/heart-healthy-living/healthy-foods/healthy-eating-recipes/mushroom-penne) |  |
| [Oatmeal Pecan Waffles or Pancakes](https://medlineplus.gov/recipes/oatmeal-pecan-waffles-or-pancakes/) |  |
| [Oven-Fried Yucca](https://www.nhlbi.nih.gov/health/heart-healthy-living/healthy-foods/healthy-eating-recipes/oven-fried-yucca) | Never eat yucca raw. Peel it and cook it until tender. |
| [Pasta Caprese](https://medlineplus.gov/recipes/pasta-caprese/) |  |
| [Pita Pizzas](https://www.nhlbi.nih.gov/health/heart-healthy-living/healthy-foods/healthy-eating-recipes/pita-pizzas) |  |
| [Pupusas Revueltas](https://medlineplus.gov/recipes/pupusas-revueltas/) | Allow 2 extra hours for cooling. |
| [Quick Beef Casserole](https://medlineplus.gov/recipes/quick-beef-casserole/) | Cook the ground beef until it reaches 160 °F. |
| [Rainbow Fruit Salad](https://www.nhlbi.nih.gov/health/heart-healthy-living/healthy-foods/healthy-eating-recipes/rainbow-fruit-salad) | Don’t give honey to children under 1. |
| [Red Beans and Rice](https://www.nhlbi.nih.gov/health/heart-healthy-living/healthy-foods/healthy-eating-recipes/red-beans-and-rice) |  |
| [Roasted Beets with Orange Sauce](https://www.nhlbi.nih.gov/health/heart-healthy-living/healthy-foods/healthy-eating-recipes/roasted-beets-orange-sauce) |  |
| [Sautéed Mung Beans](https://medlineplus.gov/recipes/sauteed-mung-beans/) | Cook the mung beans first. You need about 1 3/4 cups dried, and they take about 1 1/2 to 2 hours. Cook the pork until it reaches 145 °F. |
| [Savory Potato Salad](https://www.nhlbi.nih.gov/health/heart-healthy-living/healthy-foods/healthy-eating-recipes/savory-potato-salad) | Allow 1 extra hour for chilling. |
| [Spicy Southern Barbecued Chicken](https://www.nhlbi.nih.gov/health/heart-healthy-living/healthy-foods/healthy-eating-recipes/spicy-southern-barbecued-chicken) | Cook the chicken until the thickest part reaches 165 °F. Allow 1 extra hour for chilling. Don’t give honey to children under 1. |
| [Stir-Fried Beef and Potatoes](https://medlineplus.gov/recipes/stir-fried-beef-and-potatoes/) |  |
| [Strawberry Banana Yogurt Parfait](https://www.nhlbi.nih.gov/health/heart-healthy-living/healthy-foods/healthy-eating-recipes/strawberry-banana-yogurt-parfait) |  |
| [Summer Breeze Smoothie](https://www.nhlbi.nih.gov/health/heart-healthy-living/healthy-foods/healthy-eating-recipes/summer-breeze-smoothie) |  |
| [Sweet Potato Custard](https://www.nhlbi.nih.gov/health/heart-healthy-living/healthy-foods/healthy-eating-recipes/sweet-potato-custard) |  |
| [Tropical Fruit Compote](https://www.nhlbi.nih.gov/health/heart-healthy-living/healthy-foods/healthy-eating-recipes/tropical-fruit-compote) | Allow 2 extra hours for cooling. |
| [Turkey and Beef Meatballs with Whole-Wheat Spaghetti](https://www.nhlbi.nih.gov/health/heart-healthy-living/healthy-foods/healthy-eating-recipes/turkey-and-beef-meatballs-whole) |  |
| [Turkey Bolognese With Shell Pasta](https://www.nhlbi.nih.gov/health/heart-healthy-living/healthy-foods/healthy-eating-recipes/turkey-bolognese-shell-pasta) |  |
| [Tuscan Beans With Tomatoes and Oregano](https://www.nhlbi.nih.gov/health/heart-healthy-living/healthy-foods/healthy-eating-recipes/tuscan-beans-tomatoes-and-oregano) |  |
| [Vegetable Stew](https://www.nhlbi.nih.gov/health/heart-healthy-living/healthy-foods/healthy-eating-recipes/vegetable-stew) |  |
| [Wiki (Fast) Rice](https://www.nhlbi.nih.gov/health/heart-healthy-living/healthy-foods/healthy-eating-recipes/wiki-fast-rice) | Use leftover rice that went into the fridge soon after cooking, and heat it until steaming. |
| [Winter Crisp](https://medlineplus.gov/recipes/winter-crisp/) |  |
| [Zesty Tomato Soup](https://medlineplus.gov/recipes/zesty-tomato-soup/) |  |
| [Zucchini Medley](https://www.nhlbi.nih.gov/health/heart-healthy-living/healthy-foods/healthy-eating-recipes/zucchini-medley) |  |
