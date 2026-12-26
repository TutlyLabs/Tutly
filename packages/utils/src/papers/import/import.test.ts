import { describe, expect, it } from "vitest";

import type { Imported } from "./draft";
import { asText, checkAgain, readDocx, readPasted, readQuizXml } from ".";
import { readChosen, readMarks } from "./draft";
import { readCells, readTable } from "./table";
import { readText } from "./text";

const contentOf = ({ questions }: Imported, index = 0) => {
  const item = questions[index];
  expect(item?.problems, item?.beginning).toEqual([]);
  return item!.question!.content;
};

/** Options with a star at the right ones. */
const choicesOf = (imported: Imported, index = 0) => {
  const content = contentOf(imported, index);
  if (!("options" in content.body)) throw new Error(content.kind);
  const { right } = content.answer as { right: string[] };
  return content.body.options.map(
    ({ id, text }) => `${right.includes(id) ? "*" : ""}${text}`,
  );
};

describe("small parts", () => {
  const options = ["push", "pop", "2", "all of these"];
  it.each([
    ["B", [1]],
    ["(b)", [1]],
    ["b) pop", [1]],
    ["Option C", [2]],
    ["pop", [1]],
    ["A, C", [0, 2]],
    ["AC", [0, 2]],
    ["a and b", [0, 1]],
    ["1", [0]],
    ["All of these.", [3]],
    ["2", null],
    ["F", null],
    ["queue", null],
    ["", null],
  ])("reads the answer %s", (answer, places) => {
    expect(readChosen(answer, options)).toEqual(places);
  });

  it.each([
    ["2", 200],
    ["0.5", 50],
    [".5", 50],
    ["½", 50],
    ["1½", 150],
    ["1/2", 50],
    ["2 Marks", 200],
    ["5M", 500],
    ["two", null],
    ["", null],
  ])("reads %s marks", (value, points) => {
    expect(readMarks(value)).toBe(points);
  });
});

