import { rm, mkdir, copyFile, rename, readdir } from "node:fs/promises";
import { join, extname } from "node:path";

const srcDir = "src";
const distDir = "dist";

// Clean output
await rm(distDir, { recursive: true, force: true });
await mkdir(distDir, { recursive: true });

// Build source files (ESM + CJS + types)
const external = [
  "vitest",
  "node:fs",
  "node:path",
  "node:stream",
  "@smithy/*",
];

// Build index.ts (ESM + types)
await Bun.build({
  entrypoints: [join(srcDir, "index.ts")],
  outdir: distDir,
  target: "node",
  format: "esm",
  dts: true,
  external,
  allowUnresolved: [join(srcDir, "**/*.ts")],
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
});

// Build vitest-setup.ts (ESM + types)
await Bun.build({
  entrypoints: [join(srcDir, "lib", "vitest-setup.ts")],
  outdir: distDir,
  target: "node",
  format: "esm",
  dts: true,
  external,
  allowUnresolved: [join(srcDir, "**/*.ts")],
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
});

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
