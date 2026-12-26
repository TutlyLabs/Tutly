import type { Blank, QuestionContent } from "../questions";
import type { Imported, ImportedQuestion } from "./draft";
import type { Node } from "./xml";
import { questionProblems } from "../questions";
import { notePicture, PICTURE } from "./docx";
import { repairOf } from "./draft";
import { child, childrenOf, readXml, textOf } from "./xml";

/** The few tags of a question editor as Markdown. */
function markdownOf(node: Node): string {
  if (!node.name) return node.text.replace(/\s+/g, " ");
  const inner = () => node.children.map(markdownOf).join("");
  switch (node.name.toLowerCase()) {
    case "br":
      return "\n";
    case "p":
    case "div":
    case "h1":
    case "h2":
    case "h3":
    case "h4":
    case "tr":
      return `\n${inner().trim()}\n`;
    case "pre":
      return `\n\`\`\`\n${textWithLines(node).replace(/^\n+|\s+$/g, "")}\n\`\`\`\n`;
    case "code": {
      const code = textWithLines(node);
      return code.includes("\n")
        ? `\n\`\`\`\n${code}\n\`\`\`\n`
        : `\`${code}\``;
    }
    case "b":
    case "strong":
      return inner().trim() ? `**${inner().trim()}**` : "";
    case "i":
    case "em":
      return inner().trim() ? `*${inner().trim()}*` : "";
    case "sup":
      return `^${inner()}`;
    case "li":
      return `\n- ${inner().trim()}`;
    case "td":
    case "th":
      return `${inner().trim()}  `;
    case "img":
      return ` ${PICTURE} `;
    case "style":
    case "script":
      return "";
    default:
      return inner();
  }
}

const textWithLines = (node: Node): string =>
  node.name.toLowerCase() === "br"
    ? "\n"
    : node.text + node.children.map(textWithLines).join("");

export function fromHtml(html: string): string {
  const text = /<\w/.test(html)
    ? markdownOf({ ...readXml(html), name: "body" })
    : textOf(readXml(html));
  return text
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

const read = (node: Node | undefined) => {
  const text = textOf(child(node, "text"));
  return node?.attributes.format === "plain_text"
    ? text.trim()
    : fromHtml(text);
};

const isOn = (node: Node | undefined) =>
  /^(?:true|1)$/i.test(textOf(node).trim());

const CLOZE = /\{(\d*):([A-Z_]+):((?:\\.|[^}\\])*)\}/g;

/** "{1:SHORTANSWER:=last~%50%final#Feedback}" as a blank. */
function readCloze(text: string): { text: string; blanks: Blank[] } | null {
  const blanks: Blank[] = [];
  let isPossible = true;
  const plain = text.replace(CLOZE, (_, _marks, kind: string, body: string) => {
    const answers = body.split(/(?<!\\)~/).flatMap((option) => {
      const right = /^(?:=|%100%)([\s\S]*)$/.exec(option.trim());
      return right ? [right[1]!.split("#")[0]!.replace(/\\(.)/g, "$1")] : [];
    });
    if (/^(?:NUMERICAL|NM)$/.test(kind)) {
      const [value = "", tolerance] = (answers[0] ?? "").split(":");
      blanks.push({
        accepted: [value],
        ...(Number(tolerance) > 0 && { tolerance: Number(tolerance) }),
      });
    } else blanks.push({ accepted: answers });
    if (answers.length === 0) isPossible = false;
    return "___";
  });
  return isPossible && blanks.length > 0 ? { text: plain, blanks } : null;
}

