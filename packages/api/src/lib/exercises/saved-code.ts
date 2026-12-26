import type { Db } from "@tutly/db";
import type { Language } from "@tutly/utils/code-run";
import { isLanguage, LANGUAGE_IDS } from "@tutly/utils/code-run";

import type { DraftFiles } from "../drafts";
import type { Transaction } from "../idempotency";
import { ASSIGNMENT_DRAFT } from "../drafts";

/** One draft holds the code of every language, and which one was open. */
const OPEN = "language";

export const draftKey = (exerciseId: string) =>
  `${ASSIGNMENT_DRAFT}${exerciseId}`;

export interface SavedCode {
  language: Language | null;
  codes: Partial<Record<Language, string>>;
}

export const toDraftFiles = (saved: SavedCode): DraftFiles => ({
  ...saved.codes,
  ...(saved.language && { [OPEN]: saved.language }),
});

function fromDraftFiles(files: DraftFiles): SavedCode {
  const open = files[OPEN];
  return {
    language: isLanguage(open) ? open : null,
    codes: Object.fromEntries(
      LANGUAGE_IDS.flatMap((language) =>
        files[language] === undefined ? [] : [[language, files[language]]],
      ),
    ),
  };
}

export async function readSavedCode(
  db: Pick<Db, "playgroundDraft"> | Transaction,
  userId: string,
  exerciseId: string,
) {
  const draft = await db.playgroundDraft.findUnique({
    where: { userId_key: { userId, key: draftKey(exerciseId) } },
    select: { files: true, version: true, updatedAt: true },
  });
  return (
    draft && {
      ...fromDraftFiles(draft.files as DraftFiles),
      version: draft.version,
      savedAt: draft.updatedAt,
    }
  );
}
