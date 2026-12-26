"use client";

import * as React from "react";
import type { Content, Editor, JSONContent } from "@tiptap/react";
import { EditorContent, EditorContext, useEditor } from "@tiptap/react";

// --- Tiptap Core Extensions ---
import { StarterKit } from "@tiptap/starter-kit";
import { Image } from "@tiptap/extension-image";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { TextAlign } from "@tiptap/extension-text-align";
import { Typography } from "@tiptap/extension-typography";
import { Highlight } from "@tiptap/extension-highlight";
import { Subscript } from "@tiptap/extension-subscript";
import { Superscript } from "@tiptap/extension-superscript";
import { Selection } from "@tiptap/extensions";

// --- UI Primitives ---
import { Button } from "@/components/tiptap-ui-primitive/button";
import {
  Toolbar,
  ToolbarGroup,
  ToolbarSeparator,
} from "@/components/tiptap-ui-primitive/toolbar";

// --- Tiptap Node ---
import { ImageUploadNode } from "@/components/tiptap-node/image-upload-node/image-upload-node-extension";
import { HorizontalRule } from "@/components/tiptap-node/horizontal-rule-node/horizontal-rule-node-extension";
import { ImageResize } from "@/components/tiptap-node/image-resize";
import { VideoTime } from "@/components/tiptap-node/video-time-node/video-time-node-extension";
import "@/components/tiptap-node/blockquote-node/blockquote-node.scss";
import "@/components/tiptap-node/code-block-node/code-block-node.scss";
import "@/components/tiptap-node/horizontal-rule-node/horizontal-rule-node.scss";
import "@/components/tiptap-node/list-node/list-node.scss";
import "@/components/tiptap-node/image-node/image-node.scss";
import "@/components/tiptap-node/image-resize/image-resize.scss";
import "@/components/tiptap-node/heading-node/heading-node.scss";
import "@/components/tiptap-node/paragraph-node/paragraph-node.scss";

// --- Tiptap UI ---
import { HeadingDropdownMenu } from "@/components/tiptap-ui/heading-dropdown-menu";
import { ImageUploadButton } from "@/components/tiptap-ui/image-upload-button";
import { ListDropdownMenu } from "@/components/tiptap-ui/list-dropdown-menu";
import { BlockquoteButton } from "@/components/tiptap-ui/blockquote-button";
import { CodeBlockButton } from "@/components/tiptap-ui/code-block-button";
import {
  ColorHighlightPopover,
  ColorHighlightPopoverContent,
  ColorHighlightPopoverButton,
} from "@/components/tiptap-ui/color-highlight-popover";
import {
  LinkPopover,
  LinkContent,
  LinkButton,
} from "@/components/tiptap-ui/link-popover";
import { MarkButton } from "@/components/tiptap-ui/mark-button";
import { TextAlignButton } from "@/components/tiptap-ui/text-align-button";
import { UndoRedoButton } from "@/components/tiptap-ui/undo-redo-button";

// --- Icons ---
import { ArrowLeftIcon } from "@/components/tiptap-icons/arrow-left-icon";
import { HighlighterIcon } from "@/components/tiptap-icons/highlighter-icon";
import { LinkIcon } from "@/components/tiptap-icons/link-icon";

// --- Hooks ---
import { useIsMobile } from "@tutly/hooks";
import { useWindowSize } from "@tutly/hooks";
import { useCursorVisibility } from "@/hooks/use-cursor-visibility";

// --- Lib ---
import { htmlOfOldText } from "@/lib/old-text";
import {
  useImageUploadNodeManager,
  useTiptapFileUpload,
  MAX_FILE_SIZE,
  type FileUploadOptions,
} from "@/lib/tiptap-file-upload";

// --- Styles ---
import "./styles.scss";

// --- Utils ---
import { cn } from "@tutly/utils";
import type { Prisma } from "@tutly/db/browser";

/** The document in it, if this is one. */
function documentIn(text: string): JSONContent | null {
  try {
    const parsed: unknown = JSON.parse(text);
    return typeof parsed === "object" &&
      parsed !== null &&
      "type" in parsed &&
      parsed.type === "doc"
      ? (parsed as JSONContent)
      : null;
  } catch {
    return null;
  }
}

export interface RichTextEditorProps {
  onChange: (jsonValue: string) => void;
  initialValue?: string | Prisma.JsonValue;
  height?: string;
  allowUpload?: boolean;
  fileUploadOptions?: FileUploadOptions;
  readonly?: boolean;
  /** For a narrow place: the usual buttons only, and as high as the place. */
  compact?: boolean;
  className?: string;
  /** To insert something from outside. `null` when the editor is gone. */
  onEditor?: (editor: Editor | null) => void;
}

