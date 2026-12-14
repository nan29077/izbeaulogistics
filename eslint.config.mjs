import ts from "typescript-eslint";
export default [
  {
    files: ["**/*.{ts,tsx,mjs}"],
    languageOptions: { parser: ts.parser },
    rules: {
      "no-debugger": "error",
      "no-duplicate-case": "error",
      "no-fallthrough": "error",
      "no-unreachable": "error",
      "no-dupe-keys": "error",
      "no-constant-binary-expression": "error",
      "no-async-promise-executor": "error",
    },
  },
];
