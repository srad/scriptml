// --- compile(): glue lex + parse + elab + emit + run ---
// Adds a minimal module system with import/open hoisting.
// - compile(source, mode): single-string compile (no imports)
// - compileFile(entryPath, mode): loads imports recursively, hoists decls, compiles

import * as fs from "fs";
import * as path from "path";
import { lex } from "./lexer";
import { Parser } from "./parser";
import { elabProgram, emitExpr } from "./elab_emit";
import type { Decl, Program } from "./ast";

export type Mode = "run" | "js" | "js-expr" | "js-factory";

/* =========================================================================================
 * Shared emission helpers (unchanged semantics)
 * =======================================================================================*/

function bundleStandaloneJS(jsExpr: string): string {
  return `(function(){
  const fs = require('fs'), process = require('process');

  // ---- line-buffered stdin, TTY-safe (retries on EAGAIN) ----
  let __inBuf = "";
  let __inIdx = 0;
  let __eof = false;
  const __isTTY = !!(process.stdin && process.stdin.isTTY);

  function __readMoreTTY() {
    const buf = Buffer.alloc(1024);
    for (;;) {
      try {
        const n = fs.readSync(0, buf, 0, buf.length, null);
        if (n > 0) {
          __inBuf += buf.toString('utf8', 0, n);
        }
        return;
      } catch (e) {
        if (e && e.code === 'EAGAIN') { continue; }
        throw e;
      }
    }
  }

  function __readAllPipedOnce() {
    if (!__eof) {
      try {
        const chunk = fs.readFileSync(0, 'utf8');
        if (chunk) __inBuf += chunk;
      } catch {}
      __eof = true;
    }
  }

  function __readLine() {
    for (;;) {
      const nl = __inBuf.indexOf('\\n', __inIdx);
      if (nl >= 0) {
        const line = __inBuf.slice(__inIdx, nl);
        __inIdx = nl + 1;
        return line;
      }
      const before = __inBuf.length;
      if (__isTTY) {
        __readMoreTTY();
        if (__inBuf.length === before) { continue; }
      } else {
        __readAllPipedOnce();
        if (__eof) {
          if (__inIdx < __inBuf.length) {
            const nl2 = __inBuf.indexOf('\\n', __inIdx);
            if (nl2 >= 0) { continue; } // still have a newline; loop to slice one line
            const tail = __inBuf.slice(__inIdx);
            __inIdx = __inBuf.length;
            return tail;
          }
          return "";
        }
      }
    }
  }

  // ---------- ScriptML runtime ----------
  const __io = {
    pure: (x) => () => x,
    bind: (m) => (k) => () => {
      const mv = (typeof m === 'function') ? m() : m;
      const r  = k(mv);
      return (typeof r === 'function') ? r() : r;
    },
    println: (x) => () => { process.stdout.write(String(x) + "\\n"); return undefined; },
    promptYesNo: (msg) => () => {
      process.stdout.write(String(msg) + "\\n");
      const line = __readLine().trim();
      return (/^\\s*y/i.test(line) ? 1 : 0);
    },
    readFileUtf8: (p) => fs.readFileSync(p, 'utf8'),
    writeFileUtf8: (p, txt) => { fs.writeFileSync(p, txt); return undefined; },
    readStdinUtf8: () => {
      if (!__isTTY) __readAllPipedOnce();
      const rest = __inBuf.slice(__inIdx);
      __inIdx = __inBuf.length;
      return rest;
    },
    readLine: () => __readLine(),
    args: process.argv.slice(2),
    isYes: (s) => (/^\\s*y/i.test(String(s)) ? 1 : 0),
  };

  // ---------- Program ----------
  const __res = (${jsExpr});

  // Auto-run IO thunks; print non-undefined results (Unit is erased)
  if (typeof __res === 'function') {
    const v = __res();
    if (v !== undefined) process.stdout.write(String(v) + "\\n");
    return v;
  } else {
    if (__res !== undefined) process.stdout.write(String(__res) + "\\n");
    return __res;
  }
})();\n`;
}

