// Editors on Windows may start in "c:\..." while Node resolves "C:\...", which
// makes Vitest load itself twice and fail. Start it from the canonical path.
import { spawnSync } from "node:child_process";
import { realpathSync } from "node:fs";
import path from "node:path";

const root = realpathSync.native(path.resolve(import.meta.dirname, ".."));
const vitest = path.join(root, "node_modules", "vitest", "vitest.mjs");
const result = spawnSync(process.execPath, [vitest, "run", ...process.argv.slice(2)], { cwd: root, stdio: "inherit" });
process.exit(result.status ?? 1);