function readContent(question: Node): QuestionContent | string {
  const type = question.attributes.type ?? "";
  const text = read(child(question, "questiontext"));
  const explanation = read(child(question, "generalfeedback"));
  const why = explanation ? { explanation } : {};
  const answers = childrenOf(question, "answer").map((answer) => ({
    text: read(answer),
    share: Number(answer.attributes.fraction ?? 0),
    tolerance: Number(textOf(child(answer, "tolerance"))),
  }));

  switch (type) {
    case "truefalse":
    case "multichoice": {
      const best = Math.max(0, ...answers.map(({ share }) => share));
      const isSingle = type === "truefalse" || isOn(child(question, "single"));
      return {
        kind: isSingle ? "SINGLE_CHOICE" : "MULTIPLE_CHOICE",
        text,
        body: {
          options: answers.map((answer, index) => ({
            id: String(index + 1),
            text:
              type === "truefalse"
                ? answer.text.replace(/^./, (letter) => letter.toUpperCase())
                : answer.text,
          })),
        },
        answer: {
          ...why,
          right: answers.flatMap(({ share }, index) =>
            share > 0 && (!isSingle || share === best)
              ? [String(index + 1)]
              : [],
          ),
        },
      };
    }
    case "shortanswer":
    case "numerical": {
      const right = answers.filter(({ share }) => share >= 100);
      const tolerance = right[0]?.tolerance ?? 0;
      return {
        kind: "BLANKS",
        text: /_{3,}/.test(text)
          ? text.replace(/_{3,}/, "___")
          : `${text}\n\n___`,
        body: {},
        answer: {
          ...why,
          blanks: [
            {
              accepted: right.map((answer) => answer.text),
              ...(type === "numerical" && tolerance > 0 && { tolerance }),
              ...(isOn(child(question, "usecase")) && { matchCase: true }),
            },
          ],
        },
      };
    }
    case "matching": {
      const pairs = childrenOf(question, "subquestion").map((pair) => ({
        left: read(pair),
        right: read(child(pair, "answer")),
      }));
      const rights = [...new Set(pairs.map(({ right }) => right))];
      const lefts = pairs.filter(({ left }) => left);
      return {
        kind: "MATCH",
        text,
        body: {
          left: lefts.map(({ left }, index) => ({
            id: String(index + 1),
            text: left,
          })),
          right: rights.map((right, index) => ({
            id: String(index + 1),
            text: right,
          })),
        },
        answer: {
          ...why,
          pairs: Object.fromEntries(
            lefts.map(({ right }, index) => [
              String(index + 1),
              String(rights.indexOf(right) + 1),
            ]),
          ),
        },
      };
    }
    case "cloze": {
      const cloze = readCloze(text);
      return cloze
        ? {
            kind: "BLANKS",
            text: cloze.text,
            body: {},
            answer: { ...why, blanks: cloze.blanks },
          }
        : "The blanks of this question cannot be read";
    }
    case "essay": {
      const sample = read(child(question, "graderinfo"));
      return {
        kind: "TEXT",
        text,
        body: {},
        answer: { ...why, ...(sample && { sample }) },
      };
    }
    default:
      return `Questions of the type "${type}" cannot be taken`;
  }
}

/** The quiz XML that many platforms export. Categories become topics. */
export function readQuizXml(xml: string): Imported {
  const quiz = child(readXml(xml), "quiz");
  const questions: ImportedQuestion[] = [];
  let topic: string | undefined;
  for (const item of childrenOf(quiz, "question")) {
    if (item.attributes.type === "category") {
      const path = textOf(child(child(item, "category"), "text")).split("/");
      topic = path[path.length - 1]?.trim().replace(/^(?:\$\w+\$|top)$/, "");
      continue;
    }
    const content = readContent(item);
    const name = textOf(child(child(item, "name"), "text")).trim();
    const problems =
      typeof content === "string" ? [content] : questionProblems(content);
    const points = Math.round(
      Number(textOf(child(item, "defaultgrade")) || NaN) * 100,
    );
    const text =
      typeof content === "string"
        ? read(child(item, "questiontext"))
        : content.text;
    const question =
      typeof content === "string"
        ? null
        : {
            content,
            ...(points > 0 && { points }),
            ...(topic && { topic }),
          };
    questions.push(
      notePicture({
        where: `Question ${questions.length + 1}`,
        beginning: (name || text).replace(/\s+/g, " ").slice(0, 120),
        ...(problems.length === 0
          ? { question }
          : {
              question: null,
              ...(question && {
                unfinished: question,
                repair: repairOf(question.content, problems),
              }),
            }),
        problems,
        notes:
          typeof content !== "string" && content.kind === "TEXT"
            ? ["You will have to read the answers"]
            : [],
      }),
    );
  }
  return { questions, skipped: [] };
}
