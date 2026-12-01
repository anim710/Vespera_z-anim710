/** Makes user text match literally inside a LIKE/ILIKE pattern (Postgres escape is "\"). */
export function escapeLike(input: string): string {
  return input.replace(/[\\%_]/g, (char) => `\\${char}`);
}
