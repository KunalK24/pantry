export const pantryPackageUnits = ["oz", "g", "lb", "kg", "fl oz", "ml", "l"] as const;

/** Units the pantry matcher understands, offered first in the unit list. People can still type their own. */
export const commonPantryUnits = [
  "g", "kg", "oz", "lb", "ml", "l", "fl oz", "cup", "tbsp", "tsp",
  "piece", "can", "jar", "bottle", "box", "bag", "carton", "package", "bunch", "clove", "slice",
] as const;

/** Common storage spots, offered first in the location list. People can still name their own. */
export const commonPantryLocations = ["Fridge", "Freezer", "Pantry", "Cupboard", "Spice Cabinet", "Counter"] as const;

export function pantryModifiers(value: string): string[] {
  return value.split(",").map((part) => part.trim()).filter(Boolean);
}

export function validPantryDetails(brand: string, modifiers: string[], packageQuantity: string, packageUnit: string): boolean {
  return brand.trim().length <= 100 && modifiers.length <= 10 && modifiers.every((part) => part.length <= 100) &&
    packageQuantity.trim().length <= 20 && Boolean(packageQuantity.trim()) === Boolean(packageUnit) &&
    (!packageQuantity.trim() || /^\d+(?:\.\d+)?$/.test(packageQuantity.trim()) && Number(packageQuantity) > 0);
}

export function isValidPantryDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
