import js from "@eslint/js";
import tseslint from "typescript-eslint";
import globals from "globals";

// Reglas de calidad del proyecto: si fallan, falla la CI.
const calidad = {
  "max-lines-per-function": ["error", { max: 30, skipBlankLines: true, skipComments: true }],
  complexity: ["error", 10],
  "max-depth": ["error", 3],
  "max-params": ["error", 3],
  "@typescript-eslint/no-explicit-any": "error",
  "@typescript-eslint/no-floating-promises": "error",
};

export default tseslint.config(
  { ignores: ["dist", "coverage", "*.config.*", ".stryker-tmp", "reports"] },
  js.configs.recommended,
  ...tseslint.configs.recommendedTypeChecked,
  {
    languageOptions: {
      globals: globals.node,
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: calidad,
  },
  { files: ["**/*.test.ts"], rules: { "max-lines-per-function": "off" } },
);
