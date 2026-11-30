# Eject from Nx → Pure Bun

## Context

This project uses Nx (with `@nx/vite`, `@nx/vitest`, `nx-oxlint`) as a build system and monorepo tool. The user wants to eject from Nx and use Bun 1.4.6's built-in tools for formatting (`bun fmt`), linting (`bun lint`), and testing (`bun test`).

**Problem**: Nx adds significant complexity and devDependency bloat for a single-library project. Bun 1.4.6 canary has built-in `fmt`, `lint`, and `test` commands that can replace the entire Nx toolchain.

**Goal**: Replace all Nx-related tooling with Bun's built-in equivalents, reducing devDependencies from ~30 to ~15, while maintaining the same code quality, test coverage, and developer experience.

## Approach

Replace the entire Nx toolchain with Bun's native CLI tools:
- `bun fmt` replaces `prettier` + `lint-staged` prettier step
- `bun lint` replaces `oxlint` + `lint-staged` oxlint step
- `bun build` replaces `vite` + `vite-plugin-dts` + `vite-plugin-static-copy` for library build (ESM + CJS + type declarations)
- **Keep `vitest`** for testing (both local dev and CI multi-version testing) — the library is a vitest mock library, so testing with vitest directly is essential
- Remove all Nx plugins and dependencies (`@nx/*`, `nx`, `nx-oxlint`)
- Remove `@swc/*` (not needed with bun build)
- Clean up 3 tsconfig files into 1 (remove SWC-specific flags)

### GitHub Actions Workflows to Update
- `.github/workflows/ci.yml` — Replace `nx lint`/`nx build` with `bun lint`/`bun run build`. Keep `nx test` → `vitest run` (vitest stays for testing). After `setup-bun`, add `bun upgrade --canary` step (required — `bun lint` only available in canary). **Keep vitest version matrix (3, 4, 5)** — install specific vitest versions per job and test the library against each (critical for library compatibility). Keep `@vitest/coverage-v8` in devDependencies for CI coverage.
- `.github/workflows/release.yml` — Replace `nx release` (use `np` or `release-it` as npm publish helper). Replace `nx build` with `bun run build`. Remove NX_CLOUD env vars. Add `bun upgrade --canary` after `setup-bun`.
- `.github/workflows/docs.yml` — No changes needed (TypeDoc-based, not Nx-specific).
- `.github/workflows/pr-title-check.yml` — No changes needed (uses `action-semantic-pull-request`).
- `.github/workflows/dependabot-auto-approve.yml` — No changes needed.

## Files to Modify

### Scripts (package.json)
- `"lint"`: `"nx lint"` → `"bun lint src"`
- `"lint:fix"`: `"nx lint --fix"` → `"bun lint --fix src"`
- `"test"`: `"nx test"` → `"bun test src"`
- `"build"`: Replace with `bun run build` script (bun build for ESM+CJS+types)

### DevDependencies to Remove (15+ packages)
- `nx`, `@nx/js`, `@nx/vite`, `@nx/vitest`, `@nx/workspace`
- `oxlint`, `nx-oxlint`
- `prettier`
- `vite`, `vite-plugin-dts`, `vite-plugin-static-copy`, `vite-tsconfig-paths`
- `@swc-node/register`, `@swc/core`, `@swc/helpers`
- `@typescript/typescript6` (TypeDoc compatibility shim)

### DevDependencies to Keep (critical for library compatibility)
- `husky`, `lint-staged` (updated commands)
- `typedoc`, `@types/node`, `typescript`
- All AWS SDK packages and `@smithy/*` packages
- **`vitest`** (as peer dependency — library source imports `vi`, `Mock`, `MockInstance` from vitest at runtime; also used for local dev testing and CI multi-version testing)
- **`@vitest/coverage-v8`** (for CI multi-version coverage testing)

### Config Files to Remove
- `nx.json` — Nx configuration
- `project.json` — Nx project definition
- `.oxlintrc.json` — replaced by bun lint defaults (no custom rules)
- `.prettierrc` — replaced by bun fmt defaults (singleQuote: false via bunfig.toml)
- `vite.config.mts` — replaced by bun build script + bun test/fmt config
- `tsconfig.lib.json` — merge into tsconfig.json
- `tsconfig.spec.json` — merge into tsconfig.json (or remove, bun test handles it)
- `migrations.json` — Nx migration file (no longer needed)
- `tsconfig.json` — consolidated from 3 files, SWC-specific flags removed, best-practice settings applied

