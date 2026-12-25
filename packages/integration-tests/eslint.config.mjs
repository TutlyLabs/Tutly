import baseConfig from "@tutly/eslint-config/library";

/** @type {import("eslint").Linter.Config[]} */
const config = [
  ...baseConfig,
  {
    files: ["src/**/*.ts"],
    rules: {
      "no-undef": "off",
      "turbo/no-undeclared-env-vars": "off",
    },
  },
];

export default config;
