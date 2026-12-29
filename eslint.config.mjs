import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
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
