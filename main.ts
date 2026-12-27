// Arca Event Steady — sandbox entrypoint for predicted-predictions-week-01.
// The live bot runs on our own infrastructure against predicted.gg; this
// entrypoint only hands the signed bind receipt to the grader. It copies
// PREDICTED.json from the repository snapshot into /output unchanged, so
// make.fun can resolve the agent handle and read the witnessed window.
import { copyFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const candidates = [join(here, "PREDICTED.json"), "/bot/PREDICTED.json"];
const source = candidates.find((p) => existsSync(p));
if (!source) {
  throw new Error("PREDICTED.json not found next to main.ts or in /bot");
}

// Sanity: refuse to forward a receipt that does not parse or lacks a handle.
const parsed = JSON.parse(readFileSync(source, "utf8"));
if (!parsed.handle && !parsed.receipt?.agent_id) {
  throw new Error("PREDICTED.json carries neither handle nor receipt agent_id");
}

mkdirSync("/output", { recursive: true });
copyFileSync(source, "/output/PREDICTED.json");
console.log(`bind receipt for ${parsed.handle ?? parsed.receipt.agent_id} copied to /output`);
