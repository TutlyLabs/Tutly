import type { AllowedModel } from "@tutly/api/lib/aiQueryDsl";
import {
  ALLOWED_MODELS,
  compileQuery,
  queryDslSchema,
  runCompiledQuery,
  VOCABULARY,
} from "@tutly/api/lib/aiQueryDsl";
import { db } from "@tutly/db";

import type { Answer } from "./procedures";
import { plain } from "./procedures";

const MODES = { many: ["some", "every", "none"], one: ["is", "isNot"] };

/** What the model of the assistant could ask for, by "model relation number". */
function questions(): [string, Record<string, unknown>][] {
  return ALLOWED_MODELS.flatMap((model) => {
    const { fields, relations } = VOCABULARY[model];
    const all = { select: Object.keys(fields), take: 100 };
    const itself = [
      { model, operation: "findMany", ...all },
      { model, operation: "findFirst", ...all },
      { model, operation: "count" },
      { model, operation: "aggregate", aggregate: { count: true } },
    ];
    const related = Object.entries(relations).flatMap(([relation, to]) => {
      const { fields: found } = VOCABULARY[to.model as AllowedModel];
      const conditions = [
        [],
        "title" in found
          ? [{ field: "title", op: "startsWith", value: "Zither" }]
          : [{ field: "id", op: "not", value: "nobody" }],
      ];
      const filters = MODES[to.list ? "many" : "one"].flatMap((mode) =>
        conditions.map((one) => ({
          model,
          operation: "count",
          where: { relationConditions: [{ relation, mode, conditions: one }] },
        })),
      );
      const shown = {
        model,
        operation: "findMany",
        take: 100,
        include: [{ relation, select: Object.keys(found) }],
        ...(to.list && { countRelations: [relation] }),
      };
      return [shown, ...filters].map((query) => [relation, query] as const);
    });
    return [
      ...itself.map((query) => ["itself", query] as const),
      ...related,
    ].map(([name, query], index): [string, Record<string, unknown>] => [
      `${model} ${name} ${index}`,
      query,
    ]);
  });
}

/** The answers to all of them, for one college. */
export async function askEverything(
  organizationId: string,
): Promise<Map<string, Answer>> {
  const answers = new Map<string, Answer>();
  for (const [key, query] of questions()) {
    const compiled = compileQuery(queryDslSchema.parse(query), organizationId);
    const value = plain(await runCompiledQuery(db, compiled));
    answers.set(key, { kind: "GIVEN", value });
  }
  return answers;
}
