export const questionLimit = { title: 100, body: 2000, answer: 3000 };
export const filters = ["all", "mine", "pending", "answered"];
export const pageSize = 12;
export const validId = (value) =>
  typeof value === "string" && /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(value);
export function questionInput(input, method) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const fields =
    method === "POST"
      ? ["title", "body", "isPublic"]
      : method === "PATCH"
        ? ["id", "answer", "version"]
        : ["id", "version"];
  if (Object.keys(input).length !== fields.length || !fields.every((f) => Object.hasOwn(input, f))) return null;
  const entry = { ...input };
  if (method === "POST") {
    if (typeof entry.isPublic !== "boolean") return null;
  } else if (
    !validId(entry.id) ||
    !Number.isSafeInteger(entry.version) ||
    entry.version < 1 ||
    entry.version > 2147483647
  )
    return null;
  for (const field of fields.filter((f) => Object.hasOwn(questionLimit, f))) {
    if (typeof entry[field] !== "string") return null;
    const value = entry[field].trim();
    if (
      value.length < (field === "answer" ? 1 : 2) ||
      value.length > questionLimit[field] ||
      value.includes(String.fromCharCode(0))
    )
      return null;
    entry[field] = value;
  }
  return entry;
}
