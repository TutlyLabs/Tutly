import { loadWithRetry } from "@/lib/load-with-retry";
import { dayKeyOf } from "@tutly/utils/engagement";
import { ENOUGH_ANSWERS, isCounted } from "@tutly/utils/papers";

import type { CourseOutcomes } from "./count";
import { countOutcomes, hardestFirst } from "./count";

/** Also on the page. 69.6 is shown as 70 and is the level of 70. */
export const ROUNDED =
  "The average is rounded to a whole percent, and the level comes from that number.";

type Cell = string | number | null;

interface Sheet {
  name: string;
  /** In letters. */
  widths: number[];
  rows: Cell[][];
}

/** The outcomes, the questions behind them, and how it was counted. */
export function sheetsOf(course: CourseOutcomes): Sheet[] {
  const { rows, average } = countOutcomes(course);
  const { answer, levels } = course.rules;
  const loose = course.questions.filter(
    ({ outcomes }) => outcomes.length === 0,
  );
  const behind = [
    ...rows.flatMap(({ number, questions }) =>
      hardestFirst(questions).map((question) => ({ number, question })),
    ),
    ...loose.map((question) => ({ number: null, question })),
  ];
  return [
    {
      name: "Outcomes",
      widths: [10, 60, 12, 28, 10],
      rows: [
        [
          "Outcome",
          "What students can do",
          "Questions",
          "Students who reached it, in %",
          "Level",
        ],
        ...rows.map(({ number, text, questions, percent, level }) => [
          number,
          text,
          questions.length,
          percent,
          level,
        ]),
        [null, "Average level", null, null, average],
      ],
    },
    {
      name: "Questions",
      widths: [10, 60, 24, 12, 12, 12, 28],
      rows: [
        [
          "Outcome",
          "Question",
          "Test",
          "Number",
          "Reached it",
          "Answered it",
          "Counted",
        ],
        ...behind.map(({ number, question }): Cell[] => [
          number,
          question.text,
          question.test.title,
          question.number,
          question.reached,
          question.answered,
          number === null
            ? "No, without an outcome"
            : isCounted(question)
              ? "Yes"
              : `No, fewer than ${ENOUGH_ANSWERS} answers`,
        ]),
      ],
    },
    {
      name: "How it is counted",
      widths: [60, 12],
      rows: [
        ["An answer counts from, in % of its marks", answer],
        ...levels.map((from, index): Cell[] => [
          `Level ${index + 1} from, in % of the students`,
          from,
        ]),
        ["Answers a question needs to be counted", ENOUGH_ANSWERS],
        ["The share of a question is counted among those who answered it."],
        ["An outcome is the average of its questions, each with equal weight."],
        [ROUNDED],
      ],
    },
  ];
}

export async function saveOutcomes(title: string, course: CourseOutcomes) {
  const { utils, writeFile } = await loadWithRetry(() => import("xlsx"));
  const book = utils.book_new();
  for (const { name, widths, rows } of sheetsOf(course)) {
    // Text stays text here, so a sentence that begins with "=" does nothing.
    const sheet = utils.aoa_to_sheet(rows);
    sheet["!cols"] = widths.map((wch) => ({ wch }));
    utils.book_append_sheet(book, sheet, name);
  }
  const file = title.replace(/[^\p{L}\p{N}]+/gu, "-");
  writeFile(book, `${file}-outcomes-${dayKeyOf(new Date())}.xlsx`);
}
