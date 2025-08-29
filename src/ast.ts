// --- Surface AST, Core IR, and Program-level types ---

export type SType =
  | { t: "Nat" }
  | { t: "Unit" }
  | { t: "Var"; name: string }
  | { t: "Hole" }
  | { t: "Arrow"; dom: SType; cod: SType }
  | { t: "ADTApp"; head: string; args: SType[] };

export type BinOp =
  | "||" | "&&"
  | "=" | "!=" | "<" | "<=" | ">" | ">="
  | "+" | "-" | "*" | "/" | "%"
  | "^";

export type STerm =
  | { t: "Var"; name: string }
  | { t: "QVar"; mod: string; name: string }
  | { t: "Zero" }
  | { t: "Succ"; n: STerm }
  | { t: "Str"; value: string }
  | { t: "Int"; value: number }
  | { t: "Lam"; name: string; ty?: SType; body: STerm }
  | { t: "App"; f: STerm; a: STerm }
  | { t: "Let"; name: string; val: STerm; body: STerm }
  | { t: "ListLit"; items: STerm[] }
  | { t: "MatchNat"; n: STerm; z: STerm; k: string; acc: string; s: STerm }
  | { t: "MatchADT"; scrut: STerm; typeName: string; cases: ADTCase[] }
  | { t: "If"; cond: STerm; thn: STerm; els: STerm }
  | { t: "BinOp"; op: BinOp; left: STerm; right: STerm };

export type ADTCase = { ctor: string; binders: string[]; body: STerm };

export type ImportDecl = {
  d: "Import"; path: string; as?: string; open?: boolean;
};

export type ValDecl = {
  d: "Val"; name: string; expr: STerm;
};

export type Decl =
  | { d: "TypeDecl"; name: string; params: string[]; ctors: { name: string; fields: SType[] }[] }
  | ImportDecl
  | ValDecl;

export type Program = {
  moduleName: string;     // filename or explicit `module Foo`
  decls: Decl[];
  main?: STerm;           // optional; default `unit`
};

// --- Core IR (unchanged) ---
export type Term =
  | { tag: "Type"; level: number }
  | { tag: "Var"; index: number; name?: string }
  | { tag: "Lam"; name: string; ty: Term; body: Term }
  | { tag: "App"; fn: Term; arg: Term }
  | { tag: "Let"; name: string; val: Term; body: Term }
  | { tag: "Nat" }
  | { tag: "Unit" }
  | { tag: "Zero" }
  | { tag: "Succ"; n: Term }
  | { tag: "NatElim"; P: Term; z: Term; s: Term; n: Term }
  | { tag: "JS"; code: string };

export const TType = (level: number): Term => ({tag: "Type", level});
export const TNat: Term = {tag: "Nat"};
export const TLam = (name: string, ty: Term, body: Term): Term => ({tag: "Lam", name, ty, body});
export const TVar = (index: number, name?: string): Term => ({tag: "Var", index, name});
export const TZero: Term = {tag: "Zero"};
export const TSucc = (n: Term): Term => ({tag: "Succ", n});

// --- Env ---
export type ADT = { name: string; params: string[]; ctors: { name: string; fields: SType[] }[] };
export type Env = {
  adts: Record<string, ADT>;
  vars: string[];                 // local lexical
  globals: Record<string, true>;  // hoisted Val names
  modules: Record<string, { vals: Record<string, true> }>;
};
