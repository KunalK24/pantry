/** Treat what the user typed as plain text, not as a database wildcard. */
export function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/gu, "\\$&");
}