describe("a sheet", () => {
  it("knows the usual names of columns, in any order", () => {
    const imported = readTable([
      ["Sri Example College", "", "", "", "", "", "", ""],
      [],
      [
        "Q.No",
        "Question",
        "Opt A",
        "Opt B",
        "Opt C",
        "Opt D",
        "Correct Answer",
        "Marks",
        "CO",
        "BL",
      ],
      [
        "1",
        "Which one is a stack?",
        "FIFO",
        "LIFO",
        "",
        "",
        "B",
        "0.5",
        "CO2",
        "L1",
      ],
      ["2", "Which are even?", "2", "3", "4", "", "A,C", "1", "co 2", "2"],
    ]);
    expect(imported.skipped).toEqual([
      { where: "Row 1", text: "Sri Example College" },
    ]);
    expect(imported.questions.map(({ where }) => where)).toEqual([
      "Row 4",
      "Row 5",
    ]);
    expect(choicesOf(imported)).toEqual(["FIFO", "*LIFO"]);
    expect(imported.questions[0]?.question).toMatchObject({
      points: 50,
      outcome: "CO2",
      level: "L1",
    });
    expect(contentOf(imported, 1).kind).toBe("MULTIPLE_CHOICE");
    expect(imported.questions[1]?.question).toMatchObject({
      outcome: "CO2",
      level: "L2",
    });
  });

  it("takes the good rows and says what is wrong with the others", () => {
    const { questions } = readTable([
      ["Question", "A", "B", "Answer", "Marks", "Type"],
      ["Fine?", "yes", "no", "A", "1", ""],
      ["No answer?", "yes", "no", "", "1", ""],
      ["Wrong letter?", "yes", "no", "D", "1", ""],
      ["", "yes", "no", "A", "1", ""],
      ["Marks?", "yes", "no", "A", "many", ""],
      ["Type?", "yes", "no", "A", "1", "puzzle"],
      ["", "", "", "", "", ""],
      ["Twice?", "yes", "yes", "A", "1", ""],
    ]);
    expect(questions.map(({ problems }) => problems)).toEqual([
      [],
      ["No right answer is given"],
      ['The answer "D" is not one of the options'],
      ["The question is empty"],
      ['"many" is not a number of marks'],
      [
        'Unknown type "puzzle". Leave it empty, then it is found from the question',
      ],
      ["Two options are the same"],
    ]);
    expect(questions[6]?.where).toBe("Row 9");
  });

  it("keeps what it could read, so that one step puts it right", () => {
    const { questions } = readTable([
      ["Question", "A", "B", "Answer", "Type"],
      ["Which one?", "yes", "no", "", ""],
      ["The ___ is blue.", "", "", "", ""],
      ["Explain it.", "", "", "", "mcq"],
      ["Same?", "a", "a", "", ""],
    ]);
    const [choose, words, text, edit] = questions;
    expect(questions.map(({ repair }) => repair)).toEqual([
      "CHOOSE",
      "WORDS",
      "TEXT",
      "EDIT",
    ]);
    const chosen = structuredClone(choose!.unfinished!);
    Object.assign(chosen.content.answer, { right: ["2"] });
    const done = checkAgain(choose!, chosen);
    expect(done).toMatchObject({ problems: [], where: "Row 2" });
    expect(done.question?.content.answer).toEqual({ right: ["2"] });
    expect(done.unfinished).toBeUndefined();

    expect(checkAgain(words!, words!.unfinished!).question).toBeNull();
    expect(checkAgain(text!, asText(text!.unfinished!))).toMatchObject({
      question: { content: { kind: "TEXT", text: "Explain it." } },
    });
    expect(edit?.problems).toHaveLength(2);
  });

  it("finds the columns without a first row", () => {
    const imported = readTable([
      ["1", "Capital of India?", "Mumbai", "New Delhi", "Chennai", "b"],
      ["2", "2 + 2?", "3", "4", "5", "B"],
      ["3", "Largest planet?", "Jupiter", "Mars", "Venus", "Jupiter"],
    ]);
    expect(choicesOf(imported)).toEqual(["Mumbai", "*New Delhi", "Chennai"]);
    expect(choicesOf(imported, 2)[0]).toBe("*Jupiter");
  });

  it("finds the kind from the question", () => {
    const { questions } = readTable([
      ["Question", "Option 1", "Option 2", "Option 3", "Answer", "Type"],
      ["The sky is blue", "", "", "", "TRUE", ""],
      ["A stack is ____ in, ______ out.", "", "", "", "last; first", ""],
      ["Unit of force?", "", "", "", "newton | N", ""],
      ["g in m/s2?", "", "", "", "9.8 ± 0.1", "numerical"],
      ["Explain recursion.", "", "", "", "", ""],
      ["Match", "Stack = LIFO", "Queue = FIFO", "", "", "match"],
    ]);
    const kinds = questions.map(({ question }) => question?.content.kind);
    expect(kinds).toEqual([
      "SINGLE_CHOICE",
      "BLANKS",
      "BLANKS",
      "BLANKS",
      "TEXT",
      "MATCH",
    ]);
    expect(questions[1]?.question?.content.answer).toEqual({
      blanks: [{ accepted: ["last"] }, { accepted: ["first"] }],
    });
    expect(questions[2]?.question?.content).toMatchObject({
      text: "Unit of force?\n\n___",
      answer: { blanks: [{ accepted: ["newton", "N"] }] },
    });
    expect(questions[3]?.question?.content.answer).toEqual({
      blanks: [{ accepted: ["9.8"], tolerance: 0.1 }],
    });
    expect(questions[4]?.notes).toEqual(["You will have to read the answers"]);
    expect(questions[5]?.question?.content.answer).toEqual({
      pairs: { "1": "1", "2": "2" },
    });
  });

  it("says which first row it needs", () => {
    const { questions } = readTable([
      ["hello", "world"],
      ["a", "b"],
    ]);
    expect(questions).toHaveLength(1);
    expect(questions[0]?.problems[0]).toContain("has to name the columns");
  });

  it("reads CSV with quotes, and cells copied from a sheet", () => {
    expect(readCells('a,"b, ""c""\nd",e\n1,2,3')).toEqual([
      ["a", 'b, "c"\nd', "e"],
      ["1", "2", "3"],
    ]);
    expect(readCells("Question\tA\tB\nx, y\t1\t2\n")).toEqual([
      ["Question", "A", "B"],
      ["x, y", "1", "2"],
    ]);
    expect(readCells("a;b;c\n1,5;2;3")).toEqual([
      ["a", "b", "c"],
      ["1,5", "2", "3"],
    ]);
    expect(readCells('a,"b')).toEqual({
      problem: "A quotation mark in row 1 is never closed",
    });
  });
});

