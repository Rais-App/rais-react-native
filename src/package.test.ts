/**
 * The package as a whole (SDK 1.2.0, test U-15): one version everywhere it is written, every option read by both native records, the
 * close-from-code function on both platforms, the public API unchanged but for `dismissRaisCheckout`, and an npm set-up that installs from
 * a fresh clone. The native halves cannot be compiled without an Expo app around them, so their sources are read as text.
 */
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { toNativeOptions } from "./options";
import type { RaisCheckoutResult, RaisErrorCode } from "./types";

/** The compiled test runs from `build-test/`; the package is one folder up. */
const root = join(__dirname, "..");
const read = (path: string) => readFileSync(join(root, path), "utf8");

const pkg = JSON.parse(read("package.json")) as { version: string; packageManager?: string; scripts: Record<string, string>; files: string[] };
const version = pkg.version;
const [major, minor] = version.split(".");
const swift = read("ios/RaisModule.swift");
const kotlin = read("android/src/main/java/app/rais/reactnative/RaisModule.kt");
const gradle = read("android/build.gradle");
const podspec = read("ios/RaisReactNative.podspec");
const readme = read("README.md");

/** Every match of the first group of `pattern` (global) in `text`. */
function all(text: string, pattern: RegExp): string[] {
  return [...text.matchAll(pattern)].map((match) => match[1]);
}

test("the version is a plain x.y.z", () => {
  assert.match(version, /^\d+\.\d+\.\d+$/);
});

test("package-lock.json names the version of package.json, in both places", () => {
  const lock = JSON.parse(read("package-lock.json")) as { version: string; packages: Record<string, { version?: string }> };
  assert.equal(lock.version, version);
  assert.equal(lock.packages[""].version, version);
});

test("android/build.gradle names the version twice, and the Android SDK of the same version", () => {
  assert.deepEqual(all(gradle, /^version\s*=\s*'([^']+)'/gm), [version]);
  assert.deepEqual(all(gradle, /versionName\s+"([^"]+)"/g), [version]);
  assert.deepEqual(all(gradle, /"app\.rais:rais-android:([^"]+)"/g), [version]);
});

test("the podspec takes its version from package.json and asks for the iOS SDK ~> major.minor", () => {
  assert.match(podspec, /s\.version\s*=\s*package\['version'\]/);
  assert.deepEqual(all(podspec, /s\.dependency\s+'Rais',\s*'~>\s*([^']+)'/g), [`${major}.${minor}`]);
});

