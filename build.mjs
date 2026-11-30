import { rm, mkdir, copyFile, rename, readdir, writeFile } from "node:fs/promises";
import { join, extname } from "node:path";
import { createHash } from "node:crypto";

const srcDir = "src";
const distDir = "dist";

// Clean output
await rm(distDir, { recursive: true, force: true });
await mkdir(distDir, { recursive: true });

// Build source files (ESM + CJS + types)
const external = ["vitest", "node:fs", "node:path", "node:stream", "@smithy/*"];

// Build index.ts (ESM + types)
await Bun.build({
  entrypoints: [join(srcDir, "index.ts")],
  outdir: distDir,
  target: "node",
  format: "esm",
  dts: true,
  external,
  allowUnresolved: [join(srcDir, "**/*.ts")],
  minify: true,
  splitting: true,
});

// Build index.ts (CJS) — output as index.cjs
await Bun.build({
  entrypoints: [join(srcDir, "index.ts")],
  outdir: distDir,
  target: "node",
  format: "cjs",
  dts: true,
  external,
  allowUnresolved: [join(srcDir, "**/*.ts")],
  // Rename the CJS output to .cjs
  naming: { entry: "[dir]/[name].cjs" },
  minify: true,
});

// Build matchers.ts as separate bundle (ESM + CJS) with hashed names
const matchersEsmResult = await Bun.build({
  entrypoints: [join(srcDir, "lib", "matchers.ts")],
  outdir: distDir,
  target: "node",
  format: "esm",
  external,
  allowUnresolved: [join(srcDir, "**/*.ts")],
  minify: true,
  splitting: true,
});

const matchersCjsResult = await Bun.build({
  entrypoints: [join(srcDir, "lib", "matchers.ts")],
  outdir: distDir,
  target: "node",
  format: "cjs",
  external,
  allowUnresolved: [join(srcDir, "**/*.ts")],
  naming: { entry: "[dir]/[name].cjs" },
  minify: true,
});

// Get the generated matchers files from dist (they're named matchers.js and matchers.cjs)
const allFiles = await readdir(distDir);
let matchersEsmFile = allFiles.find((f) => f === "matchers.js");
let matchersCjsFile = allFiles.find((f) => f === "matchers.cjs");

// Rename matchers bundles with content hash (matching published package style)
if (matchersEsmFile) {
  const content = await Bun.file(join(distDir, matchersEsmFile)).text();
  const hash = createHash("md5").update(content).digest("hex").slice(0, 8);
  const newName = join(distDir, `matchers-${hash}.js`);
  await rename(join(distDir, matchersEsmFile), newName);
}

if (matchersCjsFile) {
  const content = await Bun.file(join(distDir, matchersCjsFile)).text();
  const hash = createHash("md5").update(content).digest("hex").slice(0, 8);
  const newName = join(distDir, `matchers-${hash}.cjs`);
  await rename(join(distDir, matchersCjsFile), newName);
}

// Build vitest-setup.ts (ESM + types)
await Bun.build({
  entrypoints: [join(srcDir, "lib", "vitest-setup.ts")],
  outdir: distDir,
  target: "node",
  format: "esm",
  dts: true,
  external,
  allowUnresolved: [join(srcDir, "**/*.ts")],
  minify: true,
  splitting: true,
});

// Build vitest-setup.ts (CJS) — output as vitest-setup.cjs
await Bun.build({
  entrypoints: [join(srcDir, "lib", "vitest-setup.ts")],
  outdir: distDir,
  target: "node",
  format: "cjs",
  dts: true,
  external,
  allowUnresolved: [join(srcDir, "**/*.ts")],
  naming: { entry: "[dir]/[name].cjs" },
  minify: true,
});

// Replace vitest-setup bundles with tiny re-export files that reference the hashed matchers bundles
const matchersFiles = await readdir(distDir).then((files) =>
  files.filter((f) => f.startsWith("matchers-"))
);
const matchersEsmFinal = matchersFiles.find((f) => f.endsWith(".js"));
const matchersCjsFinal = matchersFiles.find((f) => f.endsWith(".cjs"));

if (matchersEsmFinal) {
  // Create tiny ESM vitest-setup.js that re-exports from the matchers bundle
  await writeFile(
    join(distDir, "vitest-setup.js"),
    `import { t as e } from "./${matchersEsmFinal}";\nimport { expect as t } from "vitest";\n// src/lib/vitest-setup.ts\nt.extend(e);\n`
  );
}

if (matchersCjsFinal) {
  // Create tiny CJS vitest-setup.cjs that re-exports from the matchers bundle
  await writeFile(
    join(distDir, "vitest-setup.cjs"),
    `const e=require("./${matchersCjsFinal}");require("vitest").expect.extend(e.t);`
  );
}

// Copy README.md to dist (replaces vite-plugin-static-copy)
try {
  await copyFile("README.md", join(distDir, "README.md"));
} catch {
  // README might not exist in all contexts
}

// Remove .aot.ts files (bun build artifact)
const files = await readdir(distDir);
for (const file of files) {
  if (file.endsWith(".aot.ts")) {
    await rm(join(distDir, file));
  }
}

console.log("Build complete.");
