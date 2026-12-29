export function validateOrder(current: readonly string[], requested: readonly string[]): void {
  const remaining = new Set(current);
  if (
    !Array.isArray(requested) ||
    requested.length !== current.length ||
    !requested.every((id) => remaining.delete(id)) ||
    remaining.size > 0
  ) {
    throw new Error("Include every current ID exactly once. Read the layout again and retry.");
  }
}
