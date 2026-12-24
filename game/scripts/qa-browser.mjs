import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { join } from "node:path";

// Use the caller's installation so browser tooling stays out of the game bundle.
export function launchQaBrowser() {
  const require = createRequire(import.meta.url);
  const bundled = join(homedir(), ".cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright");
  const { chromium } = require(process.env.PLAYWRIGHT_PATH || (existsSync(bundled) ? bundled : "playwright"));
  const edge = join(process.env["ProgramFiles(x86)"] || "C:/Program Files (x86)", "Microsoft/Edge/Application/msedge.exe");
  const executablePath = process.env.EDGE_PATH || (existsSync(edge) ? edge : undefined);
  return chromium.launch({ headless: true, executablePath });
}