function runInProcess(jsExpr: string) {
  const runner = new Function(
    "fs", "process",
    `
    // ---- line-buffered stdin, TTY-safe (retries on EAGAIN) ----
    let __inBuf = "";
    let __inIdx = 0;
    let __eof = false;
    const __isTTY = !!(process.stdin && process.stdin.isTTY);

    function __readMoreTTY() {
      const buf = Buffer.alloc(1024);
      for (;;) {
        try {
          const n = fs.readSync(0, buf, 0, buf.length, null);
          if (n > 0) {
            __inBuf += buf.toString('utf8', 0, n);
          }
          return;
        } catch (e) {
          if (e && e.code === 'EAGAIN') { continue; }
          throw e;
        }
      }
    }

    function __readAllPipedOnce() {
      if (!__eof) {
        try {
          const chunk = fs.readFileSync(0, 'utf8');
          if (chunk) __inBuf += chunk;
        } catch {}
        __eof = true;
      }
    }

    function __readLine() {
      for (;;) {
        const nl = __inBuf.indexOf('\\n', __inIdx);
        if (nl >= 0) {
          const line = __inBuf.slice(__inIdx, nl);
          __inIdx = nl + 1;
          return line;
        }
        const before = __inBuf.length;
        if (__isTTY) {
          __readMoreTTY();
          if (__inBuf.length === before) { continue; }
        } else {
          __readAllPipedOnce();
          if (__eof) {
            if (__inIdx < __inBuf.length) {
              const nl2 = __inBuf.indexOf('\\n', __inIdx);
              if (nl2 >= 0) { continue; }
              const tail = __inBuf.slice(__inIdx);
              __inIdx = __inBuf.length;
              return tail;
            }
            return "";
          }
        }
      }
    }

    const __io = {
      pure: (x) => () => x,
      bind: (m) => (k) => () => {
        const mv = (typeof m === 'function') ? m() : m;
        const r  = k(mv);
        return (typeof r === 'function') ? r() : r;
      },
      println: (x) => () => { process.stdout.write(String(x) + "\\n"); return undefined; },
      promptYesNo: (msg) => () => {
        process.stdout.write(String(msg) + "\\n");
        const line = __readLine().trim();
        return (/^\\s*y/i.test(line) ? 1 : 0);
      },
      readFileUtf8: (p) => fs.readFileSync(p, "utf8"),
      writeFileUtf8: (p, txt) => { fs.writeFileSync(p, txt); return undefined; },
      readStdinUtf8: () => {
        if (!__isTTY) __readAllPipedOnce();
        const rest = __inBuf.slice(__inIdx);
        __inIdx = __inBuf.length;
        return rest;
      },
      readLine: () => __readLine(),
      args: process.argv.slice(2),
      isYes: (s) => (/^\\s*y/i.test(String(s)) ? 1 : 0),
    };

    const __res = (${jsExpr});
    if (typeof __res === "function") {
      const v = __res();
      return v; // run-mode: return value; do not auto-print
    } else {
      return __res;
    }
    `
  );
  // @ts-ignore
  return runner(require("fs"), process);
}

/* =========================================================================================
 * Single-source compile (unchanged API)
 * =======================================================================================*/

export function compile(source: string, mode: Mode) {
  const toks = lex(source);
  const parser = new Parser(toks);
  const program = parser.parseProgram();
  const core = elabProgram(program);
  const jsExpr = emitExpr(core);

  if (mode === "js-expr") return `${jsExpr}\n`;
  if (mode === "js-factory") return `(function(__io){ return (${jsExpr}); })\n`;
  if (mode === "js") return bundleStandaloneJS(jsExpr);

  try {
    return runInProcess(jsExpr);
  } catch (e) {
    console.error("---- Generated JS ----\n" + jsExpr + "\n----------------------");
    throw e;
  }
}

/* =========================================================================================
 * NEW: Module system (import/open) – compile from an entry FILE
 * - import "<path>.sml" [as Alias]
 * - open ModuleName
 * - module ModuleName            (optional; defaults to basename)
 *
 * Strategy:
 *   1) Recursively load/parse imported files (string-path imports).
 *   2) Hoist all imported modules' TypeDecl/Val decls before the entry module.
 *   3) Apply `open M` by generating `val x = M.x` aliases for each exported val in M.
 *   4) Compose a single Program and pass through elab+emit.
 * =======================================================================================*/

