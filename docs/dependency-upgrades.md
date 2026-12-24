# Dependency upgrades

Use this document for reusable upgrade guidance and active constraints. Update
or remove guidance when it stops applying. Keep each upgrade's version inventory,
audit findings, validation results, and deployment preview evidence in its PR.
Do not append run reports here or in the [README](../README.md).

## Workflow

Start with the managed
[update-dependencies skill](../.agents/skills/update-dependencies/SKILL.md), then
use the repository-owned
[update-everything skill](../.agents/skills/update-everything/SKILL.md) for React
Native gates and
[rn-upgrade-executor](../.agents/skills/rn-upgrade-executor/SKILL.md) when changing
React Native. [AGENTS.md](../AGENTS.md) defines setup, validation, and PR policy.

Select supported dependency groups: React and its renderers, Babel and Metro,
Ruby and CocoaPods, and the Android toolchain. Registry peer ranges alone do not
establish native compatibility. Use the
[Upgrade Helper](https://react-native-community.github.io/upgrade-helper/) to
review template changes for the exact from/to versions, preserving the
repository's native customizations. Keep local toolchain files and CI aligned;
the Emscripten version comes from `.mise.toml`.
The WebAssembly build records the active compiler version beside its generated
module and rebuilds when the installed compiler changes. Run the web and Jest
suites against the rebuilt output after an Emscripten update.

After changing React Native, refresh its cached prebuilt podspecs with:

```sh
cd ios
bundle exec pod update React-Core-prebuilt ReactNativeDependencies \
  hermes-engine --no-repo-update
```

These pods take their versions from the installed React Native package; do not
select their versions independently. Check the prebuilt core version and Hermes
runtime version in `Podfile.lock`, then run `bundle exec pod install --deployment`
to verify the committed lock agrees with the installed framework. CI uses this
frozen install too; an ordinary install can retain a stale prebuilt core or
silently rewrite an inconsistent lock.

For the RN 0.88 status-bar migration, keep
`UIViewControllerBasedStatusBarAppearance` enabled. The published framework's
`React/CoreModules/RCTStatusBarManager.mm` routes `setStyle` through
`RCTStatusBarAppearance`; its default factory creates `RCTRootViewController`,
which returns that shared style. The older requirement to disable controller
appearance no longer applies. Compare the exact Upgrade Helper trees and check
light and dark appearance on the built app; do not infer this behavior from an
older RN release or its peer dependency range.

Google Sign-In 17 updates the native iOS SDK and offers opt-in SPM resolution;
this app keeps CocoaPods. When refreshing the module, verify its published
`src/signIn/GoogleSignin.ts` and `src/types.ts` against `src/auth/session.ts`:
`configure` takes the web/iOS client IDs, `hasPlayServices` takes the update-dialog
option, and `signIn` returns a cancelled response or success with `data.idToken`.
Mocked Jest auth tests cannot establish that native contract; run both release
builds and the headless native gates. A configured live OAuth flow remains a
separate check and requires the application's credentials.

Hermes' external-source `:tag` is a CocoaPods cache key read from React Native's
`sdks/.hermesv1version`, not the runtime artifact version. The framework's
[setup helper](https://github.com/facebook/react-native/blob/v0.88.0/packages/react-native/scripts/cocoapods/jsengine.rb)
documents this distinction. Verify `sdks/hermes-engine/version.properties` and
the generated Hermes podspec's download URL; do not rewrite the tag to match
the runtime version when upstream ships different values.

Rerun the advisory audits for every refresh and record remaining findings and
unsupported candidates in the PR. Earlier findings and upgrade decisions are
recorded in [PR #58](https://github.com/a2f0/rn-sandbox/pull/58); they are not a
current audit result.

For deployment changes, follow the
[web deployment](operations.md#web-deployment) preview and
live resource verification requirements. A local Wrangler dry run does not verify
remote effects. Skip an upgrade if it would delete or recreate resources, or
those effects cannot be verified. Store the evidence in the PR; push and merge
workflows run tests without deploying.

## Package management

Use `bun install --frozen-lockfile` with the committed `bun.lock`. Keep
`packageManager` and `.mise.toml` on the same Bun version. Bun runs package
scripts and installs dependencies; Node remains installed for React Native,
Metro, Jest, codegen, and other tools with Node entry points. Use `bun run test`
for the existing Jest suite, not Bun's test runner.

The committed `mise.lock` records the tool versions, download URLs, and
checksums for `.mise.toml`, `.ruby-version`, and `.nvmrc`; regenerate it with
`mise lock` whenever they change. `jdx/mise-action` installs from it in locked
mode, so the `version` of every workflow's mise-action must read its lockfile
format (format 4 needs mise 2026.11.1 or later). Raise those pins before the
lock's format changes.

`mise lock` also adds `[tools.emsdk."platforms.*"]` entries with a checksum of
the emsdk repository's `main` branch archive. That archive changes with every
commit there and breaks later installs, so delete those entries. The `emsdk`
version alone selects the compiler.

The explicit `trustedDependencies` list permits dependency lifecycle scripts for
`@parcel/watcher`, `detox`, `fsevents`, and `unrs-resolver`. It replaces Bun's
default trust list; `dtrace-provider`, `esbuild`, `workerd`, and `@firebase/util`
remain untrusted. Review lifecycle-script changes when upgrading trusted
packages, because Bun grants trust by package name. Frozen installs constrain
the installed versions to the reviewed lockfile. See
[Bun's lifecycle-script policy](https://bun.com/docs/pm/lifecycle).

Validate the installed Markdown CLI when refreshing the lock. Its own supported
YAML and TOML ranges, and the `re2js` version `markdownlint` pins, include the
fixes formerly supplied by overrides. `bun run test:markdownlint` checks the
resolved TOML parser and `re2js`. Keep Jest's separate YAML dependency on its
supported major.

Run Ruby gates in a subshell with checkout-specific `GEM_HOME`, `GEM_PATH`,
`BUNDLE_PATH`, `BUNDLE_GEMFILE`, `BUNDLE_APP_CONFIG`, and `BUNDLE_USER_HOME`;
never inherit another checkout's gem paths or Bundler configuration.
Confirm the pinned Ruby executable and `bundle check` before CocoaPods or
Fastlane. If another job may have used the same ignored installation, compare
Bundler's loaded specifications with this checkout's lock and rerun affected
gates after isolation; installed files alone are not a source-bound receipt.
A new Ruby patch installation can require rebuilding locked native gems: inspect
an incompatible `libruby` load error with `otool -L`, then use `bundle pristine`
for this bundle's extension-bearing gems. Do not delete shared caches.

Firebase provisioning continues to invoke its separately pinned Firebase CLI
through `npx` under Node. This is separate from application dependency installs;
do not execute provisioning or store-release lanes as migration tests.

## Compatibility constraints

- Keep the web-only `@a2f0/ct-client` dependency pinned exactly. After an update,
  rerun `e2e/web/clickTracking.spec.ts` to verify opt-outs, the requested GPC
  override, safe metadata and refusal to collect outside the production origin.
- Hold React Native on 0.88 until Detox supports 0.89. Detox 20.51.4 calls APIs
  that 0.89 removed, so the app crashes when a test launches or reloads it, on
  [Android](https://github.com/wix/Detox/issues/4999) and
  [iOS](https://github.com/wix/Detox/issues/5004), and its Android
  [text matchers](https://github.com/wix/Detox/issues/5000) no longer see
  `<Text>`. Both Detox jobs gate merges. Check those issues and Detox's releases
  on each refresh. The upgrade also needs React Native CLI 21 and a direct
  `@react-native/community-cli-plugin` dev dependency.
- `@react-native/babel-preset` depends on Babel 7, so keep `@babel/*` on 7.x.
  Update its transitive packages with the direct ones, or the lock keeps two
  copies.
- React Native owns the React renderer, Babel 7 preset, Metro, Hermes, native
  pods, and Android toolchain. Keep Gradle, AGP, Kotlin, build tools, compile
  SDK, and NDK on the selected release's [template](https://github.com/react-native-community/rn-diff-purge)
  and Gradle plugin versions until both release builds and headless Detox suites
  validate a newer supported combination.
- Xcode 27 needs two things from the iOS app. Apps built with its SDK must adopt
  the [scene lifecycle](https://developer.apple.com/documentation/uikit/transitioning-to-the-uikit-scene-based-life-cycle)
  or UIKit stops them at launch, so `SceneDelegate.swift` and the scene manifest
  in `Info.plist` follow React Native's template. It also rejects deployment
  targets below iOS 15, which `ios/Podfile` raises for the pods' resource
  bundles; remove that loop when React Native 0.89 raises them itself. CI builds
  with the `macos-latest` image's Xcode, which can be older than a local one, so
  run the iOS release build and Detox suite locally after an Xcode update.
  Detox's URL helpers do not reach a scene delegate: test URL launches with
  `simctl openurl`, on a build whose `Info.plist` has a URL scheme. Only
  `bun run auth:provision` adds one.
- The Android target SDK deliberately diverges from the template: React Native
  0.88's targets 36, and this app targets 37 (Android 17) to adopt its
  [target-SDK behavior changes](https://developer.android.com/about/versions/17/behavior-changes-17).
  React Native 0.88 supports it: its debug manifests declare
  `ACCESS_LOCAL_NETWORK` and request it before reaching Metro at the emulator's
  `10.0.2.2`, and release builds load their libraries read-only from the APK.
  Detox grants declared permissions on install and reaches its server over
  `adb reverse` loopback. Espresso 3.7.0, which Detox 20.51 requires, idles
  loopers through `TestLooperManager` instead of the lock-free `MessageQueue`
  internals and no longer calls the removed
  [`InputManager.getInstance`](https://github.com/android/android-test/issues/2507);
  older Espresso versions fail on Android 17. The Android release build and the
  headless Detox suite on an API 37 emulator validated this combination. When a
  React Native release's template targets 37 or newer, return to its value. Rerun
  that validation on an Android 17 emulator after changing Detox, Espresso, or
  native dependencies that load native code, access the local network, or
  reflect on platform internals.
- CI's `detox-android` job replaces the runner image's Android command-line tools
  12.0 with 23.0: older `avdmanager` releases write `target=android-0` into AVDs
  on minor-versioned system images such as `android-37.0`, which breaks the
  emulator's graphics ([emulator runner issue](https://github.com/ReactiveCircus/android-emulator-runner/issues/482)).
  The job checks the created AVD's target. Remove the replacement when the runner
  image ships command-line tools 22.0 or newer.
- The Google Sign-In native module owns the supported GoogleSignIn pod range.
  Refresh its compatible pods together with `bundle exec pod update GoogleSignIn`.
  AppCheckCore's Swift implementation needs module maps for GoogleUtilities and
  RecaptchaInterop when linked as static libraries. Keep the scoped
  [`modular_headers`](https://guides.cocoapods.org/syntax/podfile.html#use_modular_headers_bang)
  entries in `ios/Podfile` until those podspecs provide modules themselves or the
  integration changes; verify a frozen pod install and the iOS release Detox suite
  before removing them.
- GoogleSignIn 10.1.0 is the SDK's [last CocoaPods release](https://github.com/google/GoogleSignIn-iOS/releases/tag/10.1.0),
  and CocoaPods trunk becomes read-only on 2026-12-02. Trunk has republished
  GoogleSignIn 10.1.0, AppAuth 3.0.0, and GTMAppAuth 6.0.0 as deprecated, which
  changed their `Podfile.lock` checksums. Regenerate the lock with
  `bundle exec pod install --repo-update`, never by hand, and verify it with
  `pod install --deployment`. Plan the module's opt-in Swift Package Manager
  resolution ([migration guide](https://github.com/google/GoogleSignIn-iOS/blob/main/MIGRATING_FROM_COCOAPODS.md))
  before the next GoogleSignIn SDK update. Verify it with a frozen install, the
  iOS release Detox suite, and the `modular_headers` entries above.
- Jest loads `jest.config.ts` through Node's
  [type stripping](https://nodejs.org/api/typescript.html#type-stripping), so keep
  that file to erasable syntax. Jest's fallback loader, `ts-node`, needs the
  JavaScript compiler API that TypeScript 7 removed.
- Firebase's Node requirement is now 24.12 or newer. Keep `.nvmrc` on the
  maintained Node 24 LTS line and the package engine consistent with Firebase's
  [published manifests](https://registry.npmjs.org/@firebase/app/latest).
- CocoaPods Core requires ActiveSupport below 8. Keep Ruby on the supported
  3.3 lane and ActiveSupport 7 until CocoaPods' [dependency requirements](https://rubygems.org/gems/cocoapods-core)
  and native builds support the newer combination. The `ruby/setup-ruby` steps
  in `.github/workflows/main.yml` and `TargetRubyVersion` in `.rubocop.yml`
  follow `.ruby-version`.
- Terraform/provider and Wrangler upgrades need the real-state and live-resource
  checks above. Fastlane's store lanes create identifiers/profiles, manage
  signing keychains, and publish builds; do not execute them as an upgrade test.
  Hold store-tool upgrades without an equivalent non-destructive preview of the
  affected operations.
- A security fix with real call sites here may still move the fastlane pin,
  after these checks. Record them in the PR, and say that no store action ran:
  - Read the release's changes to every action and library the lanes use.
  - Run the fastlane tests, whose fakes never reach `security` or Apple.
  - Load every lane without running it, and check the options the lanes pass.
  - Test the fix with fake credentials in a temporary home folder.
- Keep fastlane below 2.242.0. From there `create_keychain` and
  `delete_keychain` call the `security` gem instead of the shell. The tests here
  replace both actions, but a check that runs the real ones must also stub
  `Security::Command.run`, or it changes the machine's default keychain. Lift
  the cap once the checks above do that.
- The `Gemfile` names `psych` only for security. Without it, fastlane and
  CocoaPods load the 5.1.2 built into Ruby 3.3, which has
  [three](https://github.com/ruby/psych/security/advisories/GHSA-cc8r-2g8f-7gh9)
  [open](https://github.com/ruby/psych/security/advisories/GHSA-g66p-mmhj-j648)
  [advisories](https://github.com/ruby/psych/security/advisories/GHSA-jq8v-72r3-49jr).
  The range states the first fixed version, 5.5.4, and the lock fixes the exact
  one. Remove it when the pinned Ruby builds in 5.5.4 or newer.
- The `Gemfile` pins `rexml` to 3.4.4, which no advisory affects. From 3.4.5,
  CFPropertyList 3.0.8 crashes when it writes a plist. Remove the pin when a
  newer CFPropertyList fixes that. Update gems by name with
  `bundle update --conservative <gem>`, which leaves shared dependencies alone.

## Outstanding upstream advisories

The following tool dependencies currently lack a compatible owner update.
Re-audit them on every refresh; advisory counts belong in the PR.

- Gradle 9.4.1 is affected by the three high-severity advisories fixed in
  [Gradle 9.8.1](https://docs.gradle.org/9.8.1/release-notes.html).
  React Native 0.88's included Gradle settings plugin pins Kotlin 2.2.0, which
  cannot compile against Gradle 9.8.1's Kotlin 2.4 metadata. The public 8.14.6
  fix is below the Android Gradle plugin's minimum Gradle version. Revisit when
  React Native ships a compatible plugin or a supported public fix becomes
  available: 0.89's plugin moves to Kotlin 2.3.21. Require wrapper generation,
  Android release build, and headless Detox checks. Do not bypass Kotlin metadata
  compatibility checks.
- Markdownlint's math extension restricts KaTeX to its 0.16 line, below the
  [prototype-pollution gadget fix](https://github.com/advisories/GHSA-238p-pmpm-9mq7)
  in 0.18.2. The advisory requires prior prototype pollution and rendered output
  inserted into a page; this dependency is used by the Markdown linter. Remove
  the constraint when the owning extension accepts a fixed release and Markdown
  regression checks pass.
- Jest and its coverage plugin select glob 13 and 10, and through them minimatch
  10 and 9. Fixes start at
  [glob 14.0.6](https://github.com/advisories/GHSA-qxr8-q827-836c) and
  [minimatch 11.0.8](https://github.com/advisories/GHSA-c859-jr93-m5j4), outside
  their ranges. The older copies under Detox and `test-exclude` 6 predate the
  affected releases. These tools read only this repository's own patterns, so do
  not force a major; revisit their owner releases.
- Detox and its logger use stream-json 1, while fixes for
  [nested filtering](https://github.com/advisories/GHSA-528h-pc64-c93x),
  [JSONC parsing](https://github.com/advisories/GHSA-hqr4-qq8f-hg3x), and
  [prototype injection](https://github.com/advisories/GHSA-mjw6-4jj6-33hc)
  require the 3.6 line or newer. Do not force the incompatible major into Detox;
  revisit its owner releases and run both native suites.
- CocoaPods keeps Active Support on 7.2, while the
  [`safe_constantize` denial-of-service fix](https://github.com/advisories/GHSA-8474-xrp6-wh69)
  starts at 8.0.5.2. Neither CocoaPods nor fastlane calls that method. Take a
  fixed release when CocoaPods accepts Active Support 8. `bun audit` does not
  read `Gemfile.lock`, so check its gems against the
  [Ruby advisory database](https://github.com/rubysec/ruby-advisory-db).
  Check the gems built into Ruby too (`gem list --exact <gem>` marks them
  `default`): those missing from the lock load the built-in copy.

## Security integration checks

Markdownlint CLI now resolves the supported YAML API and patched TOML parser
through its own dependency ranges, without overrides. Preserve the integration
checks introduced for the TOML parser's
[GHSA-r4xh-jqrq-34v2](https://github.com/advisories/GHSA-r4xh-jqrq-34v2).
Markdownlint CLI merges explicit TOML configuration through `deep-extend`,
converting smol-toml's null-prototype tables into ordinary rule options.
`bun run test:markdownlint` checks the installed CLI with nested TOML options,
disabled rules, severity, inherited configuration, YAML, JSON, JavaScript class
options, and many flat TOML keys. `lint:md`, which CI and `bun run check` run,
runs these regressions first and then `lint:md:files`; the push gate runs
`lint:md:files` alone, since it runs no tests. Keep this boundary tested when
upgrading the CLI or replacing its merger.

Do not restore an override unless a current advisory and compatible integration
require it. The withdrawn Braces [GHSA-vfj7-8cjw-p6xm](https://github.com/advisories/GHSA-vfj7-8cjw-p6xm)
and sprintf-js [GHSA-hp3w-g68c-fv3c](https://github.com/advisories/GHSA-hp3w-g68c-fv3c)
records are not active findings; check the upstream status before carrying old
audit entries forward.

Wrangler now resolves patched Sharp through its own Miniflare dependency.
Keep `node scripts/checks/checkWranglerImages.mjs` as the regression check for
the resolved version and actual local Images emulator, even though the
application's Worker has no Images binding.
