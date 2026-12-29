import { cp, mkdir, rm } from "node:fs/promises";
import { resolve } from "node:path";

const root = resolve(process.cwd());
const dist = resolve(root, "dist");
const files = [
  "index.html",
  "styles.css",
  "app.js",
  "plan-data.js",
  "lecture-notes.js",
  "manifest.webmanifest",
  "sw.js",
  ".nojekyll",
];
const directories = ["plan", "icons"];

await rm(dist, { recursive: true, force: true });
await mkdir(dist, { recursive: true });
for (const file of files) await cp(resolve(root, file), resolve(dist, file));
for (const directory of directories) {
  await cp(resolve(root, directory), resolve(dist, directory), { recursive: true });
}

console.log(`Static site built in ${dist}`);
