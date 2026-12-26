"use client";

import { CodeBlock } from "@tiptap/extension-code-block";
import {
  NodeViewContent,
  NodeViewWrapper,
  ReactNodeViewRenderer,
} from "@tiptap/react";

import { CopyCode } from "@/components/CodeBlock";

const CodeView = () => (
  <NodeViewWrapper data-slot="code" className="group/code relative">
    <pre className="pointer-coarse:pr-12">
      <NodeViewContent<"code"> as="code" />
    </pre>
    <div contentEditable={false}>
      <CopyCode isDark />
    </div>
  </NodeViewWrapper>
);

/** Code in a text, with the sign to copy it. */
export const CodeWithCopy = CodeBlock.extend({
  addNodeView: () => ReactNodeViewRenderer(CodeView),
});
