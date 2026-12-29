---
name: rn-upgrade-executor
description: >
  Execute a React Native major/minor/patch upgrade in rn-sandbox with
  deterministic steps, repo-specific native diff checkpoints, validation gates,
  and failure playbooks. Use when upgrading react-native/react or RN CLI
  packages and you need more than a generic dependency update flow.
---

# RN Upgrade Executor

Run React Native upgrades using strict phases and hard pass/fail gates.

Read [Dependency upgrades](../../../docs/dependency-upgrades.md) for active
constraints. Keep reusable workflow and current constraints there; put this
run's version inventory, audit, validation, and preview evidence in its PR.
Update obsolete guidance instead of appending upgrade journals to README or
docs. Follow `AGENTS.md` for output capture and disk space.

## Phase 0: Baseline Snapshot

1. Capture current versions and branch state:

   ```bash
   git branch --show-current
   git status --short
   node -v
   cat .nvmrc
   cat .ruby-version
   cat .java-version
   bun pm ls
   ```

1. Stop if there are unrelated unstaged changes that could be overwritten.

## Phase 1: Version Plan

1. Decide target versions for:

   - `react-native`
   - `react`
   - RN CLI packages
   - Node/Ruby/Java toolchain files

1. Validate support compatibility before editing:

   - Node vs RN target
   - Ruby/CocoaPods lane vs RN target
   - Java/Gradle vs RN target

1. Write a concise plan in the PR notes with exact from/to versions.

## Phase 2: Upgrade Execution

1. Update JavaScript dependency pins through the owning manager (exact versions,
   no `^` / `~`), aligned with `../update-dependencies/SKILL.md`:

   - Update existing RN, `react`, CLI, and related packages with
     `bun run agent-tool bun update <name@version>...` (updates `package.json`
     and refreshes `bun.lock` together on the pinned Bun).
   - Use `bun run agent-tool bun add <name@version>` for new packages and
     `bun run agent-tool bun remove <name>` for removed ones; do not hand-edit
     `package.json` and run `--lockfile-only`.
   - Commit the `package.json` and `bun.lock` updates together before applying
     native template diffs.

1. Generate and review React Native Upgrade Helper diffs (required):

   - Build the URL with exact from/to versions:

   ```bash
   FROM_RN="<current-rn-version>"
   TO_RN="<target-rn-version>"
   UPGRADE_HELPER="https://react-native-community.github.io/upgrade-helper/"
   echo "${UPGRADE_HELPER}?from=${FROM_RN}&to=${TO_RN}"
   ```

   - Open that URL and review all changed files.
   - For every file that overlaps this repo (especially
     `android/*.gradle`, `android/settings.gradle`, `ios/Podfile`,
     AppDelegate/SceneDelegate/MainApplication/MainActivity), apply the
     semantic changes here.
   - Do not blindly copy; preserve repo-specific customizations
     (Detox hooks, CI assumptions, shell scripts, etc.).

1. Apply repo-specific checkpoints from `references/known-diff-map.md` to
   ensure no upgrade-helper misses.

1. Align toolchain files:

   - `.nvmrc`
   - `.ruby-version`
   - `.java-version`
   - `.mise.toml` and `mise.lock` (regenerate with `mise lock` after toolchain
     changes, removing `[tools.emsdk."platforms.*"]` per
     `docs/dependency-upgrades.md`)
   - `package.json` `engines.node`
   - `Gemfile` / `Gemfile.lock` CocoaPods version

1. Bump CocoaPods gem when a newer supported stable version exists:

   - Check latest stable CocoaPods release (RubyGems).
   - Check the target RN template, Ruby/Bundler support, and the CocoaPods gems'
     dependency requirements before selecting a compatible version. Keep
     framework-managed pods tied to React Native rather than updating them
     independently. Follow `../update-dependencies/SKILL.md` for the full group.
   - Example check command: `gem list -r '^cocoapods$'`
   - Update `Gemfile` `gem 'cocoapods', '<version>'`.
   - Run `bundle update --conservative cocoapods` through
     `bun run agent:run --label cocoapods --`, and commit `Gemfile` +
     `Gemfile.lock`.
   - If already at latest stable, note that explicitly in the PR summary.

1. Align CI toolchain setup in `.github/workflows/main.yml`.

   - Keep CocoaPods cache key checksum-based and deterministic.
   - Do not use broad fallback restore keys for `ios/Pods`.

1. Reinstall platform dependencies and refresh RN prebuilt podspecs before
   running Phase 3 gates (see `docs/dependency-upgrades.md`):

   ```bash
   bun run agent:run --label install -- bun install --frozen-lockfile
   bun run agent:run --label bundle -- bundle install
   bun run agent:run --label pods-update -- sh -c "cd ios && \
     bundle exec pod update React-Core-prebuilt ReactNativeDependencies \
     hermes-engine --no-repo-update"
   bun run agent:run --label pods-check -- sh -c \
     'cd ios && bundle exec pod install --deployment'
   ```

## Phase 3: Validation Matrix (Hard Gates)

Run in this order and stop on first failure:

```bash
bun run agent:run --label lint -- bun run lint
bun run agent:run --label shell -- bun run lint:shell
bun run agent:run --label types -- bun run typecheck
bun run agent:run --label tests -- bun run test
bun run agent:run --label ios-build -- \
  bun run agent-tool bun x detox -- build --configuration ios.release
bun run agent:run --label android-build -- \
  bun run agent-tool bun x detox -- build --configuration android.release
```

Run the headless native suites for each affected platform:

```bash
bun run agent:run --label ios-detox -- \
  ./scripts/testing/detox-ios-headless.sh --loglevel info
bun run agent:run --label android-detox -- \
  ./scripts/testing/detox-android-headless.sh --loglevel info
```

The Android helper auto-selects ABI and config for arm64 local emulators;
start Metro (`bun run start`) when it runs the arm64 debug config.

## Phase 4: Failure Playbook

If any gate fails, use `references/failure-playbook.md` and fix one class of
failure at a time:

- toolchain/setup mismatches
- iOS pod/build issues
- Android ABI/install/runtime crashes
- Detox runtime disconnects

Re-run only the failed gate plus its prerequisite gate after each fix.

## Phase 5: Ship

1. Summarize exact from/to versions and major manual diffs.
1. Commit focused changes.
1. Hand off to the `ship-pr` skill. `AGENTS.md` covers the RN upgrade PR
   notes and review feedback.

## References

- Use `references/known-diff-map.md` for repo hotspots to verify every RN
  upgrade.
- Use `references/failure-playbook.md` for known failure signatures and exact
  remediation path.
- Use React Native Upgrade Helper as the source of truth for template diffs
  between RN versions:
  `https://react-native-community.github.io/upgrade-helper/?from=<from>&to=<to>`