const CompactToolbarContent = ({
  onLinkClick,
  isMobile,
  allowUpload,
}: {
  onLinkClick: () => void;
  isMobile: boolean;
  allowUpload: boolean;
}) => (
  <ToolbarGroup>
    <HeadingDropdownMenu levels={[1, 2, 3, 4]} portal={isMobile} />
    <MarkButton type="bold" />
    <MarkButton type="italic" />
    <ListDropdownMenu
      types={["bulletList", "orderedList", "taskList"]}
      portal={isMobile}
    />
    <CodeBlockButton />
    {isMobile ? <LinkButton onClick={onLinkClick} /> : <LinkPopover />}
    {allowUpload && <ImageUploadButton />}
  </ToolbarGroup>
);

const MainToolbarContent = ({
  onHighlighterClick,
  onLinkClick,
  isMobile,
  allowUpload = false,
}: {
  onHighlighterClick: () => void;
  onLinkClick: () => void;
  isMobile: boolean;
  allowUpload?: boolean;
}) => {
  return (
    <>
      <ToolbarGroup>
        <UndoRedoButton action="undo" />
        <UndoRedoButton action="redo" />
      </ToolbarGroup>

      <ToolbarSeparator />

      <ToolbarGroup>
        <HeadingDropdownMenu levels={[1, 2, 3, 4]} portal={isMobile} />
        <ListDropdownMenu
          types={["bulletList", "orderedList", "taskList"]}
          portal={isMobile}
        />
        <BlockquoteButton />
        <CodeBlockButton />
      </ToolbarGroup>

      <ToolbarSeparator />

      <ToolbarGroup>
        <MarkButton type="bold" />
        <MarkButton type="italic" />
        <MarkButton type="strike" />
        <MarkButton type="code" />
        <MarkButton type="underline" />
        {!isMobile ? (
          <ColorHighlightPopover />
        ) : (
          <ColorHighlightPopoverButton onClick={onHighlighterClick} />
        )}
        {!isMobile ? <LinkPopover /> : <LinkButton onClick={onLinkClick} />}
      </ToolbarGroup>

      <ToolbarSeparator />

      <ToolbarGroup>
        <MarkButton type="superscript" />
        <MarkButton type="subscript" />
      </ToolbarGroup>

      <ToolbarSeparator />

      <ToolbarGroup>
        <TextAlignButton align="left" />
        <TextAlignButton align="center" />
        <TextAlignButton align="right" />
        <TextAlignButton align="justify" />
      </ToolbarGroup>

      {allowUpload && (
        <>
          <ToolbarSeparator />
          <ToolbarGroup>
            <ImageUploadButton text="Add" />
          </ToolbarGroup>
        </>
      )}

      {isMobile && <ToolbarSeparator />}
    </>
  );
};

const MobileToolbarContent = ({
  type,
  onBack,
}: {
  type: "highlighter" | "link";
  onBack: () => void;
}) => (
  <>
    <ToolbarGroup>
      <Button data-style="ghost" onClick={onBack}>
        <ArrowLeftIcon className="tiptap-button-icon" />
        {type === "highlighter" ? (
          <HighlighterIcon className="tiptap-button-icon" />
        ) : (
          <LinkIcon className="tiptap-button-icon" />
        )}
      </Button>
    </ToolbarGroup>

    <ToolbarSeparator />

    {type === "highlighter" ? (
      <ColorHighlightPopoverContent />
    ) : (
      <LinkContent />
    )}
  </>
);