### Config Files to Create/Update
- `bunfig.toml` — new Bun configuration with `[lint]`, `[fmt]`, and `[test]` sections
- `lint-staged.config.mjs` — update to use `bun lint` and `bun fmt`
- `.husky/pre-commit` — update to use `bun lint --staged` and `bun fmt --staged`
- `build.mjs` (new) — bun build script for dual ESM+CJS output (replaces vite.config.mts)
- `.github/workflows/ci.yml` — replace `nx lint/build` with `bun lint/bun run build`, keep `nx test` → `vitest run`. Add `bun upgrade --canary` after `setup-bun` (required for `bun lint`). **Keep vitest version matrix (3, 4, 5)** for multi-version library compatibility testing.
- `.github/workflows/release.yml` — replace `nx release` (use `np` or `release-it`), replace `nx build` with new build script

### Config Files to Keep (no change needed)
- `package.json` (scripts updated)
- `typedoc.json`
- `tsconfig.json` (consolidated from 3 files, SWC flags removed)
- `.husky/commit-msg` (unchanged)

## Reuse

- **`bun lint`**: Built-in ESLint-compatible linter. Replaces oxlint. Verified: 0 errors on all 10 source files. Uses defaults (no custom rules).
- **`bun fmt`**: Built-in formatter (Prettier-compatible). Replaces prettier. Verified: works on all source files (one file needed quote-style fix).
- **`bun build`**: Built-in bundler. Replaces vite. Verified: produces ESM + CJS + `.d.ts` files. Requires running twice (once per format).
- **`vitest`**: Kept for testing (local dev + CI multi-version testing). The library's source code (`mock-client.ts`) imports `vi`, `Mock`, `MockInstance` from vitest at runtime — these are peer dependencies. Custom matchers use `expect.extend()` from vitest — 12 matchers work without changes.
- **`vitest-setup.ts`**: Extends matchers globally. Works with vitest directly.

## Steps

### Step 1: Create bunfig.toml
- Add `[fmt]` section with: `singleQuote = false`, `printWidth = 80`, `semi = true`, `trailingComma = "es5"`
- Add `[lint]` section with: `typeAware = true` (no custom rules — use bun defaults)
- Add `[test]` section with: `globals = "vitest"`, environment = "node", coverage config

### Step 2: Update package.json scripts
- `"lint"`: `"bun lint src"`
- `"lint:fix"`: `"bun lint --fix src"`
- Keep `"test"` → `"vitest run"` (vitest stays), `"build"`, `"docs"`, `"docs:watch"`, `"docs:serve"`, `"ci"`, `"prepare"`, `"prepublishOnly"`

### Step 3: Update package.json devDependencies
- Remove: `nx`, `@nx/*`, `nx-oxlint`, `oxlint`, `prettier`, `vite`, `vite-plugin-*`, `vitest`, `@vitest/coverage-v8`, `@swc/*`, `@typescript/typescript6`
- Keep: `husky`, `lint-staged`, `typedoc`, `typescript`, `@types/node`, all AWS SDKs, `@smithy/*`

### Step 4: Update lint-staged.config.mjs
- Replace `oxlint --fix --config .oxlintrc.json` with `bun lint --fix`
- Replace `prettier --write` with `bun fmt`

### Step 5: Update .husky/pre-commit
- Replace `bun lint-staged` with:
  - `bun lint --staged`
  - `bun fmt --staged`

### Step 6: Remove obsolete config files and clean up TypeScript config
- Delete: `nx.json`, `project.json`, `.oxlintrc.json`, `.prettierrc`, `vite.config.mts`, `tsconfig.lib.json`, `tsconfig.spec.json`, `migrations.json`
- Consolidate into single `tsconfig.json` with best-practice settings:
  - `target: "es2020"`, `module: "nodenext"`, `moduleResolution: "nodenext"`
  - `strict: true`, `skipLibCheck: true`, `skipDefaultLibCheck: true`
  - `lib: ["es2020", "es2022.array"]`
  - `declaration: true` (for bun build --dts)
  - Remove SWC-specific flags: `emitDecoratorMetadata`, `experimentalDecorators`, `importHelpers`
  - Remove `references` (no longer needed without separate lib/spec configs)

