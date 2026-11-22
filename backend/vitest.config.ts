import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    coverage: {
      include: ["src/**/*.ts"],
      exclude: ["src/index.ts", "src/**/*.test.ts"],
      reporter: ["text", "lcov"], // lcov lo lee SonarQube
      thresholds: { lines: 80, functions: 80, branches: 80, statements: 80 },
    },
  },
});