describe("pasted text", () => {
  it("reads numbered questions with options and answers below", () => {
    const imported = readText(`
Unit 2: Stacks
1. Which operation adds an element?
A) push
B) pop
Answer: A
Explanation: push adds
to the top.

2) Which are linear?
   (a) Array   (b) Tree   (c) List
Ans: a, c

Unit 3: Trees
3. What is the
height of a leaf?
a. 0
b. 1
Ans - a
`);
    expect(imported.questions).toHaveLength(3);
    expect(choicesOf(imported, 0)).toEqual(["*push", "pop"]);
    expect(imported.questions[0]?.question).toMatchObject({
      topic: "Unit 2: Stacks",
      content: { answer: { explanation: "push adds\nto the top." } },
    });
    expect(choicesOf(imported, 1)).toEqual(["*Array", "Tree", "*List"]);
    expect(contentOf(imported, 2).text).toBe("What is the\nheight of a leaf?");
    expect(imported.questions[2]?.question?.topic).toBe("Unit 3: Trees");
    expect(imported.questions[2]?.where).toBe("Line 15");
  });

  it("reads a paper with headings, marks and a list of answers at the end", () => {
    const imported = readText(`
Sri Example College of Engineering
Max. Marks: 10          Time: 20 min
PART - A
Answer all questions
1. Default value of int in Java? [1M] [CO1, L1]
   a) 0   b) null   c) 1
2. Size of char in Java? (½ M)
   a) 1 byte   b) 2 bytes
3. Java was made by _______ in ______. [CO2]

PART - B
4. Which keyword inherits?
1) implements
2) extends
3) inherits

Answer Key:
1-a, 2-b
4) b
`);
    expect(choicesOf(imported, 0)).toEqual(["*0", "null", "1"]);
    expect(imported.questions[0]?.question).toMatchObject({
      points: 100,
      outcome: "CO1",
      level: "L1",
    });
    expect(contentOf(imported, 0).text).toBe("Default value of int in Java?");
    expect(imported.questions[1]?.question?.points).toBe(50);
    expect(choicesOf(imported, 1)).toEqual(["1 byte", "*2 bytes"]);
    expect(imported.questions[2]?.problems).toEqual([
      "The text has 2 blanks, but there are 0 answers",
    ]);
    expect(choicesOf(imported, 3)).toEqual([
      "implements",
      "*extends",
      "inherits",
    ]);
    expect(imported.skipped.map(({ text }) => text)).toContain("PART - A");
  });

  it("reads stars, answers behind the question and true or false", () => {
    const imported = readText(`
Q1. HTTP is stateless (Ans: True)
Q2. Pick the protocol
*A) TCP
B) CPU
Q3. Pick two
A) TCP *
B) CPU
C) UDP *
Q4. The brain of the computer is the ______. Answer: CPU | processor
`);
    expect(choicesOf(imported, 0)).toEqual(["*True", "False"]);
    expect(contentOf(imported, 0).text).toBe("HTTP is stateless");
    expect(choicesOf(imported, 1)).toEqual(["*TCP", "CPU"]);
    expect(choicesOf(imported, 2)).toEqual(["*TCP", "CPU", "*UDP"]);
    expect(contentOf(imported, 3).answer).toEqual({
      blanks: [{ accepted: ["CPU", "processor"] }],
    });
  });

  it("reads questions without numbers", () => {
    const imported = readText(`
Quiz for Monday

Which one is a fruit?
A) Apple
B) Stone
Answer: A

Which of these
is a colour?
A) Fast
B) Red
Answer: B

The sun is a star.
Answer: True
`);
    expect(imported.skipped.map(({ text }) => text)).toEqual([
      "Quiz for Monday",
    ]);
    expect(imported.questions).toHaveLength(3);
    expect(choicesOf(imported, 0)).toEqual(["*Apple", "Stone"]);
    expect(contentOf(imported, 1).text).toBe("Which of these\nis a colour?");
    expect(choicesOf(imported, 2)).toEqual(["*True", "False"]);
  });

  it("reads lists with tabs instead of points", () => {
    const imported = readText(
      "Q.No\n1\tWhich one adds?\na\t*push\nb\tpop\n2\tWhich one is a queue?\na\tLIFO\nb\t*FIFO",
    );
    expect(imported.questions).toHaveLength(2);
    expect(choicesOf(imported, 0)).toEqual(["*push", "pop"]);
    expect(choicesOf(imported, 1)).toEqual(["LIFO", "*FIFO"]);
  });

  it("puts code into a block, with its spaces", () => {
    const imported = readText(`
1. What does this print?
for i in range(2):
    print(i)
Answer: 0
1
2. What is the output?
int x = 5;
printf("%d", x++);
A) 5
B) 6
Answer: A
3. What does it print?
\`\`\`js
console.log(1 + "1")

// 2. not a question
\`\`\`
Answer: 11
`);
    expect(imported.questions).toHaveLength(3);
    expect(contentOf(imported, 0)).toMatchObject({
      kind: "OUTPUT",
      text: "What does this print?\n```\nfor i in range(2):\n    print(i)\n```",
      answer: { accepted: ["0\n1"] },
    });
    expect(contentOf(imported, 1).text).toBe(
      'What is the output?\n```\nint x = 5;\nprintf("%d", x++);\n```',
    );
    expect(contentOf(imported, 2).text).toContain("// 2. not a question");
  });

  it("reads both ways to write a match", () => {
    const imported = readText(`
1. Match the following
a) Stack        1) First in, first out
b) Queue        2) Last in, first out
c) Heap         3) By priority
Answer: a-2, b-1, c-3
2. Match the capitals
India -> New Delhi
France -> Paris
3. Next one
A) yes
B) no
Answer: B
`);
    expect(contentOf(imported, 0)).toMatchObject({
      kind: "MATCH",
      body: {
        left: [{ text: "Stack" }, { text: "Queue" }, { text: "Heap" }],
        right: [{ text: "First in, first out" }, {}, { text: "By priority" }],
      },
      answer: { pairs: { "1": "2", "2": "1", "3": "3" } },
    });
    expect(contentOf(imported, 1)).toMatchObject({
      kind: "MATCH",
      body: { left: [{ text: "India" }, { text: "France" }] },
    });
    expect(choicesOf(imported, 2)).toEqual(["yes", "*no"]);
  });

  it("keeps a list inside a question together", () => {
    const imported = readText(`
7. Consider the statements
I. Arrays have a fixed size
II. Lists can grow
Which are right?
A) Only I
B) Both
Answer: B
8. Order these steps:
A) boil
B) pour
Answer: A
`);
    expect(contentOf(imported, 0).text).toBe(
      "Consider the statements\nI. Arrays have a fixed size\nII. Lists can grow\nWhich are right?",
    );
    expect(imported.questions).toHaveLength(2);
  });

  it("finds nothing in a letter", () => {
    const imported = readText("Dear Sir,\nplease find attached\nthe file.");
    expect(imported.questions).toEqual([]);
    expect(imported.skipped).toHaveLength(3);
  });
});

