// Dev runner: starts server and/or client directly (no `bun run --filter` wrapper, which is slow to
// terminate on Windows). Usage: bun scripts/dev.ts [server|client]   (no arg = both)
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
// Resolve vite from the client dir so it works with both hoisted (root node_modules) and isolated installs
const vite = path.join(path.dirname(Bun.resolveSync("vite/package.json", path.join(root, "client"))), "bin/vite.js");
const targets = {
  server: { cwd: path.join(root, "server"), cmd: ["bun", "--hot", "src/index.ts"] },
  client: { cwd: path.join(root, "client"), cmd: ["node", vite] },
};
const arg = process.argv[2] as keyof typeof targets | undefined;
if (arg && !(arg in targets)) { console.error("Usage: bun scripts/dev.ts [server|client]"); process.exit(1); }

const procs = (arg ? [arg] : (Object.keys(targets) as (keyof typeof targets)[])).map((k) =>
  Bun.spawn(targets[k].cmd, { cwd: targets[k].cwd, stdio: ["inherit", "inherit", "inherit"] }));

let stopping = false;
const stop = () => {
  if (stopping) return;
  stopping = true;
  for (const p of procs) { try { p.kill(); } catch {} }
  process.exit(0);
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
await Promise.race(procs.map((p) => p.exited)); // if one dies, stop the other
stop();
