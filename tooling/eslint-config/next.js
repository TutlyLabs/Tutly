import js from "@eslint/js";
import nextVitals from "eslint-config-next/core-web-vitals";
import eslintConfigPrettier from "eslint-config-prettier";
import turboPlugin from "eslint-config-turbo/flat";
import globals from "globals";
import tseslint from "typescript-eslint";

/**
 * Shared ESLint configuration for Next.js applications.
 * @type {import("eslint").Linter.Config[]}
 */
export default [
  js.configs.recommended,
  ...tseslint.configs.recommended,
  eslintConfigPrettier,
  ...turboPlugin,
  ...nextVitals,
  {
    languageOptions: {
      globals: {
        ...globals.node,
        ...globals.browser,
        React: true,
        JSX: true,
      },
    },
  },
  {
    files: ["**/*.ts", "**/*.tsx"],
    languageOptions: {
      parser: tseslint.parser,
    },
    rules: {
      "no-undef": "off",
    },
  },
  {
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex:
                "^(sonner|react-hot-toast|react-toastify|(react|canvas)-confetti)$",
              message:
                "Use `toast` from @tutly/ui/toast or `useCelebration` from @tutly/ui/celebrate.",
            },
          ],
        },
      ],
      "no-restricted-syntax": [
        "error",
        {
          selector:
            "CallExpression[callee.object.name='toast'] > Literal[value=/successfully|!$|^(Failed|Error|Please)\\b/]",
          message:
            'Say it plainly: toast.saved("profile"), toast.failed("save the name").',
        },
      ],
    },
  },
  {
    ignores: ["**/node_modules/", "**/.next/", "**/.*.js"],
  },
];
