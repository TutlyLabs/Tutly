// @vitest-environment happy-dom
import { Editor, Node } from "@tiptap/core";
import { StarterKit } from "@tiptap/starter-kit";
import { describe, expect, it, vi } from "vitest";

import { createNoteDraft } from "./note-draft";
import type { NoteNode } from "./note-files";
import { createNoteUploads, type NoteServer } from "./note-uploads";

const NoteFileBlock = Node.create({
  name: "noteFile",
  group: "block",
  atom: true,
  addAttributes: () => ({ file: { default: null }, upload: { default: null } }),
  renderHTML: () => ["div"],
});

const line = (words?: string): NoteNode => ({
  type: "paragraph",
  ...(words && { content: [{ type: "text", text: words }] }),
});
const open = (...content: NoteNode[]) =>
  new Editor({
    extensions: [StarterKit.configure({ trailingNode: false }), NoteFileBlock],
    content: { type: "doc", content },
  });
/** "Above | [sheet.pdf] | " */
const shape = (editor: Editor) => {
  const document: unknown = editor.getJSON();
  return ((document as NoteNode).content ?? [])
    .map(({ type, attrs, content }) => {
      if (type !== "noteFile")
        return content?.map((part) => part.text).join("") ?? "";
      const file = attrs?.file as { name: string } | null;
      return `[${file?.name ?? "on its way"}]`;
    })
    .join(" | ");
};

function setUp() {
  const network = { isOn: true };
  const arrive: (() => void)[] = [];
  const server: NoteServer = {
    request: vi.fn(async (file: File) => ({ fileId: file.name, url: "/up" })),
    transfer: vi.fn(
      (_target, _file, onProgress) =>
        new Promise<void>((resolve, reject) => {
          onProgress(0.62);
          arrive.push(() =>
            network.isOn ? resolve() : reject(new Error("Network error")),
          );
        }),
    ),
    complete: vi.fn(async () => null),
  };
  const uploads = createNoteUploads(() => network.isOn);
  const send = (draft: ReturnType<typeof createNoteDraft>, name: string) =>
    uploads.start({
      file: new File(["words"], name, { type: "text/plain" }),
      noteOf: "class-1",
      draft,
      server,
    });
  /** The bytes that are on their way are there, or the network went. */
  const land = async () => {
    await vi.waitFor(() => expect(arrive.length).toBeGreaterThan(0));
    arrive.splice(0).forEach((end) => end());
    await new Promise((resolve) => setTimeout(resolve));
  };
  return { network, server, uploads, send, land };
}

describe("a file on its way into a note", () => {
  it("keeps its place while one writes on", async () => {
    const { uploads, send, land } = setUp();
    const editor = open(line("Above"), line("Below"));
    const draft = createNoteDraft("");
    draft.open(editor);
    editor.commands.setTextSelection(3);

    send(draft, "sheet.txt");
    expect(shape(editor)).toBe("Above | [on its way] |  | Below");
    await vi.waitFor(() => expect(uploads.list()[0]?.percent).toBe(62));
    editor.commands.insertContent("Go on");
    editor.commands.insertContentAt(1, "Far ");
    await land();
    expect(shape(editor)).toBe("Far Above | [sheet.txt] | Go on | Below");
    expect(uploads.list()).toEqual([]);
  });

  it("puts several below each other, before the empty line", () => {
    const { send } = setUp();
    const editor = open(line());
    const draft = createNoteDraft("");
    draft.open(editor);
    send(draft, "one.txt");
    send(draft, "two.txt");
    expect(shape(editor)).toBe("[on its way] | [on its way] | ");
    editor.commands.insertContent("Then");
    expect(shape(editor)).toBe("[on its way] | [on its way] | Then");
  });

  it("stays away when somebody took it out meanwhile", async () => {
    const { uploads, send, land } = setUp();
    const editor = open(line("Above"));
    const draft = createNoteDraft("");
    draft.open(editor);
    send(draft, "sheet.txt");
    editor.commands.setContent({ type: "doc", content: [line("New")] });
    await land();
    expect(shape(editor)).toBe("New");
    expect(uploads.list()).toEqual([]);
  });

  it("arrives in the note after the page was left", async () => {
    const { uploads, send, land } = setUp();
    const editor = open(line("Above"));
    const draft = createNoteDraft("");
    const save = vi.fn(async (_text: unknown) => undefined);
    draft.saveWith(save);
    const leave = draft.open(editor);
    send(draft, "sheet.txt");
    draft.write(editor.getJSON());
    leave();
    await draft.flush();
    expect(JSON.stringify(save.mock.lastCall)).not.toContain("noteFile");
    expect(uploads.draftOf("class-1")).toBe(draft);

    await land();
    await vi.waitFor(() => expect(save).toHaveBeenCalledTimes(2));
    const saved = JSON.stringify(save.mock.lastCall);
    expect(saved).toContain('"text":"Above"');
    expect(saved).toContain('"fileId":"sheet.txt"');
    expect(uploads.draftOf("class-1")).toBeUndefined();
  });

  it("waits for the network and then goes up by itself", async () => {
    const { network, server, uploads, send, land } = setUp();
    const editor = open(line());
    const draft = createNoteDraft("");
    draft.open(editor);
    send(draft, "sheet.txt");
    network.isOn = false;
    await land();
    expect(uploads.list()[0]?.state).toBe("WAITING");
    network.isOn = true;
    uploads.goOn();
    await land();
    expect(shape(editor)).toBe("[sheet.txt] | ");
    // The same place on the server, not a second file.
    expect(server.request).toHaveBeenCalledTimes(1);
  });

  it("can be tried again when the server refused it", async () => {
    const { server, uploads, send, land } = setUp();
    const editor = open(line());
    const draft = createNoteDraft("");
    draft.open(editor);
    vi.mocked(server.request).mockRejectedValueOnce(new Error("Too busy"));
    const id = send(draft, "sheet.txt");
    await vi.waitFor(() => expect(uploads.list()[0]?.state).toBe("FAILED"));
    void uploads.retry(id);
    await land();
    expect(shape(editor)).toBe("[sheet.txt] | ");
  });
});
