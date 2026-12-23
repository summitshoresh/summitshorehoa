// Runs every check at the same time, each as its own process.
import { spawn } from "node:child_process";
import { realpathSync } from "node:fs";
import path from "node:path";

const root = realpathSync.native(path.resolve(import.meta.dirname, ".."));
const bin = (...parts) => path.join(root, "node_modules", ...parts);
const next = bin("next", "dist", "bin", "next");
const run = (args) => new Promise((resolve) => {
  const child = spawn(process.execPath, args, { cwd: root });
  let output = "";
  child.stdout.on("data", (chunk) => (output += chunk));
  child.stderr.on("data", (chunk) => (output += chunk));
  child.on("close", (code) => resolve({ code, output }));
});

const types = await run([next, "typegen"]);
const results = await Promise.all([
  ["types", [bin("typescript", "bin", "tsc"), "--noEmit"]],
  ["lint", [bin("eslint", "bin", "eslint.js"), "."]],
  ["tests", [bin("vitest", "vitest.mjs"), "run"]],
  ["build", [next, "build"]],
].map(async ([name, args]) => ({ name, ...(await run(args)) })));

for (const { name, code, output } of [{ name: "typegen", ...types }, ...results]) {
  console.log(`\n=== ${name}: ${code === 0 ? "passed" : "FAILED"}\n${output.trim()}`);
  if (code !== 0) process.exitCode = 1;
}
