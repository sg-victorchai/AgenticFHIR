# npm Audit Findings and Proposed Fixes

**Audit snapshot:** 2026-12-14
**Runtime:** Node.js 22.20.0, npm 10.9.3
**Status:** Findings documented; no dependency changes have been applied.

## Summary

The repository contains two independent npm projects and lockfiles. Audit each from its own project directory; the findings below must not be combined as if they were one dependency tree.

| Project         | Audit command                        | Findings                                                      |
| --------------- | ------------------------------------ | ------------------------------------------------------------- |
| Repository root | `npm audit` from the repository root | 3 high, 0 moderate, 0 low, 0 critical                         |
| SPA             | `cd fhirweb-spa && npm audit`        | 4 critical, 44 high, 42 moderate, 1 low (91 package findings) |

The SPA findings include optional Expo and React Native packages introduced through `fhirclient` -> `isomorphic-webcrypto` peer dependencies. npm reports these in the dependency tree even though this application is a browser SPA; confirm runtime reachability and bundle inclusion separately, but do not treat their audit findings as resolved without removing/updating the dependency path or documenting an accepted exception.

## Root Findings

The root manifest directly declares `react-router-dom` at `^6.30.0`. The root lockfile resolves the React Router family to versions in vulnerable ranges.

| Package                     | npm severity | Finding                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| --------------------------- | ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@remix-run/router`         | High         | Open redirect / XSS via redirect handling; protocol-relative same-origin redirect confusion. [GHSA-2w69-qvjg-hvjx](https://github.com/advisories/GHSA-2w69-qvjg-hvjx), [GHSA-2j2x-hqr9-3h42](https://github.com/advisories/GHSA-2j2x-hqr9-3h42)                                                                                                                                                                                                                                                                      |
| `react-router`              | High         | Untrusted, backslash, and tab-containing redirect paths; SSR hydration constructor injection; polynomial-time route-matching ReDoS. [GHSA-9jcx-v3wj-wh4m](https://github.com/advisories/GHSA-9jcx-v3wj-wh4m), [GHSA-wrjc-x8rr-h8h6](https://github.com/advisories/GHSA-wrjc-x8rr-h8h6), [GHSA-337j-9hxr-rhxg](https://github.com/advisories/GHSA-337j-9hxr-rhxg), [GHSA-7m2v-44vx-v55w](https://github.com/advisories/GHSA-7m2v-44vx-v55w), [GHSA-x8j4-g9rr-8j87](https://github.com/advisories/GHSA-x8j4-g9rr-8j87) |
| `react-router-dom` (direct) | High         | Inherits the vulnerable router packages and redirect behavior.                                                                                                                                                                                                                                                                                                                                                                                                                                                       |

The advisories' ranges include React Router versions through `7.18.2`; the router-related fixes therefore need to target patched releases outside the reported ranges, not simply refresh the current v6 lock resolution.

## SPA Findings Inventory

The lists below enumerate all 91 package findings from the SPA audit. `[direct]` means the package is declared directly in `fhirweb-spa/package.json`; other entries are transitive.

### Critical (4)

`cross-spawn`, `expo`, `shell-quote`, `xmldom`.

### High (44)

`@expo/cli`, `@expo/config`, `@expo/config-plugins`, `@expo/image-utils`, `@expo/mcp-tunnel`, `@expo/vector-icons`, `@typescript-eslint/eslint-plugin` [direct], `@typescript-eslint/parser` [direct], `@typescript-eslint/type-utils`, `@typescript-eslint/typescript-estree`, `@typescript-eslint/utils`, `@unimodules/react-native-adapter`, `@xmldom/xmldom`, `brace-expansion`, `browserslist`, `compression`, `decode-uri-component`, `expo-constants`, `expo-error-recovery`, `expo-font`, `fbemitter`, `fbjs`, `fhir-kit-client` [direct], `follow-redirects`, `image-size`, `isomorphic-fetch`, `js-yaml`, `lodash.pick`, `minimatch`, `nanoid`, `node-fetch`, `node-forge`, `postcss` [direct], `query-string`, `react-native-web`, `react-router`, `semver`, `source-map-js`, `tar`, `undici`, `vite` [direct], `ws`, `zod`, `zod-to-json-schema`.

### Moderate (42)

`@expo/configure-splash-screen`, `@expo/devcert`, `@expo/fingerprint`, `@expo/metro-config`, `@expo/plist`, `@expo/prebuild-config`, `@jest/transform`, `@jimp/core`, `@jimp/custom`, `@react-native/babel-plugin-codegen`, `@react-native/babel-preset`, `@react-native/codegen`, `@react-native/community-cli-plugin`, `@react-native/dev-middleware`, `@vitest/mocker`, `babel-jest`, `babel-plugin-istanbul`, `babel-plugin-module-resolver`, `babel-preset-expo`, `baseline-browser-mapping`, `chromium-edge-launcher`, `eslint` [direct], `expo-asset`, `expo-file-system`, `expo-linking`, `expo-modules-autolinking`, `file-entry-cache`, `flat-cache`, `glob`, `jimp`, `phin`, `postcss-selector-parser`, `qs`, `react-native`, `react-router-dom` [direct], `rimraf`, `terser`, `test-exclude`, `uuid`, `vitest` [direct], `xcode`, `xml2js`.

### Low (1)

`@babel/core`.

## Proposed Fixes

### 1. Resolve React Router Across Both Projects

- Upgrade each project's direct `react-router-dom` dependency and keep `react-router` and `@remix-run/router` resolutions aligned to patched versions outside the audit's affected ranges. The current advisories require at least the React Router release line beyond `7.18.2`.
- This is a major-version migration from v6. Review route definitions, loaders/actions, redirects, SSR/hydration usage, and tests before updating both manifests and lockfiles.
- Add or update tests for external/protocol-relative redirect inputs, backslashes, tabs, and route matching with trailing slashes.

### 2. Upgrade `fhir-kit-client`

- npm identifies `fhir-kit-client@2.0.3` as the available fix, which is a major upgrade from the current `1.9.2` declaration/resolution.
- Review the v2 migration notes and validate the client configuration, request/response behavior, error handling, and FHIR integration tests. This also addresses the vulnerable `query-string` dependency path reported through this package.

### 3. Update the ESLint and TypeScript-ESLint Toolchain Together

- Findings include direct `eslint`, `@typescript-eslint/eslint-plugin`, and `@typescript-eslint/parser`, plus vulnerable parser utilities and ESLint transitive packages.
- npm reports `eslint@10.17.0` as a fix but marks it as a major upgrade. Select a mutually supported ESLint / TypeScript-ESLint version set, then update the lint configuration and resolve any rule or plugin migration changes.
- Do not upgrade ESLint alone if the installed TypeScript-ESLint plugin/parser do not support that major.

### 4. Refresh Semver-Compatible SPA Dependencies

- Update the direct `postcss`, `vite`, and `vitest` dependencies to patched releases within their declared ranges where npm confirms a compatible fix. Regenerate `fhirweb-spa/package-lock.json` rather than editing lock entries by hand.
- Resolve the remaining transitive findings through their owning parents. Use `overrides` only for packages whose parent cannot yet be upgraded, and verify that the override satisfies the parent's supported range.
- For critical/high transitive findings such as `cross-spawn`, `shell-quote`, `xmldom`, `tar`, `undici`, and `node-forge`, inspect `npm explain <package>` and update the nearest direct dependency that brings each vulnerable version into the tree.

### 5. Remove or Modernize the Optional Expo Dependency Path

- `npm explain expo` traces the SPA's Expo and React Native packages through `fhirclient` -> `isomorphic-webcrypto` optional peer dependencies. The lockfile contains both legacy and modern Expo packages.
- Check whether the app needs the affected optional native crypto integration. If not, prefer a supported `fhirclient` / `isomorphic-webcrypto` dependency path that does not bring in the vulnerable optional Expo tree. If it is required, align Expo-related packages as a supported set and verify the actual installed versions.
- Do not apply a blanket override across Expo/React Native packages; their version families have coupled compatibility requirements.

### 6. Fix the Audit Tooling Failure Before Relying on Bulk Remediation

- With Node.js `22.20.0` and npm `10.9.3`, `npm audit fix --dry-run` and `npm audit fix --package-lock-only --dry-run` failed with `Cannot read properties of null (reading 'edgesOut')` while processing the SPA dependency graph.
- Reproduce with a clean `npm ci`, then retry using a current npm release compatible with the project's Node.js baseline. If the error remains, identify the implicated optional peer/lockfile edge and use targeted package updates rather than a blanket fix command.
- The audit's `fixAvailable: true` is not proof that the fix is non-breaking or that npm can apply it successfully; the report also identifies major upgrades for `fhir-kit-client` and ESLint.

## Verification Plan

After updates are implemented:

1. Run `npm ci` in the repository root and `npm audit` there.
2. Run `npm ci` in `fhirweb-spa/`, then `npm audit` and `npm audit --omit=dev` there.
3. Run `npm test`, `npm run lint`, and `npm run build` in `fhirweb-spa/`.
4. Review the final lockfile diff and run focused integration tests for FHIR requests, routing/redirects, and authentication.
5. Record any remaining audit findings with package path, exploitability context, owner, and an explicit risk acceptance; do not silently suppress them.
