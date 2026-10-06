import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

const root = process.cwd();
const agentsPath = resolve(root, "AGENTS.md");
const claudePath = resolve(root, "CLAUDE.md");

const [agents, claude] = await Promise.all([
  readFile(agentsPath, "utf8"),
  readFile(claudePath, "utf8"),
]);

if (agents !== claude) {
  console.error(
    "AGENTS.md e CLAUDE.md estão divergentes. Atualize ambos na mesma mudança.",
  );
  process.exitCode = 1;
} else {
  console.log("AGENTS.md e CLAUDE.md estão sincronizados.");
}