export default function RichTextEditor({
  onChange,
  initialValue,
  height = "300px",
  allowUpload = false,
  fileUploadOptions,
  readonly = false,
  compact = false,
  className,
  onEditor,
}: RichTextEditorProps) {
  const { initialContent, isOldText } = React.useMemo((): {
    initialContent: Content;
    isOldText: boolean;
  } => {
    if (typeof initialValue !== "string")
      return {
        initialContent: (initialValue ?? "") as Content,
        isOldText: false,
      };
    const saved = documentIn(initialValue);
    if (saved || initialValue.trim() === "")
      return { initialContent: saved ?? "", isOldText: false };
    return { initialContent: htmlOfOldText(initialValue), isOldText: true };
  }, [initialValue]);

  const isMobile = useIsMobile();
  const { height: windowHeight } = useWindowSize();
  const [mobileView, setMobileView] = React.useState<
    "main" | "highlighter" | "link"
  >("main");
  const toolbarRef = React.useRef<HTMLDivElement>(null);
  const { triggerImageUpload } = useImageUploadNodeManager(fileUploadOptions);
  const { uploadFile } = useTiptapFileUpload(fileUploadOptions);

  const customUploadFile = React.useCallback(
    async (
      file: File,
      onProgress?: (event: { progress: number }) => void,
      abortSignal?: AbortSignal,
    ): Promise<string> => {
      if (fileUploadOptions?.onUpload) {
        await fileUploadOptions.onUpload(file);
        return URL.createObjectURL(file);
      }

      return uploadFile(file, onProgress, abortSignal);
    },
    [uploadFile, fileUploadOptions],
  );

  const editor = useEditor({
    immediatelyRender: false,
    shouldRerenderOnTransaction: false,
    editable: !readonly,
    editorProps: {
      attributes: {
        autocomplete: "off",
        autocorrect: "off",
        autocapitalize: "off",
        "aria-label": readonly
          ? "Read-only content area."
          : "Main content area, start typing to enter text.",
        class: "simple-editor",
      },
    },
    extensions: [
      StarterKit.configure({
        horizontalRule: false,
        link: {
          openOnClick: false,
          enableClickSelection: true,
        },
      }),
      HorizontalRule,
      TextAlign.configure({ types: ["heading", "paragraph"] }),
      TaskList,
      TaskItem.configure({ nested: true }),
      Highlight.configure({ multicolor: true }),
      Image,
      ImageResize,
      Typography,
      Superscript,
      Subscript,
      Selection,
      VideoTime,
      ...(allowUpload
        ? [
            ImageUploadNode.configure({
              accept: fileUploadOptions?.allowedExtensions
                ? fileUploadOptions.allowedExtensions
                    .map((ext) => `image/${ext}`)
                    .join(",")
                : "image/*",
              maxSize: MAX_FILE_SIZE,
              limit: 3,
              upload: customUploadFile,
              onError: (error) => console.error("Upload failed:", error),
            }),
          ]
        : []),
    ],
    content: initialContent,
    onUpdate: ({ editor }) => {
      const json = editor.getJSON();
      onChange(JSON.stringify(json));
    },
  });

  React.useEffect(() => {
    if (readonly && editor && !editor.isDestroyed) {
      editor.commands.setContent(initialContent, { emitUpdate: false });
    }
  }, [editor, readonly, initialContent]);

  React.useEffect(() => {
    onEditor?.(editor);
    return () => onEditor?.(null);
  }, [editor, onEditor]);

  const rect = useCursorVisibility({
    editor,
    overlayHeight: toolbarRef.current?.getBoundingClientRect().height ?? 0,
  });

  React.useEffect(() => {
    if (!isMobile && mobileView !== "main") {
      setMobileView("main");
    }
  }, [isMobile, mobileView]);

  React.useEffect(() => {
    if (!editor) return;

    const handlePaste = (event: ClipboardEvent) => {
      if (!allowUpload) return;

      const items = event.clipboardData?.items;
      if (!items) return;

      const imageFiles: File[] = [];

      for (let i = 0; i < items.length; i++) {
        const item = items[i];

        if (item.type.startsWith("image/")) {
          event.preventDefault();

          const file = item.getAsFile();
          if (file) {
            imageFiles.push(file);
          }
        }
      }

      if (imageFiles.length > 0) {
        triggerImageUpload(editor, imageFiles);
      }
    };

    const editorElement = editor.view.dom;
    editorElement.addEventListener("paste", handlePaste);

    return () => {
      editorElement.removeEventListener("paste", handlePaste);
    };
  }, [editor, triggerImageUpload, allowUpload]);

  return (
    <div
      className={cn(
        "flex w-full flex-col overflow-hidden",
        !readonly && "rounded-md border",
        className,
      )}
    >
      <EditorContext.Provider value={{ editor }}>
        {!readonly && (
          <Toolbar
            ref={toolbarRef}
            style={{
              ...(isMobile
                ? {
                    bottom: `calc(100% - ${windowHeight - rect.y}px)`,
                  }
                : {}),
            }}
          >
            {mobileView === "main" && compact ? (
              <CompactToolbarContent
                onLinkClick={() => setMobileView("link")}
                isMobile={isMobile}
                allowUpload={allowUpload}
              />
            ) : mobileView === "main" ? (
              <MainToolbarContent
                onHighlighterClick={() => setMobileView("highlighter")}
                onLinkClick={() => setMobileView("link")}
                isMobile={isMobile}
                allowUpload={allowUpload}
              />
            ) : (
              <MobileToolbarContent
                type={mobileView === "highlighter" ? "highlighter" : "link"}
                onBack={() => setMobileView("main")}
              />
            )}
          </Toolbar>
        )}

        {isOldText && !readonly && (
          <p className="text-muted-foreground border-b px-3 py-2 text-sm">
            This text is from the old editor. Check how it looks before you save
            it.
          </p>
        )}

        <div className={cn("relative", compact && "flex flex-1 flex-col")}>
          <EditorContent
            editor={editor}
            role="presentation"
            className={cn(
              "p-1 outline-none",
              "overflow-y-auto",
              !readonly && "rounded-b-md border-t-0",
              "bg-background text-foreground",
              "focus:outline-none",
              "simple-editor-content",
              compact && "is-compact flex-1",
              height,
            )}
          />
        </div>
      </EditorContext.Provider>
    </div>
  );
}
