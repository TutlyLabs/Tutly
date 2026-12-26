export type FileKind = "image" | "code" | "text" | "other";

const KINDS: Partial<Record<string, FileKind>> = Object.fromEntries([
  ...["png", "jpg", "jpeg", "gif", "webp", "svg", "bmp", "jfif"].map(
    (end) => [end, "image"] as const,
  ),
  ...["html", "css", "js", "jsx", "ts", "tsx", "json", "py", "java", "zip"].map(
    (end) => [end, "code"] as const,
  ),
  ...[
    "pdf",
    "txt",
    "md",
    "doc",
    "docx",
    "odt",
    "ppt",
    "pptx",
    "xlsx",
    "csv",
  ].map((end) => [end, "text"] as const),
]);

/** What a file is, by the end of its name. */
export const fileKind = (name: string): FileKind =>
  KINDS[/\.([a-z0-9]+)$/i.exec(name)?.[1]?.toLowerCase() ?? ""] ?? "other";
