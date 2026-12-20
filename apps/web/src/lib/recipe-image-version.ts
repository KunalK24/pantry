/** Changes whenever the stored photo does, so a versioned address can be cached for good. */
export function recipeImageVersion(updatedAt: Date) {
  return updatedAt.getTime().toString(36);
}

export function recipeImageFields(recipe: { id: string; image?: { updatedAt: Date } | null }) {
  return {
    imageUrl: recipe.image ? `/api/recipes/${recipe.id}/image` : null,
    imageVersion: recipe.image ? recipeImageVersion(recipe.image.updatedAt) : null,
  };
}
