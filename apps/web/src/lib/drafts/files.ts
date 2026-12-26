import type { DraftFiles } from "./keeper";

export interface EditorFile {
  code: string;
  hidden?: boolean;
  readOnly?: boolean;
  active?: boolean;
}
export type EditorFiles = Record<string, EditorFile | string>;

/** Whether the student may change a file. */
export type CanWrite = (path: string, file: EditorFile) => boolean;

const asFile = (file: EditorFile | string): EditorFile =>
  typeof file === "string" ? { code: file } : file;

/** Hidden and locked files belong to the assignment, not to the student. */
const isOwn = (path: string, file: EditorFile, canWrite: CanWrite) =>
  !file.hidden && !file.readOnly && canWrite(path, file);

/** Files the editor added by itself, such as those of its own template. */
export const addedByEditor = (
  shown: EditorFiles,
  given: EditorFiles,
): DraftFiles =>
  Object.fromEntries(
    Object.entries(shown).flatMap(([path, file]) =>
      path in given ? [] : [[path, asFile(file).code]],
    ),
  );

/** What a student has in the editor, without files they have not touched. */
export const draftOf = (
  shown: EditorFiles,
  canWrite: CanWrite,
  added: DraftFiles = {},
): DraftFiles =>
  Object.fromEntries(
    Object.entries(shown).flatMap(([path, value]) => {
      const file = asFile(value);
      return isOwn(path, file, canWrite) && added[path] !== file.code
        ? [[path, file.code]]
        : [];
    }),
  );

/**
 * Puts a draft over the starter code. What the assignment hides or locks stays
 * as it is now, so corrections by the teacher still arrive.
 */
export function withDraft(
  starter: EditorFiles,
  draft: DraftFiles,
  canWrite: CanWrite,
): Record<string, EditorFile> {
  const result: Record<string, EditorFile> = {};
  for (const [path, value] of Object.entries(starter)) {
    const file = asFile(value);
    if (!isOwn(path, file, canWrite)) result[path] = file;
  }
  for (const [path, code] of Object.entries(draft)) {
    if (result[path]) continue;
    const before = starter[path];
    result[path] = { ...(before ? asFile(before) : {}), code };
  }
  return result;
}
