# npm Audit Findings and Proposed Fixes

**Audit snapshot:** 2026-12-15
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

## Vulnerability Details by Advisory

The descriptions below come from the advisory records returned by npm at the audit snapshot date. Vulnerable ranges are the ranges reported by npm, not the versions currently installed. One advisory can affect multiple packages in a dependency tree; those package names are grouped in one row.

### Repository root

Audit summary: 0 critical, 3 high, 0 moderate, 0 low package findings. The table contains 7 unique advisory IDs; package paths sharing the same advisory are combined.

| Severity | Vulnerable package(s) | Affected versions | Vulnerability detail | Advisory |
| --- | --- | --- | --- | --- |
| high | `@remix-run/router` | `<=1.23.1` | React Router vulnerable to XSS via Open Redirects | [GHSA-2w69-qvjg-hvjx](https://github.com/advisories/GHSA-2w69-qvjg-hvjx) |
| high | `react-router` | `>=6.0.0 <7.18.3` | React Router: Polynomial-time ReDoS in matchPath and matchRoutes trailing-slash handling | [GHSA-x8j4-g9rr-8j87](https://github.com/advisories/GHSA-x8j4-g9rr-8j87) |
| moderate | `react-router` | `>=6.0.0 <6.30.2` | React Router has unexpected external redirect via untrusted paths | [GHSA-9jcx-v3wj-wh4m](https://github.com/advisories/GHSA-9jcx-v3wj-wh4m) |
| moderate | `react-router` | `>=6.4.0 <7.18.0` | React Router: Arbitrary Constructor Injection via deserializeErrors() in React Router SSR Hydration | [GHSA-337j-9hxr-rhxg](https://github.com/advisories/GHSA-337j-9hxr-rhxg) |
| moderate | `react-router` | `>=6.0.0 <7.18.0` | React Router: Open redirect via backslash in <Link> and useNavigate (CVE-2025-68470 bypass) | [GHSA-wrjc-x8rr-h8h6](https://github.com/advisories/GHSA-wrjc-x8rr-h8h6) |
| moderate | `react-router` | `>=6.4.0 <7.18.3` | React Router: Open redirect via tab character in redirect() paths — bypass of the CVE-2026-53669 / CVE-2026-40181 normalization | [GHSA-7m2v-44vx-v55w](https://github.com/advisories/GHSA-7m2v-44vx-v55w) |
| moderate | `@remix-run/router`, `react-router` | `>=1.3.0 <1.23.3`; `>=6.7.0 <6.30.4` | React Router's same-origin redirect with path starting // causes open redirect via protocol-relative URL reinterpretation | [GHSA-2j2x-hqr9-3h42](https://github.com/advisories/GHSA-2j2x-hqr9-3h42) |

### SPA

Audit summary: 4 critical, 44 high, 42 moderate, 1 low package findings. The table contains 134 unique advisory IDs; package paths sharing the same advisory are combined.

| Severity | Vulnerable package(s) | Affected versions | Vulnerability detail | Advisory |
| --- | --- | --- | --- | --- |
| critical | `cross-spawn` | `<6.0.7`; `>=7.0.0 <7.1.0` | cross-spawn: Command injection on Windows when spawning batch files | [GHSA-ghv9-86vm-4v8m](https://github.com/advisories/GHSA-ghv9-86vm-4v8m) |
| critical | `expo` | `<48.0.0` | Expo SDK has an OAuth vulnerability | [GHSA-wr5g-q49g-548w](https://github.com/advisories/GHSA-wr5g-q49g-548w) |
| critical | `shell-quote` | `>=1.8.4 <1.11.0` | shell-quote: `quote()` command injection via a line terminator in a token after a `{ comment }` token | [GHSA-pqg4-j6r4-53mv](https://github.com/advisories/GHSA-pqg4-j6r4-53mv) |
| critical | `xmldom` | `<=0.6.0` | xmldom allows multiple root nodes in a DOM | [GHSA-crh6-fp67-6883](https://github.com/advisories/GHSA-crh6-fp67-6883) |
| high | `brace-expansion` | `<1.1.17`; `>=2.0.0 <2.1.3`; `>=4.0.0 <5.0.8` | brace-expansion: DoS via unbounded expansion length causing an out-of-memory process crash | [GHSA-mh99-v99m-4gvg](https://github.com/advisories/GHSA-mh99-v99m-4gvg) |
| high | `brace-expansion` | `<1.1.18`; `>=2.0.0 <2.1.4`; `>=4.0.0 <5.0.9` | brace-expansion: DoS via unbounded intermediate arrays, bypassing the CVE-2026-14257 mitigation | [GHSA-rgw5-rvv9-x895](https://github.com/advisories/GHSA-rgw5-rvv9-x895) |
| high | `brace-expansion` | `<1.1.19`; `>=2.0.0 <2.1.5`; `>=4.0.0 <5.0.10` | brace-expansion: DoS via uncontrolled recursion in parseCommaParts causing stack exhaustion | [GHSA-6j4f-fj2g-mc7p](https://github.com/advisories/GHSA-6j4f-fj2g-mc7p) |
| high | `brace-expansion` | `<1.1.20`; `>=2.0.0 <2.1.6`; `>=4.0.0 <5.0.11` | brace-expansion: DoS via uncontrolled recursion on nested brace groups causing stack exhaustion | [GHSA-qhr7-859c-m2p7](https://github.com/advisories/GHSA-qhr7-859c-m2p7) |
| high | `browserslist` | `<=4.28.6` | Browserslist: Unbounded memory growth (no cache eviction) via distinct query results, leading to eventual OOM | [GHSA-c83g-rgw3-j3cx](https://github.com/advisories/GHSA-c83g-rgw3-j3cx) |
| high | `browserslist` | `<=4.28.6` | Browserslist: Uncaught crash / prototype write via untrusted browserslist-stats.json custom stats (normalizeStats) | [GHSA-73wf-gq98-2v4g](https://github.com/advisories/GHSA-73wf-gq98-2v4g) |
| high | `compression` | `<1.8.2` | compression vulnerable to Denial of Service via memory leak on premature response close | [GHSA-vc2v-76pw-4v95](https://github.com/advisories/GHSA-vc2v-76pw-4v95) |
| high | `cross-spawn` | `=6.0.6`; `>=7.0.4 <7.1.0` | cross-spawn: Argument injection on Windows via backslashes before a double quote | [GHSA-m6qr-m48x-3xhh](https://github.com/advisories/GHSA-m6qr-m48x-3xhh) |
| high | `cross-spawn` | `<6.0.8`; `>=7.0.0 <7.1.1` | cross-spawn: Command injection on Windows when the command is not a plain program name or path | [GHSA-w3gc-668g-rf8f](https://github.com/advisories/GHSA-w3gc-668g-rf8f) |
| high | `decode-uri-component` | `<=0.5.0` | decode-uri-component vulnerable to denial of service via quadratic replacement of percent-encoded runs | [GHSA-qr28-fpjm-wq7f](https://github.com/advisories/GHSA-qr28-fpjm-wq7f) |
| high | `follow-redirects` | `>=1.16.0 <1.16.1` | follow-redirects array-form headers bypass cross-origin credential stripping | [GHSA-q3jh-wrc6-jgq8](https://github.com/advisories/GHSA-q3jh-wrc6-jgq8) |
| high | `follow-redirects` | `>=1.16.0 <1.16.1` | follow-redirects sensitiveHeaders regex escaping can expose credential headers | [GHSA-8r9p-f939-6h3c](https://github.com/advisories/GHSA-8r9p-f939-6h3c) |
| high | `follow-redirects` | `>=1.16.0 <=1.16.1` | follow-redirects: Cross-realm sensitiveHeaders arrays are discarded and custom credentials can follow redirects | [GHSA-mrwp-f3q8-3g9p](https://github.com/advisories/GHSA-mrwp-f3q8-3g9p) |
| high | `node-forge` | `<=1.4.0` | Forge: ASN.1 resource exhaustion via BIT STRING decoding in asn1.fromDer | [GHSA-rhr8-3pm8-cq29](https://github.com/advisories/GHSA-rhr8-3pm8-cq29) |
| high | `node-forge` | `<=1.4.0` | Forge: Denial of service in TLS record processing via a record interleaved with a fragmented handshake message | [GHSA-8hrf-8g6f-7xwp](https://github.com/advisories/GHSA-8hrf-8g6f-7xwp) |
| high | `node-forge` | `<=1.4.0` | Forge: Denial of service in TLS record processing via call stack exhaustion | [GHSA-hqq3-7jhf-c5jx](https://github.com/advisories/GHSA-hqq3-7jhf-c5jx) |
| high | `node-forge` | `<=1.4.0` | Forge: PKCS#12 MAC forgery and constant-key PBE via zero iteration count | [GHSA-jc66-7q78-782g](https://github.com/advisories/GHSA-jc66-7q78-782g) |
| high | `node-forge` | `<=1.4.0` | Forge: Regular expression denial of service in PEM decoding (pem.decode) | [GHSA-7wch-p9px-956x](https://github.com/advisories/GHSA-7wch-p9px-956x) |
| high | `node-forge` | `<=1.4.0` | Forge: RSA PKCS#1 v1.5 signature forgery via non-canonical DigestInfo encoding | [GHSA-6qrw-m8cv-hcxf](https://github.com/advisories/GHSA-6qrw-m8cv-hcxf) |
| high | `node-forge` | `<=1.4.0` | Forge: X.509 basicConstraints bypass in verifyCertificateChain() via deprecated extension OIDs 2.5.29.10 and 2.5.29.13 | [GHSA-5x38-2vff-x55p](https://github.com/advisories/GHSA-5x38-2vff-x55p) |
| high | `image-size` | `>=0.6.3 <=2.0.2` | image-size: ICNS parser allows denial of service through an infinite loop | [GHSA-w3rx-r6r6-pgpr](https://github.com/advisories/GHSA-w3rx-r6r6-pgpr) |
| high | `image-size` | `>=1.2.0 <=2.0.2` | image-size: JXL and HEIF parsers allow denial of service through infinite loops | [GHSA-5p2g-fcmc-qvqq](https://github.com/advisories/GHSA-5p2g-fcmc-qvqq) |
| high | `js-yaml` | `>=3.0.0 <3.15.2`; `>=4.0.0 <4.3.2` | js-yaml: maxTotalMergeKeys does not limit CPU use for empty merge sources | [GHSA-2883-xcg3-v3hh](https://github.com/advisories/GHSA-2883-xcg3-v3hh) |
| high | `js-yaml` | `>=3.0.0 <3.15.1`; `>=4.0.0 <4.3.1` | JS-YAML: Quadratic CPU consumption in !!omap resolution (3.x and 4.x) — CVE-2026-59870 fix not backported | [GHSA-5p4m-2wfm-xmqj](https://github.com/advisories/GHSA-5p4m-2wfm-xmqj) |
| high | `vite` | `>=7.0.0 <=7.3.6` | launch-editor: `fs.existsSync()` existence check can be bypassed on Windows | [GHSA-587h-7wmj-h5pm](https://github.com/advisories/GHSA-587h-7wmj-h5pm) |
| high | `minimatch` | `>=9.0.0 <9.0.6` | minimatch has a ReDoS via repeated wildcards with non-matching literal in pattern | [GHSA-3ppc-4f35-3m26](https://github.com/advisories/GHSA-3ppc-4f35-3m26) |
| high | `minimatch` | `>=9.0.0 <9.0.7` | minimatch has ReDoS: matchOne() combinatorial backtracking via multiple non-adjacent GLOBSTAR segments | [GHSA-7r86-cg39-jmmj](https://github.com/advisories/GHSA-7r86-cg39-jmmj) |
| high | `minimatch` | `>=9.0.0 <9.0.7` | minimatch ReDoS: nested *() extglobs generate catastrophically backtracking regular expressions | [GHSA-23c5-xmqv-rm74](https://github.com/advisories/GHSA-23c5-xmqv-rm74) |
| high | `nanoid` | `<3.3.18` | nanoid: custom generators can loop indefinitely when size is zero | [GHSA-2v37-7h3g-55p8](https://github.com/advisories/GHSA-2v37-7h3g-55p8) |
| high | `node-fetch` | `<2.6.7` | node-fetch forwards secure headers to untrusted sites | [GHSA-r683-j2x4-v87g](https://github.com/advisories/GHSA-r683-j2x4-v87g) |
| high | `node-forge` | `<=1.4.0` | node-forge: RSA PKCS#1 v1.5 signature forgery via extra elements in nested DigestAlgorithm | [GHSA-2g46-22mc-6gwp](https://github.com/advisories/GHSA-2g46-22mc-6gwp) |
| high | `tar` | `<8.0.0` | node-tar async extract: deep symlink linkpath reaches quadratic getDirs, causing uncatchable heap-exhaustion DoS | [GHSA-5qxq-cgm8-6j7r](https://github.com/advisories/GHSA-5qxq-cgm8-6j7r) |
| high | `tar` | `>=7.5.0 <8.0.0` | node-tar parses PAX extended headers by newline-splitting instead of length-delimiting, causing record dropping and forged-field injection | [GHSA-rgjp-p5j7-w36x](https://github.com/advisories/GHSA-rgjp-p5j7-w36x) |
| high | `tar` | `<8.0.0` | node-tar PathReservations.getDirs() quadratic memory amplification via unbounded symlink linkpath depth — uncatchable OOM process kill | [GHSA-xm6h-2993-3ch9](https://github.com/advisories/GHSA-xm6h-2993-3ch9) |
| high | `tar` | `<8.0.2` | node-tar: A small archive exhausts memory or CPU through path-reservation bookkeeping | [GHSA-7c32-79xj-j3jp](https://github.com/advisories/GHSA-7c32-79xj-j3jp) |
| high | `tar` | `<8.0.0` | node-tar: Archive framing differential from PAX size still being applied to GNU/PAX meta entries via ReadEntry and related size/precedence inconsistencies | [GHSA-qv2w-fc3h-pm27](https://github.com/advisories/GHSA-qv2w-fc3h-pm27) |
| high | `tar` | `<8.0.0` | node-tar: Decompression within the ratio limit is buffered in memory without backpressure, and zero-size entries queue without bound | [GHSA-9hmx-4f52-v64x](https://github.com/advisories/GHSA-9hmx-4f52-v64x) |
| high | `tar` | `<8.0.0` | node-tar: Denial of service via unbounded memory allocation bypassing maxDecompressionRatio | [GHSA-9239-v992-p74f](https://github.com/advisories/GHSA-9239-v992-p74f) |
| high | `tar` | `<8.0.0` | node-tar: Global PAX extended header injects attacker-controlled linkpath into tar.Parser entries, bypassing strict-mode validation | [GHSA-ffhw-4r4q-5cwv](https://github.com/advisories/GHSA-ffhw-4r4q-5cwv) |
| high | `tar` | `<8.0.0` | node-tar: Incomplete NUL-byte truncation in ustar, GNU, and PAX names causes name differentials and async crashes | [GHSA-wpwg-r92p-fjjh](https://github.com/advisories/GHSA-wpwg-r92p-fjjh) |
| high | `tar` | `<8.0.0` | node-tar: Newline injection in PAX extended-header records enables entry-attribute forgery (path overwrite → npm postinstall RCE on Windows) | [GHSA-mpg7-vg3p-wc3m](https://github.com/advisories/GHSA-mpg7-vg3p-wc3m) |
| high | `tar` | `>=7.0.0 <7.5.24` | node-tar: Non-finite PAX size (Infinity) bypasses validation, causing extraction entry loss and an uncaught exception when re-packing | [GHSA-ph3c-p786-j4rp](https://github.com/advisories/GHSA-ph3c-p786-j4rp) |
| high | `tar` | `<8.0.0` | node-tar: SymbolicLink extraction escapes the extraction directory on non-Windows hosts via a backslash separator differential | [GHSA-hqgx-p3r3-2cfg](https://github.com/advisories/GHSA-hqgx-p3r3-2cfg) |
| high | `tar` | `>=7.5.5 <8.0.0` | node-tar: Symlink containment bypass via chained symlinks lets tar.x() create links that resolve outside the extraction directory (regression since 7.5.5) | [GHSA-3wwj-8j6r-q339](https://github.com/advisories/GHSA-3wwj-8j6r-q339) |
| high | `tar` | `<8.0.0` | node-tar: Symlink containment bypass via nested symlink + '..' (lexical linkpath check) | [GHSA-mhqm-9wj8-w7r4](https://github.com/advisories/GHSA-mhqm-9wj8-w7r4) |
| high | `tar` | `>=7.5.5 <8.0.0` | node-tar: Symlink linkpath containment bypass via entry paths ending in '/.' | [GHSA-jmj2-9c5q-vw73](https://github.com/advisories/GHSA-jmj2-9c5q-vw73) |
| high | `tar` | `<8.0.0` | node-tar: Symlink linkpath escape check is lexical: '..' after an in-archive symlink creates symlinks outside the extraction directory | [GHSA-gvrf-jx37-rjv5](https://github.com/advisories/GHSA-gvrf-jx37-rjv5) |
| high | `tar` | `>=7.5.5 <8.0.0` | node-tar: Symlink target escapes the extraction directory through an in-archive symlink chain | [GHSA-4pf9-5fpx-xmr6](https://github.com/advisories/GHSA-4pf9-5fpx-xmr6) |
| high | `tar` | `<8.0.0` | node-tar: Uncapped linkpath drives quadratic getDirs in async path reservation causing uncatchable OOM DoS | [GHSA-343g-5v7x-x325](https://github.com/advisories/GHSA-343g-5v7x-x325) |
| high | `tar` | `<=7.5.20` | node-tar: Uncontrolled recursion in mapHas/filesFilter allows uncatchable stack-overflow DoS via crafted long-path tar with member selection | [GHSA-r292-9mhp-454m](https://github.com/advisories/GHSA-r292-9mhp-454m) |
| high | `postcss` | `<=8.5.11` | PostCSS: Arbitrary file read and information disclosure via attacker-controlled sourceMappingURL in CSS comments | [GHSA-6g55-p6wh-862q](https://github.com/advisories/GHSA-6g55-p6wh-862q) |
| high | `postcss` | `<=8.5.17` | PostCSS: Path Traversal in Previous Source Map Auto-Loading (sourceMappingURL) leads to Arbitrary .map File Disclosure | [GHSA-r28c-9q8g-f849](https://github.com/advisories/GHSA-r28c-9q8g-f849) |
| high | `lodash.pick` | `>=4.0.0 <=4.4.0` | Prototype Pollution in lodash | [GHSA-p6mc-m468-83gw](https://github.com/advisories/GHSA-p6mc-m468-83gw) |
| high | `react-router` | `>=6.0.0 <7.18.3` | React Router: Polynomial-time ReDoS in matchPath and matchRoutes trailing-slash handling | [GHSA-x8j4-g9rr-8j87](https://github.com/advisories/GHSA-x8j4-g9rr-8j87) |
| high | `semver` | `>=7.0.0 <7.5.2` | semver vulnerable to Regular Expression Denial of Service | [GHSA-c2qf-rxjj-qqgw](https://github.com/advisories/GHSA-c2qf-rxjj-qqgw) |
| high | `source-map-js` | `>=1.0.0 <1.2.2` | source-map-js allows event-loop denial of service through indexed source-map section offsets | [GHSA-68fv-2mgg-jv7q](https://github.com/advisories/GHSA-68fv-2mgg-jv7q) |
| high | `undici` | `>=4.2.1 <6.29.1` | undici vulnerable to Denial of Service via TLS 1.2 certificate-changing renegotiation | [GHSA-qrxm-fqhp-jwvm](https://github.com/advisories/GHSA-qrxm-fqhp-jwvm) |
| high | `undici` | `>=6.23.0 <6.29.1` | undici vulnerable to Denial of Service via unhandled error on excessive content-encodings | [GHSA-xjj6-f33q-929c](https://github.com/advisories/GHSA-xjj6-f33q-929c) |
| high | `undici` | `>=6.7.0 <6.28.1` | undici vulnerable to Denial of Service via unrequested WebSocket subprotocol | [GHSA-rfgv-xxqx-mfg5](https://github.com/advisories/GHSA-rfgv-xxqx-mfg5) |
| high | `undici` | `>=4.0.0 <6.29.1` | undici vulnerable to TLS certificate validation bypass via dropped tls options in Agent | [GHSA-2m5v-pch6-74hx](https://github.com/advisories/GHSA-2m5v-pch6-74hx) |
| high | `ws` | `>=6.0.0 <6.2.7`; `>=7.0.0 <7.5.14`; `>=8.0.0 <8.23.0` | ws: Memory exhaustion DoS via unbounded automatic pong responses | [GHSA-37g9-w4hg-h9qr](https://github.com/advisories/GHSA-37g9-w4hg-h9qr) |
| high | `xmldom` | `<=0.6.0` | xmldom has XML injection through unvalidated DocumentType serialization | [GHSA-f6ww-3ggp-fr8h](https://github.com/advisories/GHSA-f6ww-3ggp-fr8h) |
| high | `xmldom` | `<=0.6.0` | xmldom has XML node injection through unvalidated comment serialization | [GHSA-j759-j44w-7fr8](https://github.com/advisories/GHSA-j759-j44w-7fr8) |
| high | `xmldom` | `<=0.6.0` | xmldom has XML node injection through unvalidated processing instruction serialization | [GHSA-x6wf-f3px-wcqx](https://github.com/advisories/GHSA-x6wf-f3px-wcqx) |
| high | `@xmldom/xmldom`, `xmldom` | `<=0.6.0`; `>=0.7.0 <=0.8.13` | xmldom: Attribute name injection via setAttribute() bypasses requireWellFormed | [GHSA-4w3w-2rp5-g8jm](https://github.com/advisories/GHSA-4w3w-2rp5-g8jm) |
| high | `@xmldom/xmldom`, `xmldom` | `<=0.6.0`; `>=0.7.0 <=0.8.14` | xmldom: DocType `name` Injection Bypasses requireWellFormed | [GHSA-27p8-2357-5qqv](https://github.com/advisories/GHSA-27p8-2357-5qqv) |
| high | `@xmldom/xmldom`, `xmldom` | `<=0.6.0`; `>=0.7.0 <=0.8.13` | xmldom: Element name injection via createElement() bypasses requireWellFormed | [GHSA-w2rr-34g9-rvrj](https://github.com/advisories/GHSA-w2rr-34g9-rvrj) |
| high | `@xmldom/xmldom` | `>=0.7.0 <=0.8.14` | xmldom: End-tag Whitespace-Trim Regex ReDoS — quadratic backtracking in the 0.8.x end-tag parser | [GHSA-x4fp-j954-r2f4](https://github.com/advisories/GHSA-x4fp-j954-r2f4) |
| high | `@xmldom/xmldom`, `xmldom` | `<=0.6.0`; `>=0.7.0 <=0.8.14` | xmldom: Processing Instruction Target Injection Bypasses requireWellFormed | [GHSA-c7q8-3ch8-vqpv](https://github.com/advisories/GHSA-c7q8-3ch8-vqpv) |
| high | `@xmldom/xmldom`, `xmldom` | `>=0.1.5 <=0.6.0`; `>=0.7.0 <=0.8.14` | xmldom: Quadratic-memory consumption | [GHSA-965w-775f-mr7g](https://github.com/advisories/GHSA-965w-775f-mr7g) |
| high | `@xmldom/xmldom`, `xmldom` | `<=0.6.0`; `>=0.7.0 <=0.8.14` | xmldom: Quadratic-time attribute deduplication | [GHSA-8344-3jmq-59r6](https://github.com/advisories/GHSA-8344-3jmq-59r6) |
| high | `@xmldom/xmldom`, `xmldom` | `>=0.3.0 <=0.6.0`; `>=0.7.0 <=0.8.14` | xmldom: Quadratic-time parsing via the malformed-input recovery path — `parseElementStartPart` re-scan and `normalize()` adjacent-text merge | [GHSA-93r5-fhx6-vmg9](https://github.com/advisories/GHSA-93r5-fhx6-vmg9) |
| high | `xmldom` | `<=0.6.0` | xmldom: Uncontrolled recursion in XML serialization leads to DoS | [GHSA-2v35-w6hq-6mfw](https://github.com/advisories/GHSA-2v35-w6hq-6mfw) |
| high | `xmldom` | `<=0.6.0` | xmldom: XML injection via unsafe CDATA serialization allows attacker-controlled markup insertion | [GHSA-wh4c-j3r5-mjhp](https://github.com/advisories/GHSA-wh4c-j3r5-mjhp) |
| high | `zod` | `<4.6.6` | Zod can exhaust memory while validating oversized constrained collections | [GHSA-mrhx-c7xc-m3w5](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5) |
| moderate | `baseline-browser-mapping` | `>=2.0.0 <2.11.0` | baseline-browser-mapping process termination on invalid input causes denial of service | [GHSA-w5vr-8v7q-w6rv](https://github.com/advisories/GHSA-w5vr-8v7q-w6rv) |
| moderate | `brace-expansion` | `<1.1.21`; `>=2.0.0 <2.1.7`; `>=4.0.0 <5.0.12` | brace-expansion: Quadratic-time expansion of the `{a},b}` rewrite causes CPU denial of service | [GHSA-q2hr-2g5m-vwhr](https://github.com/advisories/GHSA-q2hr-2g5m-vwhr) |
| moderate | `decode-uri-component` | `<=0.4.2` | decode-uri-component: Denial of service via exponential decoding of malformed percent-encoded input | [GHSA-vcc3-ghjq-m6fr](https://github.com/advisories/GHSA-vcc3-ghjq-m6fr) |
| moderate | `node-forge` | `<=1.4.0` | Forge: AES-GCM authentication bypass via unvalidated tagLength option | [GHSA-5cwg-6vw7-rj6p](https://github.com/advisories/GHSA-5cwg-6vw7-rj6p) |
| moderate | `node-forge` | `<=1.4.0` | Forge: Prototype Pollution in forge.http cookie handling via a malicious Set-Cookie | [GHSA-6wvx-3r32-xmcg](https://github.com/advisories/GHSA-6wvx-3r32-xmcg) |
| moderate | `node-forge` | `>=0.1.2 <=1.4.2` | Forge: ReDoS in forge.http response header and cookie trimming | [GHSA-6cv4-p8m7-4r25](https://github.com/advisories/GHSA-6cv4-p8m7-4r25) |
| moderate | `node-forge` | `<=1.4.2` | Forge: TLS client crash on a handshake record received without a session | [GHSA-j8rw-jp99-435v](https://github.com/advisories/GHSA-j8rw-jp99-435v) |
| moderate | `node-forge` | `<=1.4.2` | Forge: TLS client crash on an unsupported ServerHello compression method | [GHSA-w4xr-hqv8-ch44](https://github.com/advisories/GHSA-w4xr-hqv8-ch44) |
| moderate | `node-forge` | `<=1.4.0` | Forge: TLS client crash when the server sends no certificate | [GHSA-525v-9gp9-w22h](https://github.com/advisories/GHSA-525v-9gp9-w22h) |
| moderate | `node-forge` | `<=1.4.0` | Forge: X.509 pathLenConstraint not enforced by verifyCertificateChain() for CA certificates without keyUsage | [GHSA-h46v-rmh6-fq4f](https://github.com/advisories/GHSA-h46v-rmh6-fq4f) |
| moderate | `glob` | `>=13.0.5 <=14.0.5` | Glob : `ignore` patterns lack the braceExpandMax limit applied to `pattern` | [GHSA-qxr8-q827-836c](https://github.com/advisories/GHSA-qxr8-q827-836c) |
| moderate | `glob` | `>=9.0.0 <13.0.7` | Glob: AbortSignal cancellation bypass allows post-timeout filesystem traversal | [GHSA-3g3m-2fjr-6pw4](https://github.com/advisories/GHSA-3g3m-2fjr-6pw4) |
| moderate | `glob` | `<=14.0.5` | Glob: Absolute `ignore` pattern silently bypassed when `root`/`cwd` path contains braces | [GHSA-c6wh-w8c3-cv3g](https://github.com/advisories/GHSA-c6wh-w8c3-cv3g) |
| moderate | `vite` | `>=7.0.0 <=7.3.6` | launch-editor: Editor CLI flag misinterpretation causing arbitrary command execution for some editors | [GHSA-r825-w8mm-5pxw](https://github.com/advisories/GHSA-r825-w8mm-5pxw) |
| moderate | `vite` | `>=7.0.0 <=7.3.6` | launch-editor: escapeCmdArgs() omits % escaping on Windows | [GHSA-698v-4r3x-3vcv](https://github.com/advisories/GHSA-698v-4r3x-3vcv) |
| moderate | `minimatch` | `>=7.0.0 <11.0.1` | minimatch has potential denial of service via globparts amplification | [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249) |
| moderate | `minimatch` | `>=7.4.0 <=11.0.7` | minimatch: minimatch.escape() output matches more or less than the literal input | [GHSA-c859-jr93-m5j4](https://github.com/advisories/GHSA-c859-jr93-m5j4) |
| moderate | `xmldom` | `<=0.6.0` | Misinterpretation of malicious XML input | [GHSA-5fg8-2547-mr8q](https://github.com/advisories/GHSA-5fg8-2547-mr8q) |
| moderate | `tar` | `>=7.0.0 <8.0.0` | node-tar: ReadEntry pending PAX size reapplication permits metadata-body file smuggling  | [GHSA-p96f-8xj2-g85p](https://github.com/advisories/GHSA-p96f-8xj2-g85p) |
| moderate | `phin` | `<3.7.1` | phin may include sensitive headers in subsequent requests after redirect | [GHSA-x565-32qp-m3vf](https://github.com/advisories/GHSA-x565-32qp-m3vf) |
| moderate | `postcss` | `<8.5.10` | PostCSS has XSS via Unescaped </style> in its CSS Stringify Output | [GHSA-qx2v-qp2m-jg93](https://github.com/advisories/GHSA-qx2v-qp2m-jg93) |
| moderate | `postcss` | `<=8.5.22` | PostCSS: incomplete fix of GHSA-6g55-p6wh-862q — attacker-controlled sourceMappingURL reads arbitrary .map files when `from` is unset | [GHSA-fxqj-rqcc-2cmp](https://github.com/advisories/GHSA-fxqj-rqcc-2cmp) |
| moderate | `postcss-selector-parser` | `<6.1.5` | PostCSS: Quadratic complexity in flat selector parsing allows CPU exhaustion | [GHSA-rj75-hqrm-r3gf](https://github.com/advisories/GHSA-rj75-hqrm-r3gf) |
| moderate | `qs` | `>=6.7.0 <=6.16.0` | qs : qs.stringify with arrayFormat 'comma' throws an uncaught TypeError on array elements carrying a non-callable own toString (DoS) | [GHSA-6pq8-jhm2-2vcw](https://github.com/advisories/GHSA-6pq8-jhm2-2vcw) |
| moderate | `qs` | `>=6.14.2 <=6.15.3` | qs array-limit bypass via bracket-key comma parsing | [GHSA-x5fp-wj9c-mxmx](https://github.com/advisories/GHSA-x5fp-wj9c-mxmx) |
| moderate | `qs` | `>=2.2.5 <6.16.0` | qs: Denial of Service via Attacker Controlled isBuffer | [GHSA-4mjr-xmp4-gh2g](https://github.com/advisories/GHSA-4mjr-xmp4-gh2g) |
| moderate | `react-router` | `>=6.4.0 <7.18.0` | React Router: Arbitrary Constructor Injection via deserializeErrors() in React Router SSR Hydration | [GHSA-337j-9hxr-rhxg](https://github.com/advisories/GHSA-337j-9hxr-rhxg) |
| moderate | `react-router-dom` | `>=6.30.2 <=6.30.5` | React Router: Open redirect leading to XSS | [GHSA-jjmj-jmhj-qwj2](https://github.com/advisories/GHSA-jjmj-jmhj-qwj2) |
| moderate | `react-router` | `>=6.0.0 <7.18.0` | React Router: Open redirect via backslash in <Link> and useNavigate (CVE-2025-68470 bypass) | [GHSA-wrjc-x8rr-h8h6](https://github.com/advisories/GHSA-wrjc-x8rr-h8h6) |
| moderate | `react-router` | `>=6.4.0 <7.18.3` | React Router: Open redirect via tab character in redirect() paths — bypass of the CVE-2026-53669 / CVE-2026-40181 normalization | [GHSA-7m2v-44vx-v55w](https://github.com/advisories/GHSA-7m2v-44vx-v55w) |
| moderate | `terser` | `>=5.0.0 <5.51.3` | Terser: Input sourcemap sourcesContent leaks, revealing input source code | [GHSA-6jpm-p5cq-9q44](https://github.com/advisories/GHSA-6jpm-p5cq-9q44) |
| moderate | `undici` | `<6.28.0` | undici vulnerable to cookie attribute injection via unsanitized domain and unparsed setCookie fields | [GHSA-v3r7-h72x-cjcm](https://github.com/advisories/GHSA-v3r7-h72x-cjcm) |
| moderate | `undici` | `<6.28.0` | undici vulnerable to CRLF Injection via blob-like body 'type' property | [GHSA-m8rv-5g2x-5cg5](https://github.com/advisories/GHSA-m8rv-5g2x-5cg5) |
| moderate | `undici` | `>=6.5.0 <6.29.1` | undici vulnerable to Denial of Service via unbounded memory in the EventSource parser | [GHSA-4qv8-2p9j-2685](https://github.com/advisories/GHSA-4qv8-2p9j-2685) |
| moderate | `undici` | `>=6.25.0 <6.28.1` | undici vulnerable to Denial of Service via unhandled error in WebSocket permessage-deflate decompression | [GHSA-3wwx-pv8p-q78v](https://github.com/advisories/GHSA-3wwx-pv8p-q78v) |
| moderate | `undici` | `<6.28.0` | undici vulnerable to downstream response desynchronization via retry interceptor | [GHSA-8xcm-r25x-g524](https://github.com/advisories/GHSA-8xcm-r25x-g524) |
| moderate | `undici` | `>=5.15.0 <6.29.1` | undici WebSocket client vulnerable to Denial of Service via unbounded automatic PONG buffering | [GHSA-9fm3-97px-rjf6](https://github.com/advisories/GHSA-9fm3-97px-rjf6) |
| moderate | `uuid` | `<11.1.1` | uuid: Missing buffer bounds check in v3/v5/v6 when buf is provided | [GHSA-w5hq-g745-h8pq](https://github.com/advisories/GHSA-w5hq-g745-h8pq) |
| moderate | `vite` | `>=7.0.0 <=7.3.6` | Vite: Files outside `server.fs.allow` could be served when project paths match system paths on non-Windows machine | [GHSA-rq7h-c2jc-7f22](https://github.com/advisories/GHSA-rq7h-c2jc-7f22) |
| moderate | `@vitest/mocker` | `>=2.1.0-beta.7 <4.1.12` | Vitest: Code injection via unauthenticated manual mock registration | [GHSA-qxg6-89mg-rqv8](https://github.com/advisories/GHSA-qxg6-89mg-rqv8) |
| moderate | `@vitest/mocker`, `vitest` | `>=2.1.0 <4.1.11` | Vitest: Path Traversal / Arbitrary File Read via @vitest/mocker Redirect Mock | [GHSA-82fw-gwwq-j7x9](https://github.com/advisories/GHSA-82fw-gwwq-j7x9) |
| moderate | `xml2js` | `<0.5.0` | xml2js is vulnerable to prototype pollution | [GHSA-776f-qx25-q3cc](https://github.com/advisories/GHSA-776f-qx25-q3cc) |
| moderate | `@xmldom/xmldom`, `xmldom` | `<=0.6.0`; `>=0.7.0 <=0.8.14` | xmldom: Parser silently accepts a not-well-formed end tag whose name is followed by a line break and trailing content | [GHSA-6h8r-xr42-gp59](https://github.com/advisories/GHSA-6h8r-xr42-gp59) |
| moderate | `@xmldom/xmldom`, `xmldom` | `<=0.6.0`; `>=0.7.0 <=0.8.14` | xmldom: XML fragment injection via invalid EntityReference.nodeName during requireWellFormed serialization | [GHSA-6gmq-8vp8-gcm6](https://github.com/advisories/GHSA-6gmq-8vp8-gcm6) |
| low | `@babel/core` | `<=7.29.0` | @babel/core: Arbitrary File Read via sourceMappingURL Comment | [GHSA-4x5r-pxfx-6jf8](https://github.com/advisories/GHSA-4x5r-pxfx-6jf8) |
| low | `node-forge` | `<=1.4.0` | Forge: ASN.1 OID first arc truncation in asn1.oidToDer | [GHSA-4642-5mcj-2rqw](https://github.com/advisories/GHSA-4642-5mcj-2rqw) |
| low | `node-forge` | `<=1.4.0` | Forge: Certificate signature verified with the issuer's RSA signature scheme | [GHSA-9wg5-mj3p-v49q](https://github.com/advisories/GHSA-9wg5-mj3p-v49q) |
| low | `node-forge` | `<=1.4.0` | Forge: Denial of Service via infinite loop in BigInteger.modInverse() with negative input (incomplete fix of CVE-2026-33891) | [GHSA-h6cr-wjv9-3cpp](https://github.com/advisories/GHSA-h6cr-wjv9-3cpp) |
| low | `node-forge` | `<=1.4.2` | Forge: Ed25519 signature verification accepts small-order public keys | [GHSA-6889-vf6x-f3g5](https://github.com/advisories/GHSA-6889-vf6x-f3g5) |
| low | `node-forge` | `<=1.4.0` | Forge: Incomplete PKCS#7 padding validation in AES/DES CBC and ECB decryption | [GHSA-2vgq-wchc-25w7](https://github.com/advisories/GHSA-2vgq-wchc-25w7) |
| low | `node-forge` | `<=1.4.3` | Forge: RSA multi-prime private keys are read as two-prime keys, and signatures leak a factor of the modulus | [GHSA-w73w-hhm4-q25p](https://github.com/advisories/GHSA-w73w-hhm4-q25p) |
| low | `node-forge` | `<=1.4.0` | Forge: verifyCertificateChain() removes trusted CA certificates with the same subject from the CA store | [GHSA-4487-j8r4-4g2f](https://github.com/advisories/GHSA-4487-j8r4-4g2f) |
| low | `postcss-selector-parser` | `>=6.1.0 <6.1.3` | postcss-selector-parser allows denial of service through uncontrolled AST recursion | [GHSA-w9m9-85wc-3x92](https://github.com/advisories/GHSA-w9m9-85wc-3x92) |
| low | `undici` | `<6.28.1` | undici vulnerable to downstream response splitting via retry interceptor | [GHSA-r53p-7pc4-xj5r](https://github.com/advisories/GHSA-r53p-7pc4-xj5r) |
| low | `vite` | `>=7.0.0 <=7.3.6` | Vite: Cross origin script execution through Vite custom middleware | [GHSA-9jrq-w75r-8gcw](https://github.com/advisories/GHSA-9jrq-w75r-8gcw) |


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
