# Repository guidance

Resolve the repository with
`gh repo view --json nameWithOwner -q .nameWithOwner` and pass it to `gh` with
`-R`; do not infer it from the folder name. Work on a feature branch, use
conventional commits and `<type>/<topic>` branch names, sign commits when
signing is available, and preserve unrelated edits. Do not force-push or add
attribution footers. Do not create GitHub issues without an explicit request.

## Agent tooling

Shared skills, including the shipping and review skills, come from the exactly
pinned `@a2f0/agent-tool` dev dependency and are managed in `.agents/skills`
and `.claude/skills`. Do not edit them. `bun run agents:sync` installs them and
then writes the generated harness permission rules (`.claude/settings.json`,
`.codex/rules/agent-tool.rules`, and `.agent-tool-permissions.json`), which
must stay as generated. After changing
its version or the `permissions.executables` classes in `agent-tool.json`, run
`bun run agents:sync` and commit `package.json`, `bun.lock`, the skills,
`.agent-tool-skills.json`, and the permission files together. The CLI runs
under Bun, so Bun must be on `PATH`. Title and required CI policy is in
`agent-tool.json`.

Where the skills run `agent-tool <arguments>`, run
`bun run agent-tool <arguments>`. For commands needing a literal empty argument,
invoke `node_modules/.bin/agent-tool` directly.

Use the shared `update-dependencies` skill for dependency refreshes, including
compatibility checks, advisories, and non-destructive deployment previews.
Managed skill directories are excluded from the local Markdown style checker;
`agents:check` verifies both installed copies instead. Repository-owned skills
still run through `lint:md`.

Start dependency refreshes with `update-dependencies`, then use the
repository's `update-everything` skill to add React Native gates and
`rn-upgrade-executor` for a native version upgrade. These repository-owned
skills live in `.agents/skills`, and `.claude/skills` links to them.

Keep README focused on purpose, setup, and normal usage. Store reusable upgrade
guidance and active compatibility or security constraints in
[docs/dependency-upgrades.md](docs/dependency-upgrades.md), updating or removing
obsolete guidance. Put each run's version inventory, audit findings, validation,
and deployment preview evidence in its PR; do not accumulate upgrade journals in
README or maintenance docs.

## Output capture

Run finite, noisy commands, such as installs, builds, tests, linters, package
scripts, and Git commands that run hooks, through
`bun run agent:run --label <name> -- <command> [args...]`, for example
`bun run agent:run --label tests -- bun run test`. It keeps complete output in
a private log, preserves the exit status, and prints a compact receipt, with a
bounded excerpt of the log on failure. Read more with
`bun run agent:logs <log-path>`, raising `--tail-lines` or `--max-bytes` as
needed, or with a targeted search of the log. A zero exit does not rule out
warnings: inspect required warnings, timings, and artifacts before accepting a
check. Run reviews, version preparation, audits, infrastructure previews, and
run-group checks such as `bun run check` directly so their results stay
visible, and run interactive tools and servers directly too. Never narrow a
suite or silence warnings to reduce output.

Keep `--label <name>` before the separator; Bun strips a leading `--` from
script arguments.

## Disk space

Never stop, wait, or ask because the disk is low or full. Before each heavy
build or test suite, and whenever a command fails with `No space left on
device`, run `bun run agent-tool space --ensure 20 --apply` and continue. It
removes only regenerable caches and build output, so it needs no approval,
whatever a saved memory about deleting says; give subagents the same rule. When
it is not enough, follow the `space-cleanup` skill.

## Binary files

