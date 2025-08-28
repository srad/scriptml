import * as fs from "fs";
import * as path from "path";
import {spawnSync} from "child_process";
import {compile} from "../src/compiler";

/** Compile SML to a standalone JS string (with embedded __io runtime). */
export function compileToStandaloneJS(src: string): string {
  return String(compile(src, "js"));
}

const ANSI_RE = /\x1B\[[0-?]*[ -/]*[@-~]/g; // robust ANSI escape matcher
export const normalizeOut = (s: string) =>
  s.replace(ANSI_RE, "").replace(/\r\n/g, "\n");

/** Run a standalone JS string with Node, capturing stdout/stderr as strings. */
export function runJSString(js: string, stdin?: string) {
  const tmp = path.join(process.cwd(), "tests", ".tmp");
  fs.mkdirSync(tmp, {recursive: true});
  const file = path.join(
    tmp,
    `prog_${Date.now()}_${Math.random().toString(36).slice(2)}.js`
  );
  fs.writeFileSync(file, js, "utf8");

  const res = spawnSync(process.execPath, [file], {
    input: stdin ?? "",
    encoding: "utf8", // stdout/stderr come back as strings
  });

  return res; // res.stdout/res.stderr are strings
}

/** Load a fixture file from tests/fixtures */
export function fixture(rel: string): string {
  return fs.readFileSync(
    path.join(process.cwd(), "tests", "fixtures", rel),
    "utf8"
  );
}
