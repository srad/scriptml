// --- compile(): glue lex + parse + elab + emit + run ---
// - compile(source, mode): single-string compile (no imports)
// - compileFile(entryPath, mode): loads imports recursively, hoists decls, compiles

import * as fs from "fs";
import * as path from "path";
import { lex } from "./lexer";
import { Parser } from "./parser";
import { elabProgram, emitExpr } from "./elab_emit";
import type { Decl, Program } from "./ast";
import { bundleStandaloneJS, runInProcess } from "./emitter";

export type Mode = "run" | "js" | "js-expr" | "js-factory";

/* =========================================================================================
 * Single-source compile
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
 * Module system (import/open) – compile from an entry FILE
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
  const allMods = Array.from(loadedByPath.values());

  const mangle = (mod: string, name: string) => `__${mod}$${name}`;

  const hoisted: Decl[] = [];
  for (const m of allMods) {
    if (m === entry) continue;

    // Hoist the module's decls, but *rename* each Val to its mangled name
    for (const d of m.program.decls) {
      if (d.d === "TypeDecl") {
        hoisted.push(d);
      } else if (d.d === "Val") {
        hoisted.push({
          d: "Val",
          name: mangle(m.name, d.name),
          expr: d.expr,
        } as any);
      }
    }
  }

  // open-aliases: for each `open M`, add `val x = M.x` for each exported val x of M
  const openAliases: Decl[] = [];
  for (const d of entry.program.decls) {
    if (d.d === "Import" && d.open) {
      const modName = d.as || d.path; // parser sets as=name on open
      const target = modulesByName.get(modName);
      if (!target) throw new Error(`open ${modName}: module not found`);
      for (const v of target.exports.vals) {
        openAliases.push({
          d: "Val",
          name: v,
          expr: { t: "QVar", mod: modName, name: v } as any,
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
