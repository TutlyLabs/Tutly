// @vitest-environment happy-dom
import type { Content } from "@tiptap/react";
import { EditorContent, useEditor } from "@tiptap/react";
import { StarterKit } from "@tiptap/starter-kit";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { MessageText } from "./chat/MessageText";
import { CodeBlock } from "./CodeBlock";
import MarkdownPreview from "./MarkdownPreview";
import { CodeWithCopy } from "./tiptap-node/code-block-node/code-with-copy";

const check = vi.hoisted(() => vi.fn());
vi.mock("@tutly/ui/toast", () => ({ toast: { check } }));

const writeText = vi.fn();
let root: Root;
const show = (node: ReactNode) => act(async () => root.render(node));
const signs = () => [
  ...document.querySelectorAll<HTMLElement>('[aria-label="Copy the code"]'),
];
const press = (index = 0) => act(async () => signs()[index]!.click());
const said = () => document.querySelector('[role="status"]')!.textContent;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.useFakeTimers();
  writeText.mockReset().mockResolvedValue(undefined);
  check.mockReset();
  vi.spyOn(navigator, "clipboard", "get").mockReturnValue({
    writeText,
  } as unknown as Clipboard);
  document.documentElement.dataset.look = "new";
  const place = document.createElement("div");
  document.body.replaceChildren(place);
  root = createRoot(place);
});
afterEach(async () => {
  await act(async () => root.unmount());
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  delete document.documentElement.dataset.look;
});

const numbered = (
  <CodeBlock>
    <pre>{"1\n2"}</pre>
    <pre>
      <code>{"let a = 1;\n  a++;\n"}</code>
    </pre>
  </CodeBlock>
);

it("copies the code without the numbers, and shows it for a moment", async () => {
  await show(numbered);
  await press();
  expect(writeText).toHaveBeenCalledExactlyOnceWith("let a = 1;\n  a++;");
  expect(said()).toBe("Copied");
  expect(check).not.toHaveBeenCalled();
  await act(async () => vi.runAllTimers());
  expect(said()).toBe("");
});

it("selects the code and says so when copying is refused", async () => {
  writeText.mockRejectedValue(new DOMException("no", "NotAllowedError"));
  await show(numbered);
  await press();
  expect(said()).toBe("");
  expect(window.getSelection()!.toString()).toContain("a++;");
  expect(window.getSelection()!.toString()).not.toContain("2");
  expect(check).toHaveBeenCalledOnce();
});

it("does the same where there is no clipboard at all", async () => {
  vi.spyOn(navigator, "clipboard", "get").mockReturnValue(
    undefined as unknown as Clipboard,
  );
  await show(numbered);
  await press();
  expect(check).toHaveBeenCalledOnce();
});

it("stands at every block of a message", async () => {
  await show(<MessageText content={"Try\n```\none\n```\nor\n```\ntwo\n```"} />);
  expect(signs()).toHaveLength(2);
  await press(1);
  expect(writeText).toHaveBeenCalledExactlyOnceWith("two");
});

it("stands once at the code of a text, not at a word in it", async () => {
  await show(
    <MarkdownPreview content={"Use `a`:\n\n```js\nlet a = 1;\n```"} />,
  );
  expect(signs()).toHaveLength(1);
  expect(document.querySelector(".copied")).toBeNull();
  await press();
  expect(writeText).toHaveBeenCalledExactlyOnceWith("let a = 1;");
});

it("leaves today's look as it is", async () => {
  document.documentElement.dataset.look = "today";
  await show(<MarkdownPreview content={"```js\nlet a = 1;\n```"} />);
  expect(signs()).toHaveLength(0);
  expect(document.querySelector("pre > .copied")).not.toBeNull();
  expect(document.querySelector("[data-slot=code]")).toBeNull();
});

it("stands in a text of the editor, and changes nothing in what is saved", async () => {
  const content: Content = {
    type: "doc",
    content: [
      {
        type: "codeBlock",
        attrs: { language: null },
        content: [{ type: "text", text: "<p>\n  Hi\n</p>" }],
      },
    ],
  };
  let saved: unknown;
  const Note = () => {
    const editor = useEditor({
      immediatelyRender: false,
      extensions: [StarterKit.configure({ codeBlock: false }), CodeWithCopy],
      content,
    });
    saved = editor?.getJSON().content?.[0];
    return <EditorContent editor={editor} />;
  };
  await show(<Note />);
  await act(async () => vi.runAllTimers());
  expect(signs()).toHaveLength(1);
  await press();
  expect(writeText).toHaveBeenCalledExactlyOnceWith("<p>\n  Hi\n</p>");
  expect(saved).toEqual(content.content![0]);
});
