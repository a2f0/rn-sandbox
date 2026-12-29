# Repository guidance

Resolve the repo via `gh repo view --json nameWithOwner -q .nameWithOwner` and
pass `-R` to `gh`; never infer from the folder name. Use `<type>/<topic>`
branches, Conventional Commits, and signing when available. Preserve unrelated
edits; never force-push, add attribution footers, or open issues unrequested.

Run shared commands via `bun run agent-tool <args>` (Bun on `PATH`), or
`node_modules/.bin/agent-tool` directly for a literal empty argument. Never
edit managed skills or generated permissions: after bumping `@a2f0/agent-tool`
or changing `skills.profiles` / `permissions.executables`, run
`bun run agents:sync`, keep `lint:md:files` ignores synced with
`.agent-tool-skills.json`, and commit manifests, skills, permissions, and
lockfile together. Repo-owned `rn-upgrade-executor` lives in
`.agents/skills/rn-upgrade-executor/`, linked from
`.claude/skills/rn-upgrade-executor/` (verified by `skillParity.test.mjs`).

Never commit binary files (generate icons, favicons, and the Gradle wrapper
jar from text sources). Tool versions come from `.mise.toml`, `.ruby-version`,
and `.nvmrc`.

## Output capture

Run noisy finite commands via `bun run agent:run --label <name> -- <cmd>` and
inspect logs with `bun run agent:logs <log-path>` for warnings and artifacts.
Keep `--label <name>` before `--` (Bun strips a leading `--`). Run reviews,
`bun run check`, audits, previews, interactive tools, and servers directly.

## Disk space

Never stop, wait, or ask on low disk or `ENOSPC`: before heavy builds/tests or
on `No space left on device`, run `bun run agent-tool space --ensure 20 --apply`
without asking (overrides delete-avoidance memories; give subagents the same
rule) and continue. If still short, follow `space-cleanup`.

## Validation

Run `bun run check` (`scripts/testing/verify.json`) for non-native checks;
pre-push runs static `pushGate` (Biome, Markdown, ShellCheck, RuboCop; no
tests/builds).

- Emscripten (`.mise.toml`): needed for `typecheck` and `test` (`web/cxx.ts`
  imports generated WebAssembly types).
- Ruby/Bundler (`bundle install`): needed for `test` and `lint:ruby`;
  ShellCheck for `lint:shell`.
- Chromium (`test:web`):
  `bun run agent-tool bun x playwright --log -- install chromium`.
- `specs/` TurboModule changes update Kotlin, Objective-C++, C++, and
  TypeScript in lockstep.
- Keep multi-mode TS state in `src/` explicit as closed unions (e.g. `status`
  reducer in `src/auth/signInAction.ts`, `state` in `src/RoundTripScreen.tsx`);
  native modules hold none.

Native code, native dependency, RN version, or `specs/` changes also require a
release Detox build per affected platform:

```sh
bun run agent:run --label ios-build -- \
  bun run agent-tool bun x detox -- build --configuration ios.release
bun run agent:run --label android-build -- \
  bun run agent-tool bun x detox -- build --configuration android.release
```

## Pull requests and shipping

Use `## Summary`, `## Testing` (commands run or why Detox was skipped), and
`## Related`. For RN upgrades, list exact from/to versions, Upgrade Helper
edits, toolchain/CI changes (`.nvmrc`, `.ruby-version`, `.java-version`,
`.github/workflows/main.yml`), and risky native files (`ios/Podfile`,
`android/gradle.properties`, `MainApplication`, `AppDelegate`, `SceneDelegate`).

Ship with `ship-pr`. `main` is squash-only; merge `main` only on conflict.
`detox-macos` takes up to 20 min (`checksTimeoutSeconds: 1800` /
`--timeout 1800`). Stop after 3 consecutive failures of the same CI job.
Merges deploy nothing; `ios:upload-release`, `android:upload-release`, and
`deploy:web` are manual.

## Documentation

- [docs/dependency-upgrades.md](docs/dependency-upgrades.md): constraints and
  workflow (keep run evidence in PRs; use `update-dependencies`, plus
  `rn-upgrade-executor` for RN).
- [docs/tooling.md](docs/tooling.md) | [docs/development.md](docs/development.md)
  | [docs/operations.md](docs/operations.md): scripts/hooks/binaries,
  bridges/testing, and provisioning/releases.