describe("Word", () => {
  const run = (text: string, style = "") =>
    `<w:r>${style && `<w:rPr>${style}</w:rPr>`}<w:t xml:space="preserve">${text}</w:t></w:r>`;
  const paragraph = (content: string, list?: [number, number]) =>
    `<w:p>${
      list
        ? `<w:pPr><w:numPr><w:ilvl w:val="${list[1]}"/><w:numId w:val="${list[0]}"/></w:numPr></w:pPr>`
        : ""
    }${content}</w:p>`;
  const cell = (text: string) => `<w:tc>${paragraph(run(text))}</w:tc>`;
  const row = (...cells: string[]) =>
    `<w:tr>${cells.map(cell).join("")}</w:tr>`;
  const document = (...blocks: string[]) =>
    `<?xml version="1.0"?><w:document xmlns:w="x"><w:body>${blocks.join("")}<w:sectPr/></w:body></w:document>`;
  const numbering = `<w:numbering xmlns:w="x">
    <w:abstractNum w:abstractNumId="7">
      <w:lvl w:ilvl="0"><w:numFmt w:val="decimal"/><w:lvlText w:val="%1."/></w:lvl>
      <w:lvl w:ilvl="1"><w:numFmt w:val="lowerLetter"/><w:lvlText w:val="%2)"/></w:lvl>
    </w:abstractNum>
    <w:num w:numId="3"><w:abstractNumId w:val="7"/></w:num>
  </w:numbering>`;

  it("counts lists itself and sees which option is bold", () => {
    const imported = readDocx(
      document(
        paragraph(run("Unit test")),
        paragraph(
          run("Which one is ") + run("faster", "<w:b/>") + run("?"),
          [3, 0],
        ),
        paragraph(run("Bubble sort"), [3, 1]),
        paragraph(run("Merge sort", "<w:b/>"), [3, 1]),
        paragraph(run("Second &amp; last?"), [3, 0]),
        paragraph(run("Yes", '<w:highlight w:val="yellow"/>'), [3, 1]),
        paragraph(run("No", '<w:b w:val="0"/>'), [3, 1]),
      ),
      numbering,
    );
    expect(choicesOf(imported, 0)).toEqual(["Bubble sort", "*Merge sort"]);
    expect(contentOf(imported, 0).text).toBe("Which one is faster?");
    expect(contentOf(imported, 1).text).toBe("Second & last?");
    expect(choicesOf(imported, 1)).toEqual(["*Yes", "No"]);
  });

  it("reads tables of questions and notes pictures", () => {
    const imported = readDocx(
      document(
        paragraph(run("PART A")),
        `<w:tbl>${row("Q.No", "Question", "Marks", "CO", "BL")}${row("1", "Define a stack.", "2", "CO1", "L1")}${row("2", "Explain queues.", "5", "CO2", "L2")}</w:tbl>`,
        paragraph(run("3. What is shown here?") + "<w:r><w:drawing/></w:r>"),
        paragraph(run("Answer: tree")),
      ),
      null,
    );
    expect(imported.questions).toHaveLength(3);
    expect(imported.questions[0]).toMatchObject({
      where: "Table 1, row 2",
      question: {
        points: 200,
        outcome: "CO1",
        level: "L1",
        content: { kind: "TEXT", text: "Define a stack." },
      },
    });
    const [, , last] = imported.questions;
    expect(last?.notes).toEqual([
      "Has a picture. Please add it to the question",
    ]);
    expect(last?.question?.content.text).toBe("What is shown here?\n\n___");
  });
});