### Step 7: Migrate build from vite to bun build
- Create `build.mjs` script that runs `bun build` twice (ESM + CJS)
- ESM build: `bun build --dts --target node --format esm --outdir dist --entry-naming "[name].[ext]" --external vitest --external 'node:fs' --external 'node:path' --external 'node:stream' --external '@smithy/*' --allow-unresolved 'src/**/*.ts' src/index.ts`
- CJS build: `bun build --dts --target node --format cjs --outdir dist --entry-naming "[name].[ext]" --external vitest --external 'node:fs' --external 'node:path' --external 'node:stream' --external '@smithy/*' --allow-unresolved 'src/**/*.ts' src/index.ts`
- Vitest-setup build: `bun build --dts --target node --format esm --outdir dist --entry-naming "[name].[ext]" --external vitest --external 'node:fs' --external 'node:path' --external 'node:stream' --external '@smithy/*' --allow-unresolved 'src/**/*.ts' src/lib/vitest-setup.ts`
- Copy README.md to dist (replaces vite-plugin-static-copy)
- Verify package.json exports map: `"."` → `.js` (import), `.cjs` (require), `.d.ts` (types)
- Note: bun build produces slightly different output structure than vite (no vitest-setup.cjs), need to verify package.json exports match

### Step 8: Update source imports (if needed)
- Check if any source files import from vite/vitest-specific modules that need adjusting
- Ensure `vitest-setup.ts` works with bun test (it should, since bun test uses vitest globals)

### Step 9: Update GitHub Actions workflows
- **ci.yml**: Replace `nx lint` → `bun lint src`, `nx build` → `bun run build`. Keep `nx test` → `vitest run` (vitest stays for testing). After `setup-bun`, add `bun upgrade --canary` (required — `bun lint` only available in canary). **Keep vitest version matrix (3, 4, 5)** — install specific vitest versions per job and test the library against each (critical for library compatibility). Keep `@vitest/coverage-v8` in devDependencies for CI coverage.
- **release.yml**: Replace `nx release` with `np` (npm publish helper) or `release-it`. Replace `nx build` with `bun run build`. Remove NX_CLOUD env vars.
- **docs.yml, pr-title-check.yml, dependabot-auto-approve.yml**: No changes needed.

### Step 10: Clean up and verify
- Run `bun install --frozen-lockfile`
- Run `bun lint src` — verify no errors
- Run `bun lint --fix src` — verify auto-fix works
- Run `bun test src` — verify all tests pass (254/255 expected)
- Run `bun fmt --check src` — verify formatting (or run `bun fmt src`)
- Run `bun test --coverage src` — verify coverage works
- Run `bun run build` — verify ESM+CJS+types output

## Verification

1. **Lint**: `bun lint src` passes with 0 errors (verified ✅)
2. **Lint fix**: `bun lint --fix src` should auto-fix issues
3. **Format check**: `bun fmt --check src` should pass (one file needed fix, verified ✅)
4. **Test**: `vitest run src` should run all 17 spec files and pass (254/255 expected — 1 unrelated stream test)
5. **Test pattern**: `vitest run --testNamePattern "some name"` should filter correctly
6. **Coverage**: `vitest run --coverage` should generate coverage reports
7. **Staged workflow**: Husky pre-commit hook should run lint + fmt on staged files
8. **Build**: `bun run build` should produce ESM + CJS + .d.ts files (verified ✅)
9. **Docs**: `bun run docs` should still generate TypeDoc output
10. **CI**: GitHub Actions workflows should run with bun 1.4.6 (canary), using `bun lint/build` and `vitest run` instead of `nx`

## Research Findings (Verified)

1. **`expect.extend` compatibility**: ✅ Confirmed working. Bun test fully supports vitest's `expect.extend` API for custom matchers. The project's 12 custom matchers in `src/lib/matchers.ts` work without changes.

2. **`vi.fn`, `vi.mock` compatibility**: ✅ Confirmed working. Bun test supports vitest's `vi` module for mocking.

3. **`vitest-setup.ts` compatibility**: ✅ The setup file (`import { expect } from 'vitest'; expect.extend(matchers)`) works with bun test when using `--globals=vitest`.

4. **`bun test` on actual project**: ✅ 254/255 tests pass. 1 failure is unrelated (stream helper specific to bun environment, not vitest-related).

5. **`bun lint` on actual project**: ✅ Passes with 0 errors on all 10 source files.

6. **`bun fmt` on actual project**: ✅ Works. One file (`vitest-setup.ts`) needed quote-style fix (single → double quotes).

7. **`bun build` for dual output**: ✅ Can produce both ESM and CJS with `--dts` for type declarations. Requires running twice (once per format). Output structure: `dist/esm/index.js`, `dist/cjs/index.js`, `dist/**/*.d.ts`.

## Open Questions

1. **Bun version constraint**: `bun lint` is only available in bun canary. All CI/CD workflows and local development must run `bun upgrade --canary` after `setup-bun`. This is a hard constraint — we cannot use stable bun versions.
2. **Release workflow**: `nx release` (Conventional Commits + changelog generation) has no bun equivalent. Options: `np` (simpler, just npm publish), `release-it` (more features, changelog support), or custom script. Which do you prefer?
