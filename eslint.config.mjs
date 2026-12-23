import { dirname } from "path";
import { fileURLToPath } from "url";
import { FlatCompat } from "@eslint/eslintrc";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const compat = new FlatCompat({
  baseDirectory: __dirname,
});

const eslintConfig = [
  ...compat.extends("next/core-web-vitals"),
  // A name that is used but never imported only fails when a visitor reaches that line.
  { files: ["src/**/*.{js,jsx}"], rules: { "no-undef": "error" } },
];

export default eslintConfig;