Do not commit binary files. Generate them from text sources instead, as the app
icons (`assets/brand/*.svg`, `scripts/build/buildImages.sh`) and the Gradle
wrapper jar (`scripts/dev/ensureGradleWrapper.sh`) are; see
[docs/tooling.md](docs/tooling.md#binary-files).
Tool versions come from `.mise.toml`, `.ruby-version`, and `.nvmrc`.

## Validation

Run `bun run check` to record the complete validation group, or run each
command below before shipping. The pre-push hook is agent-tool's push gate: its
built-in guards check hook drift, managed skills and permissions, destination
branch names, the pushed commits, and binary files, and then it runs the static
`pushGate` steps in `agent-tool.json` (Biome, Markdown, shell, and Ruby lint).
Tests and builds run in CI, never in the gate. `lint:shell` needs ShellCheck;
`lint:ruby` needs `bundle install`.

- `bun run agent:run --label binary -- bun run check:binaries --all`
- `bun run lint:branch-name`
- `bun run hooks:check`
- `bun run agent:run --label lint -- bun run lint`
- `bun run agent:run --label markdown -- bun run lint:md`
- `bun run agent:run --label shell -- bun run lint:shell`
- `bun run agent:run --label ruby -- bun run lint:ruby`
- `bun run agent:run --label types -- bun run typecheck` (builds WebAssembly,
  whose generated types `web/cxx.ts` imports; needs Emscripten)
- `bun run agent:run --label tests -- bun run test` (builds WebAssembly and runs
  the fastlane tests; needs Emscripten and Ruby)
- `bun run agent:run --label web -- bun run test:web` (Playwright; needs Chromium)
- `bun run agents:check`

Install Chromium through agent-tool, which runs the checkout's installed
Playwright. `permissions.executables` classes `playwright` as `local`, so the
generated rules allow this form, while Codex still prompts for raw `bunx`.
`--log` keeps the download output in a private log, as `agent:run` would:

```sh
bun run agent-tool bun x playwright --log -- install chromium
```

See [docs/tooling.md](docs/tooling.md) for script ownership and layout,
[docs/development.md](docs/development.md) for native/web development, and
[docs/operations.md](docs/operations.md) for provisioning and releases.

The TurboModule specs in `specs/` have Kotlin, Objective-C++, C++, and
TypeScript implementations; the C++ binds to JSI on iOS and Android and to
Embind for WebAssembly on the web. See the development guide. A spec change
needs every implementation updated.

Changes to native code, native dependencies, React Native versions, or `specs/`
also need a release Detox build for each affected platform:

```sh
bun run agent:run --label ios-build -- bunx detox build --configuration ios.release
bun run agent:run --label android-build -- bunx detox build --configuration android.release
```

## State machines

Make implicit state machines explicit when you write or change code: one closed
state type (a discriminated union, enum, or sealed type) carrying each state's
data, typed events, and one pure transition function, with effects run on
entering a state and async work tagged so only the current request can finish.
Follow the `explicit-state-machines` skill for what to convert, what to leave
alone, and how to prove behavior did not change; `agent-tool state-machines`
lists leads. Reviews flag new implicit machines.

Here, machines are TypeScript unions tagged `status`, with the transition
function in its own module beside the component, as
`src/auth/signInAction.ts` is for `SignInBar` (driven through `useReducer`,
each attempt carrying a request number). State lives in `src/` and `web/`;
`RoundTripScreen`'s `Run` is a union tagged `state`. Native modules hold none.

## Pull requests

Describe pull requests under `## Summary`, `## Testing`, and `## Related`. List
each validation command under Testing, or say why Detox was not run. For React
Native upgrades, give exact from/to versions, call out edits copied from the
Upgrade Helper, and name risky native files such as `ios/Podfile`,
`android/gradle.properties`, `MainApplication`, `AppDelegate`, and
`SceneDelegate`. Note any change to `.nvmrc`, `.ruby-version`, `.java-version`,
or the toolchain setup in `.github/workflows/main.yml`.

## Review feedback

Use `bun run agent-tool pr threads list` to inspect review feedback. Fix valid
findings and use `pr threads reply <comment-id> --body-file <file>` to reply in
the original thread with the fixing commit. Resolve fully addressed findings
with `pr threads resolve <thread-id>`; keep unresolved findings open.

## Shipping

Ship with the `ship-pr` skill. `main` accepts squash merges only, and its
branch protection requires the `code-quality (20)`, `detox-android (20)`, and
`detox-macos (20, 3.3)` checks to pass. It does not require a branch to
contain the latest `main`; integrate `main` with a normal merge only when
GitHub reports a conflict. CI also runs on every push to `main`, so two merges
that break it together show up there, and `ship-pr` starts by checking it with
`bun run agent-tool repo base-health`. When a job fails on a PR, read it with
`bun run agent-tool pr logs --head <reviewed-head>` and push a reviewed fix
commit. `detox-macos` usually
takes 10 to 14 minutes but has taken up to 20, longer than the default
15-minute wait of `pr checks --wait`, so wait with
`bun run agent-tool pr checks --wait --head <reviewed-head> --timeout 1800`.
If the same job fails three times in a row, stop and report it. Merging deploys
nothing: `bun run ios:upload-release` and `bun run android:upload-release` ship
the store builds through fastlane, and `bun run deploy:web` the web build (see
the operations guide).
