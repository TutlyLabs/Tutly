"use client";

import { Minus, Plus } from "lucide-react";
import { useTheme } from "next-themes";
import { useId } from "react";

import { Button } from "@tutly/ui/button";
import { Row, Rows } from "@tutly/ui/row";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@tutly/ui/select";
import { Switch } from "@tutly/ui/switch";
import { toast } from "@tutly/ui/toast";

import {
  resetEditorPrefs,
  setEditorPrefs,
  useEditorPrefs,
} from "../ide/editorPrefs";
import { useIDE } from "../ide/ideStore";

const SMALLEST = 10;
const LARGEST = 24;

/** The few choices somebody needs. What was chosen before still counts. */
export function EditorSettings() {
  const { resolvedTheme, setTheme } = useTheme();
  const { state, toggleBottom, togglePreview, setBottomPosition } = useIDE();
  const { fontSize, tabSize, wordWrap } = useEditorPrefs();
  const id = useId();
  const hasResult = state.preview.visible;
  const isOpen = !state.bottomPanel.collapsed;

  const resize = (by: number) =>
    setEditorPrefs({
      fontSize: Math.min(LARGEST, Math.max(SMALLEST, fontSize + by)),
    });
  const startAgain = () => {
    resetEditorPrefs();
    setBottomPosition("preview");
    if (!hasResult) togglePreview();
    if (isOpen) toggleBottom();
    toast.done("Our settings are back");
  };

  const choice = (
    name: string,
    title: string,
    isOn: boolean,
    onChange: (isOn: boolean) => void,
  ) => (
    <Row title={<label htmlFor={`${id}-${name}`}>{title}</label>}>
      <Switch id={`${id}-${name}`} checked={isOn} onCheckedChange={onChange} />
    </Row>
  );

  return (
    <section
      aria-label="Settings"
      className="flex h-full flex-col overflow-y-auto"
    >
      <h2 className="text-small text-muted-foreground flex h-9 shrink-0 items-center border-b px-2.5 font-medium">
        Settings
      </h2>
      <div className="px-4 pt-1 pb-5">
        <Rows>
          {choice("dark", "Dark", resolvedTheme === "dark", (isDark) =>
            setTheme(isDark ? "dark" : "light"),
          )}
          <Row title="Letter size">
            <div className="-mr-2 flex items-center">
              <Button
                variant="ghost"
                size="sm"
                aria-label="Smaller"
                disabled={fontSize <= SMALLEST}
                onClick={() => resize(-1)}
              >
                <Minus />
              </Button>
              <output className="text-small min-w-6 text-center tabular-nums">
                {fontSize}
              </output>
              <Button
                variant="ghost"
                size="sm"
                aria-label="Larger"
                disabled={fontSize >= LARGEST}
                onClick={() => resize(1)}
              >
                <Plus />
              </Button>
            </div>
          </Row>
          <Row title={<label htmlFor={`${id}-tab`}>Tab size</label>}>
            <Select
              value={String(tabSize)}
              onValueChange={(size) =>
                setEditorPrefs({ tabSize: Number(size) })
              }
            >
              <SelectTrigger id={`${id}-tab`} size="sm" className="w-18">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {["2", "4", "8"].map((size) => (
                  <SelectItem key={size} value={size}>
                    {size}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Row>
          {choice("wrap", "Break long lines", wordWrap, (isOn) =>
            setEditorPrefs({ wordWrap: isOn }),
          )}
          {choice("result", "Show the result", hasResult, togglePreview)}
          {choice("console", "Open the console", isOpen, toggleBottom)}
        </Rows>
        <Button
          variant="secondary"
          className="mt-5 w-full"
          onClick={startAgain}
        >
          Start again with ours
        </Button>
        <p className="text-muted-foreground text-small mt-2">
          Also for what you changed here before. Light or dark stays.
        </p>
      </div>
    </section>
  );
}
