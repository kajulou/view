import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { APP_VERSION } from "../app/js/version.js";

const sw = readFileSync("app/sw.js", "utf8");
const walk = (d) => readdirSync(`app/${d}`, { withFileTypes: true }).flatMap((e) =>
  e.isDirectory() ? walk(`${d}${e.name}/`) : [`${d}${e.name}`]);

test("sw precache list equals the files under app/ (minus sw.js)", () => {
  const listed = [...sw.match(/const FILES = \[([\s\S]*?)\];/)[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]).filter((f) => f !== "./");
  assert.deepEqual(listed.sort(), walk("").filter((f) => f !== "sw.js").sort());
});

test("sw VERSION matches APP_VERSION", () => {
  assert.match(sw, new RegExp(`const VERSION = "${APP_VERSION.replace(/\./g, "\\.")}";`));
});
