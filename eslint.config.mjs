import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      // Inherited code types much of its GeoJSON / feed handling as `any`.
      // Kept visible as a warning and paid down gradually; CI fails on errors.
      "@typescript-eslint/no-explicit-any": "warn",
    },
  },
  {
    // The intel service is a plain CommonJS Node app.
    files: ["intel/**/*.js"],
    rules: { "@typescript-eslint/no-require-imports": "off" },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Untracked dependency folder of the intel service.
    "intel/node_modules/**",
  ]),
]);

export default eslintConfig;
