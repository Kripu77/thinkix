import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import { noSlopComments } from "./scripts/no-slop-comments.mjs";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "components/**",
    "next-env.d.ts",
    "scratch/**",
    "coverage/**",
    "playwright-report/**",
    "test-results/**"
  ]),
  {
    plugins: { thinkix: { rules: { "no-slop-comments": noSlopComments } } },
    rules: { "thinkix/no-slop-comments": "error" },
  },
  {
    ignores: ["**/*.d.ts"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: "VariableDeclaration[kind=/^(let|var)$/]",
          message: "Use const. Return the value from a function, or build it with map, filter or reduce.",
        },
      ],
    },
  },
  {
    ignores: ["app/api/sync/store.ts", "tests/integration/sync.test.ts"],
    rules: {
      "no-restricted-imports": ["error", {
        patterns: [{ group: ["**/sync-schema"], message: "Go through app/api/sync/store.ts, which checks the owner." }],
      }],
    },
  },
  {
    files: ["features/board/plugins/add-image-renderer.tsx"],
    rules: {
      "jsx-a11y/alt-text": "off",
    },
  },
  {
    files: ["features/board/plugins/add-image-renderer.tsx", "features/collaboration/components/collaboration-status-bar.tsx", "packages/collaboration/src/components/cursor-overlay.tsx"],
    rules: {
      "@next/next/no-img-element": "off",
    },
  },
]);

export default eslintConfig;
