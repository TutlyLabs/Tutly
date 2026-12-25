import { useCallback, useEffect, useRef } from "react";

export interface TextEditor {
  getValue(): string;
  setValue(text: string): void;
  getModel(): { getFullModelRange(): unknown } | null;
  executeEdits(source: string, edits: unknown[]): unknown;
  pushUndoStop(): unknown;
}

// The page can answer with an older text while someone types on. Only a text
// the editor never sent may replace what is on the screen.
export function useEditorText(
  value: string,
  readOnly: boolean,
  send: (text: string) => void,
) {
  const editor = useRef<TextEditor | null>(null);
  const latest = useRef({ value, readOnly });
  const sent = useRef([value]);
  const replacing = useRef(false);

  const replace = useCallback(() => {
    const target = editor.current;
    const { value: text, readOnly: locked } = latest.current;
    sent.current = [text];
    if (!target || target.getValue() === text) return;
    replacing.current = true;
    if (locked) {
      target.setValue(text);
    } else {
      target.executeEdits("", [
        {
          range: target.getModel()?.getFullModelRange(),
          text,
          forceMoveMarkers: true,
        },
      ]);
      target.pushUndoStop();
    }
    replacing.current = false;
  }, []);

  useEffect(() => {
    latest.current = { value, readOnly };
    const answered = sent.current.lastIndexOf(value);
    if (answered < 0) replace();
    else sent.current.splice(0, answered);
  });

  const onMount = useCallback(
    (mounted: TextEditor) => {
      editor.current = mounted;
      replace();
    },
    [replace],
  );

  const onChange = useCallback(
    (text = "") => {
      if (readOnly || replacing.current) return;
      sent.current.push(text);
      send(text);
    },
    [readOnly, send],
  );

  return { onMount, onChange };
}
