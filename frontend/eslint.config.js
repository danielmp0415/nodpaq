import js from "@eslint/js";
import tseslint from "typescript-eslint";
import reactHooks from "eslint-plugin-react-hooks";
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
  { ignores: ["dist", "coverage", "*.config.*", "public"] }, // public/: se sirve tal cual (sw.js es JS de navegador, sin tsconfig)
  js.configs.recommended,
  ...tseslint.configs.recommendedTypeChecked,
  reactHooks.configs.flat.recommended,
  {
    languageOptions: {
      globals: globals.browser,
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: calidad,
  },
  { files: ["**/*.test.tsx"], rules: { "max-lines-per-function": "off" } },
);
