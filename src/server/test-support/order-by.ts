type Direction = "asc" | "desc";

/**
 * Prisma's `orderBy` accepts one field as an object, but several fields only as
 * an array of single-field objects. The in-memory tables mirror that shape so a
 * test double cannot accept a query the database would reject.
 */
export type OrderBy =
  | Record<string, Direction>
  | readonly Record<string, Direction>[];

/**
 * The fields in the order a stable sort must apply them: the least significant
 * first, so the field named first settles the final order. Prisma reads an array
 * front to back, so the flattened keys are reversed here; a single-field object
 * is unaffected.
 */
export function leastSignificantFirst(
  orderBy: OrderBy | undefined
): [string, Direction][] {
  if (!orderBy) return [];

  const entries = (Array.isArray(orderBy) ? orderBy : [orderBy]).flatMap(
    (entry) => Object.entries(entry)
  );

  return entries.reverse() as [string, Direction][];
}
