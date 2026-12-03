// <reference types='vitest' />
import { defineConfig } from "vite";
import tsconfigPaths from "vite-tsconfig-paths";
import { viteStaticCopy } from "vite-plugin-static-copy";
import dts from "vite-plugin-dts";
import { resolve } from "path";

export default defineConfig(() => ({
  root: import.meta.dirname,
  cacheDir: "./node_modules/.vite/aws-sdk-vitest-mock",
  plugins: [
    tsconfigPaths(),
    viteStaticCopy({
      targets: [
        {
          src: "README.md",
          dest: ".",
        },
        {
          src: "package.json",
          dest: ".",
        },
      ],
      flattenExtensions: true,
    }),
    dts({
      entryRoot: "src",
      tsconfigPath: "./tsconfig.lib.json",
    }),
  ],
  build: {
    outDir: "./dist",
    reportCompressedSize: true,
    commonjsOptions: { transformMixedEsModules: true },
    lib: {
      entry: {
        index: resolve(__dirname, "src/index.ts"),
        "vitest-setup": resolve(__dirname, "src/lib/vitest-setup.ts"),
      },
      name: "aws-sdk-vitest-mock",
      formats: ["es", "cjs"],
    },
    rolldownOptions: {
      external: [
        "vitest",
        "node:fs",
        "node:path",
        "node:stream",
        /^@smithy\/core/,
      ],
    },
  },
  test: {
    name: "aws-sdk-vitest-mock",
    watch: false,
    globals: true,
    environment: "node",
    include: ["src/**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts,jsx,tsx}"],
    reporters: ["default"],
    coverage: {
      reportsDirectory: "./coverage/aws-sdk-vitest-mock",
      provider: "v8" as const,
    },
  },
}));