test("the README installs this version from GitHub, with the two native SDKs of the same version", () => {
  const npm = all(readme, /npm install github:Rais-App\/rais-react-native#([^\s`]+)/g);
  const pod = all(readme, /pod 'Rais', :git => 'https:\/\/github\.com\/Rais-App\/rais-ios\.git', :tag => '([^']+)'/g);
  const android = all(readme, /app\.rais:rais-android:([^\s`")]+)/g);
  assert.ok(npm.length > 0 && pod.length > 0 && android.length > 0, "the three install lines are in the README");
  for (const named of [...npm, ...pod, ...android]) assert.equal(named, version);
  // any other x.y.z of the SDKs in the README is this version too (the CHANGELOG keeps the old ones)
  for (const named of all(readme, /\b(1\.\d+\.\d+)\b/g)) assert.equal(named, version);
});

test("the README does not lead with an install that fails: the npm package is not published", () => {
  assert.doesNotMatch(readme, /npx expo install @rais-app\/react-native/);
  assert.doesNotMatch(readme, /^npm install @rais-app\/react-native/m);
});

test("the CHANGELOG has an entry for this version", () => {
  assert.match(read("CHANGELOG.md"), new RegExp(`^## ${version.replace(/\./g, "\\.")} \\(`, "m"));
});

test("the CHANGELOG says what the podspec and Gradle ask for, and files each line under its platform", () => {
  const changelog = read("CHANGELOG.md");
  const preamble = changelog.split(/^## /m)[0];
  // the podspec's `~> 1.2` takes any later 1.x; only Android is pinned to this exact version
  assert.doesNotMatch(preamble, /same minor version/);
  assert.ok(preamble.includes(`\`Rais ~> ${major}.${minor}\``), "the iOS SDK as the podspec asks for it");
  assert.ok(preamble.includes(`\`app.rais:rais-android:${version}\``), "the Android SDK as Gradle asks for it");
  const entry = changelog.split(/^## /m).find((part) => part.startsWith(`${version} `)) ?? "";
  const ios = entry.split("\n").filter((line) => line.startsWith("- iOS:"));
  assert.equal(ios.length, 1);
  assert.doesNotMatch(ios[0], /npm ci|Requires/, "neither the npm set-up nor the requirements are iOS only");
  assert.match(entry, /^- Install: `npm ci` works from a fresh clone.*Requires the iOS SDK `Rais ~> \d+\.\d+` and `app\.rais:rais-android:/m);
});

test("every option sent to the native modules is a @Field of both records (presentationStyle is iOS only)", () => {
  const sent = Object.keys(toNativeOptions({ checkoutUrl: "https://pay.rais.app/pay/95855e6f-fcbd-44cb-ac78-5e2c36cf8b0f" })).sort();
  const onIOS = all(swift, /@Field var (\w+)/g).sort();
  const onAndroid = all(kotlin, /@Field var (\w+)/g).sort();
  assert.deepEqual(onIOS, sent);
  assert.deepEqual(onAndroid, sent.filter((key) => key !== "presentationStyle"));
});

test("both native modules are named Rais and define presentCheckout and dismissCheckout", () => {
  for (const source of [swift, kotlin]) {
    assert.match(source, /Name\("Rais"\)/);
    assert.match(source, /AsyncFunction\("presentCheckout"\)/);
    assert.match(source, /Function\("dismissCheckout"\)/);
  }
  assert.match(swift, /\.dismiss\(\)/);
  assert.match(kotlin, /RaisCheckout\.dismissCurrent\(\)/);
});

test("iOS: present and dismiss run on the main queue in the order JavaScript called them", () => {
  // presentCheckout used to run on Expo's own queue and hop to main from there, so a dismiss called at once after it could run first, and
  // was lost; both are now queued on main from the JavaScript thread
  const present = swift.slice(swift.indexOf('AsyncFunction("presentCheckout")'), swift.indexOf('Function("dismissCheckout")'));
  assert.match(present, /\}\.runOnQueue\(\.main\)\s*$/m);
  assert.doesNotMatch(present, /DispatchQueue\.main\.async/);
  assert.match(swift, /Function\("dismissCheckout"\) \{\s*DispatchQueue\.main\.async \{ self\.current\?\.dismiss\(\) \}/);
});

test("Android: a dismiss right after present is tried again until that checkout's activity exists", () => {
  // the activity starts a moment after startActivityForResult: dismissCurrent() answers false until then
  assert.match(kotlin, /Function\("dismissCheckout"\) \{ dismissOnMainThread\(\) \}/);
  assert.match(kotlin, /private fun dismissOnMainThread\(\) \{\s*main\.post \{ dismissWhenOpen\(\) \}\s*\}/);
  assert.match(kotlin, /if \(RaisCheckout\.dismissCurrent\(\) \|\| target == null\) return/);
  assert.match(kotlin, /RaisCheckout\.dismissCurrent\(\) \|\| pending !== target \|\|/, "never the next checkout, and stops once closed");
  assert.match(kotlin, /const val RETRY_MILLIS = 100L/);
  assert.match(kotlin, /const val RETRY_FOR_MILLIS = 5_000L/);
  assert.match(kotlin, /@Volatile private var pending: Promise\?/, "pending is set on Expo's queue and read on the main thread");
});

test("the README says that a close during a payment waits for that payment's answer", () => {
  const index = read("src/index.ts");
  for (const text of [readme, index, read("CHANGELOG.md")]) {
    assert.match(text.replace(/\s*\n\s*\*?\s*/g, " "), /closes as soon as (?:that payment|it) has its answer/);
  }
});

test("iOS: the SDK words a refused address and loads the logo (no English sentence, no download in the module)", () => {
  assert.doesNotMatch(swift, /failure\("invalidUrl"/);
  assert.doesNotMatch(swift, /This is not a valid Raïs checkout address/);
  assert.doesNotMatch(swift, /URLSession/);
  assert.match(swift, /configuration\.merchantLogoURL\s*=/);
  assert.doesNotMatch(kotlin, /This is not a valid Raïs checkout address/);
  assert.match(kotlin, /merchantLogoUrl\s*=\s*options\.merchantLogoUrl/);
});

test("the public API only gained dismissRaisCheckout", () => {
  const index = read("src/index.ts");
  assert.deepEqual(all(index, /^export (?:async )?function (\w+)/gm).sort(), ["dismissRaisCheckout", "presentRaisCheckout", "useRaisCheckout"]);
  assert.deepEqual(all(index, /^export \* from "([^"]+)"/gm), ["./types"]);
  assert.doesNotMatch(index, /^export (?:const|let|var|class|default|\{)/m);
});

// No result and no error code gained a case: an app that switches over them compiles unchanged. Checked by the compiler.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const sameCodes: Same<RaisErrorCode, "invalidUrl" | "loadFailed" | "declined" | "expired" | "cannotPresent" | "unsupportedWebView" | "notLinked"> = true;
const sameStatuses: Same<RaisCheckoutResult["status"], "completed" | "cancelled" | "failed"> = true;

test("no result and no error code gained a case", () => {
  assert.equal(sameCodes, true);
  assert.equal(sameStatuses, true);
});

test("npm installs from a fresh clone: a committed .npmrc, no pnpm files", () => {
  assert.match(read(".npmrc"), /^legacy-peer-deps=true$/m);
  assert.doesNotMatch(read(".gitignore"), /^\.npmrc$/m);
  assert.equal(existsSync(join(root, "pnpm-lock.yaml")), false);
  assert.equal(pkg.packageManager, undefined);
  assert.equal(pkg.scripts.prepublishOnly, "npm run build");
  assert.ok(!pkg.files.includes(".npmrc"), "the .npmrc is for this repository only, never in the package");
});
