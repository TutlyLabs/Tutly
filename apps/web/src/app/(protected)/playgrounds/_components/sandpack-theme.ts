import type { SandpackThemeProp } from "@codesandbox/sandpack-react";

/**
 * The rest comes from the library's own themes, chosen by this colour. By name
 * it would put the class `dark` on its wrapper, and inside that the dark
 * colours of today's look start again.
 */
const THEMES: Record<"light" | "dark", SandpackThemeProp> = {
  light: { colors: { surface1: "#ffffff" } },
  dark: { colors: { surface1: "#151515" } },
};

export const sandpackThemeOf = (resolved: string | undefined) =>
  THEMES[resolved === "dark" ? "dark" : "light"];