describe("an XML export", () => {
  const quiz = (...questions: string[]) =>
    `<?xml version="1.0" encoding="UTF-8"?>\n<quiz>${questions.join("\n")}</quiz>`;
  const html = (text: string) => `<text><![CDATA[${text}]]></text>`;

  it("reads the usual kinds, with topics, marks and explanations", () => {
    const imported = readPasted(
      quiz(
        `<question type="category"><category><text>$course$/top/Data Structures/Stacks</text></category></question>`,
        `<question type="multichoice"><name><text>S1</text></name>
          <questiontext format="html">${html("<p>What does this do?</p><pre>x = 1<br>  y = 2</pre>")}</questiontext>
          <generalfeedback format="html">${html("<p>It <b>pops</b>.</p>")}</generalfeedback>
          <defaultgrade>0.5000000</defaultgrade><single>true</single>
          <answer fraction="0" format="html">${html("<p>Push &amp; go</p>")}</answer>
          <answer fraction="100" format="html">${html("<p>Pop</p>")}</answer></question>`,
        `<question type="multichoice"><questiontext format="html">${html("Pick")}</questiontext><single>false</single>
          <answer fraction="50">${html("a")}</answer><answer fraction="50">${html("b")}</answer><answer fraction="-100">${html("c")}</answer></question>`,
        `<question type="truefalse"><questiontext>${html("HTTP is stateless")}</questiontext>
          <answer fraction="100"><text>true</text></answer><answer fraction="0"><text>false</text></answer></question>`,
        `<question type="numerical"><questiontext>${html("g?")}</questiontext><answer fraction="100"><text>9.8</text><tolerance>0.1</tolerance></answer></question>`,
        `<question type="matching"><questiontext>${html("Match")}</questiontext>
          <subquestion><text>Stack</text><answer><text>LIFO</text></answer></subquestion>
          <subquestion><text>Queue</text><answer><text>FIFO</text></answer></subquestion>
          <subquestion><text></text><answer><text>Random</text></answer></subquestion></question>`,
        `<question type="cloze"><questiontext>${html("A stack is {1:SHORTANSWER:=last~=LAST} in, {1:NM:=1:0.5} out")}</questiontext></question>`,
        `<question type="essay"><questiontext>${html("Why?")}</questiontext></question>`,
        `<question type="ddimageortext"><questiontext>${html("Drag")}</questiontext></question>`,
      ),
    );
    expect(imported.questions[0]?.question).toEqual({
      points: 50,
      topic: "Stacks",
      content: {
        kind: "SINGLE_CHOICE",
        text: "What does this do?\n\n```\nx = 1\n  y = 2\n```",
        body: {
          options: [
            { id: "1", text: "Push & go" },
            { id: "2", text: "Pop" },
          ],
        },
        answer: { right: ["2"], explanation: "It **pops**." },
      },
    });
    expect(choicesOf(imported, 1)).toEqual(["*a", "*b", "c"]);
    expect(choicesOf(imported, 2)).toEqual(["*True", "False"]);
    expect(contentOf(imported, 3).answer).toEqual({
      blanks: [{ accepted: ["9.8"], tolerance: 0.1 }],
    });
    expect(contentOf(imported, 4)).toMatchObject({
      body: {
        left: [{ text: "Stack" }, { text: "Queue" }],
        right: [{}, {}, {}],
      },
      answer: { pairs: { "1": "1", "2": "2" } },
    });
    expect(contentOf(imported, 5)).toMatchObject({
      text: "A stack is ___ in, ___ out",
      answer: {
        blanks: [
          { accepted: ["last", "LAST"] },
          { accepted: ["1"], tolerance: 0.5 },
        ],
      },
    });
    expect(imported.questions.slice(6).map(({ problems }) => problems)).toEqual(
      [[], ['Questions of the type "ddimageortext" cannot be taken']],
    );
  });

  it("survives a broken file", () => {
    expect(
      readQuizXml("<quiz><question type='essay'><name>").questions,
    ).toHaveLength(1);
    expect(readQuizXml("nothing").questions).toEqual([]);
  });
});

describe("whatever is pasted", () => {
  it.each([
    ["cells", "Question\tA\tB\tAnswer\nReal?\tyes\tno\tA"],
    ["CSV", "question,a,b,answer\nReal?,yes,no,A"],
    ["text", "1. Real?\na) yes\nb) no\nAns: a"],
  ])("is recognised: %s", (_, content) => {
    expect(choicesOf(readPasted(content))).toEqual(["*yes", "no"]);
  });

  it("is read quickly, also when it is long or strange", () => {
    const long = Array.from(
      { length: 500 },
      (_, i) => `${i + 1}. Question ${i}?\nA) one\nB) two\nAnswer: B`,
    ).join("\n");
    const begin = performance.now();
    expect(readPasted(long).questions).toHaveLength(500);
    for (const strange of [
      "(".repeat(20_000),
      "a) ".repeat(10_000),
      "1 ".repeat(20_000),
      " ".repeat(50_000) + "x",
      "_ ".repeat(20_000),
      "<".repeat(20_000),
      "Answers: " + "1-a ".repeat(5_000) + "?",
    ])
      readPasted(strange);
    expect(performance.now() - begin).toBeLessThan(3_000);
  });
});