type ModuleIR = {
  name: string;                 // module name
  file: string;                 // absolute path
  program: Program;             // parsed program
  exports: { vals: string[]; types: string[] };
};

export function compileFile(entryPath: string, mode: Mode) {
  const loadedByPath = new Map<string, ModuleIR>();
  const modulesByName = new Map<string, ModuleIR>();

  function load(absPath: string): ModuleIR {
    const key = path.normalize(absPath);
    if (loadedByPath.has(key)) return loadedByPath.get(key)!;

    const src = fs.readFileSync(absPath, "utf8");
    const prog = new Parser(lex(src)).parseProgram();

    // Module name: explicit `module X` or filename (sans extension)
    const modName = prog.moduleName && prog.moduleName !== ""
      ? prog.moduleName
      : path.basename(absPath, path.extname(absPath));

    const mod: ModuleIR = {
      name: modName,
      file: absPath,
      program: { ...prog, moduleName: modName },
      exports: { vals: [], types: [] },
    };

    loadedByPath.set(key, mod);
    modulesByName.set(modName, mod);

    // Resolve string-path imports (child .sml files)
    const dir = path.dirname(absPath);
    for (const d of prog.decls) {
      if (d.d === "Import" && typeof d.path === "string" && d.path.endsWith(".sml")) {
        const childPath = path.resolve(dir, d.path);
        load(childPath);
      }
    }

    // Collect this module's exports (all Val/TypeDecl names)
    const vals: string[] = [];
    const types: string[] = [];
    for (const d of prog.decls) {
      if (d.d === "Val") vals.push(d.name);
      else if (d.d === "TypeDecl") types.push(d.name);
    }
    mod.exports = { vals, types };

    return mod;
  }

  // 1) Load entry and all imports
  const entryAbs = path.resolve(entryPath);
  const entry = load(entryAbs);

  // 2) Compose a single Program:
  //    hoisted(imported decls) + open-aliases + entry.decls(without Import) ; main=entry.main||unit
  const allMods = Array.from(loadedByPath.values());

// helper to match elab_emit.ts
  const mangle = (mod: string, name: string) => `__${mod}$${name}`;

// ...
  const hoisted: Decl[] = [];
  for (const m of allMods) {
    if (m === entry) continue;

    // 1) Hoist the module's original decls (Val/TypeDecl)
    for (const d of m.program.decls) {
      if (d.d === "Val" || d.d === "TypeDecl") hoisted.push(d);
    }

    // 2) Hoist BRIDGES for each exported val:  val __Mod$add = add;
    for (const v of m.exports.vals) {
      hoisted.push({
        d: "Val",
        name: mangle(m.name, v),
        expr: { t: "Var", name: v },  // refer to the just-hoisted original
      } as any);
    }
  }

  // open-aliases: for each `open M`, add `val x = M.x` for each exported val x of M
  const openAliases: Decl[] = [];
  for (const d of entry.program.decls) {
    if (d.d === "Import" && d.open) {
      const modName = d.as || d.path; // parser should set as=name on open; fallback to path
      const target = modulesByName.get(modName);
      if (!target) throw new Error(`open ${modName}: module not found`);
      for (const v of target.exports.vals) {
        openAliases.push({
          d: "Val",
          name: v,
          expr: { t: "QVar", mod: modName, name: v } as any, // STerm.QVar
        });
      }
    }
  }

  // Remove Import decls from entry; keep Val/TypeDecl
  const entryDecls = entry.program.decls.filter(d => d.d !== "Import");

  const finalProg: Program = {
    moduleName: entry.program.moduleName,
    decls: [ ...hoisted, ...openAliases, ...entryDecls ],
    main: entry.program.main ?? ({ t: "Var", name: "unit" } as any),
  };

  // 3) Compile the composed program
  const core = elabProgram(finalProg);
  const jsExpr = emitExpr(core);

  if (mode === "js-expr") return `${jsExpr}\n`;
  if (mode === "js-factory") return `(function(__io){ return (${jsExpr}); })\n`;
  if (mode === "js") return bundleStandaloneJS(jsExpr);

  try {
    return runInProcess(jsExpr);
  } catch (e) {
    console.error("---- Generated JS ----\n" + jsExpr + "\n----------------------");
    throw e;
  }
}
