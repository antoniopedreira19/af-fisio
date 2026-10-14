export function sanitizarMarkdown(input: string): string {
  return input
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/<iframe\b[^>]*>[\s\S]*?<\/iframe>/gi, "")
    .replace(/\bjavascript:(?:\([^)]*\)|[^)"'\s])*/gi, "");
}
