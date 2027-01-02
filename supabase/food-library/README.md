# Shared foods

`recipes.ts` lists what goes into one serving of each shared food. `build.ts` works out calories, macros, vitamins and minerals from `ingredients.json`.

- **Source:** ingredient values are per 100 g from USDA FoodData Central, which is public domain (CC0). Each has its `fdcId`. Paneer isn't in it reliably, so its `source` says what was used.
- **Estimates:** amounts are typical home cooking, with about 1 g of salt per savoury serving. Some vitamin C, B12 and A is taken off for cooking.
- **Left out:** a nutrient is missing when USDA has no value for a real share of the dish. Ragi isn't included because USDA has no finger millet.
- **Don't copy** from the Indian Nutrient Databank or IFCT without permission: we found no licence for reuse on either.

A migration that has been applied never changes. To add foods later, add them here and write only the new rows to a new migration.
