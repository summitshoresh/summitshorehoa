import "server-only";

type Result<T> = { data: T; error: { message: string } | null; count?: number | null };

/** A failed query must surface as an error, never as an empty list or a zero. */
export function unwrap<T>(result: Result<T>): NonNullable<T> {
  if (result.error) throw new Error(`Database query failed: ${result.error.message}`);
  return result.data as NonNullable<T>;
}

export function countOf(result: Result<unknown>) {
  if (result.error) throw new Error(`Database query failed: ${result.error.message}`);
  return result.count ?? 0;
}
