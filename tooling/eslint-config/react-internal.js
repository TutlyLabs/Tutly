import js from "@eslint/js";
import eslintConfigPrettier from "eslint-config-prettier";
import turboPlugin from "eslint-config-turbo/flat";
import globals from "globals";
import tseslint from "typescript-eslint";

/**
 * Shared ESLint configuration for internal React library packages.
 * @type {import("eslint").Linter.Config[]}
 */
export default [
  js.configs.recommended,
  ...tseslint.configs.recommended,
  eslintConfigPrettier,
  ...turboPlugin,
  {
    languageOptions: {
      globals: {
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
    ignores: ["**/node_modules/", "**/dist/", "**/.*.js"],
  },
];
