import {Tok, Token} from "./lexer";
import { ADTCase, BinOp, Decl, Program, SType, STerm, ImportDecl, ValDecl } from "./ast";

// This is a Pratt Parser
export class Parser {
  i = 0;
  private gensymId = 0;

  constructor(private ts: Token[]) {
  }

  // ------------- utils -------------
  cur() {
    return this.ts[this.i];
  }

  at(k: Tok) {
    return this.cur().k === k;
  }

  eat(k: Tok, msg?: string) {
    if (this.cur().k !== k) {
      throw new Error(msg || `expected ${Tok[k]} got ${Tok[this.cur().k]} at ${this.cur().pos}`);
    }
    const t = this.cur();
    this.i++;
    return t;
  }

  opt(k: Tok) {
    if (this.at(k)) {
      this.i++;
      return true;
    }
    return false;
  }

  private gensym(prefix: string) {
    return `${prefix}$${this.gensymId++}`;
  }

  private parseBinder(): string {
    if (this.at(Tok.Ident)) return this.eat(Tok.Ident).s;
    if (this.at(Tok.Underscore)) {
      this.eat(Tok.Underscore);
      return this.gensym("_");
    }
    throw new Error(`expected binder at ${this.cur().pos}`);
  }

  // ------------- program & decls -------------
  parseProgram(): Program {
    // optional: module <Ident>
    let moduleName = "Main";
    if (this.at(Tok.Module)) {
      this.eat(Tok.Module);
      moduleName = this.eat(Tok.Ident).s;
    }

    const decls: Decl[] = [];
    // zero or more imports/opens/decls
    while (true) {
      if (this.at(Tok.Import)) { decls.push(this.parseImport()); continue; }
      if (this.at(Tok.Open))   { decls.push(this.parseOpen()); continue; }
      if (this.at(Tok.Val))    { decls.push(this.parseVal()); continue; }
      if (this.at(Tok.TypeDecl)) { decls.push(this.parseDecl()); continue; }
      break;
    }

    // optional main expression; if omitted, runner will use `unit`
    const main = this.at(Tok.EOF) ? undefined : this.parseTerm();
    return { moduleName, decls, main };
  }

  parseImport(): ImportDecl {
    this.eat(Tok.Import);
    let path = "";
    if (this.at(Tok.Str)) path = this.eat(Tok.Str).s;
    else throw new Error(`import expects string literal path`);
    let as: string | undefined;
    if (this.at(Tok.As)) { this.eat(Tok.As); as = this.eat(Tok.Ident).s; }
    return { d: "Import", path, as };
  }
  parseOpen(): ImportDecl {
    this.eat(Tok.Open);
    const name = this.eat(Tok.Ident).s;
    // represent open as import with alias & open flag; resolve during linking
    return { d: "Import", path: name, as: name, open: true };
  }
  parseVal(): ValDecl {
    this.eat(Tok.Val);
    const name = this.eat(Tok.Ident).s;
    this.eat(Tok.Eq);
    const expr = this.parseTerm();
    // optional semicolon
    this.opt(Tok.Semi);
    return { d: "Val", name, expr };
  }

  // Ident or Mod.Ident
  private parseVarOrQVar(): STerm {
    const modOrName = this.eat(Tok.Ident).s;
    if (this.at(Tok.Dot)) {
      this.eat(Tok.Dot);
      const name = this.eat(Tok.Ident).s;
      return { t: "QVar", mod: modOrName, name };
    }
    return { t: "Var", name: modOrName };
  }

  parseDecl(): Decl {
    this.eat(Tok.TypeDecl);
    const name = this.eat(Tok.Ident).s;
    const params: string[] = [];
    while (this.at(Tok.Ident)) params.push(this.eat(Tok.Ident).s);
    this.eat(Tok.Eq);
    const ctors: { name: string; fields: SType[] }[] = [];
    do {
      const cname = this.eat(Tok.Ident).s;
      const fields: SType[] = [];
      if (this.opt(Tok.Of)) {
        fields.push(this.parseType());
        while (this.opt(Tok.Comma)) fields.push(this.parseType());
      }
      ctors.push({name: cname, fields});
    } while (this.opt(Tok.Bar));
    return {d: "TypeDecl", name, params, ctors};
  }

  parseType(): SType {
    let left = this.parseTypeAtom();
    while (this.opt(Tok.Arrow)) {
      const right = this.parseType();
      left = {t: "Arrow", dom: left, cod: right};
    }
    return left;
  }

  parseTypeAtom(): SType {
    if (this.opt(Tok.Nat)) return {t: "Nat"};
    if (this.opt(Tok.Unit)) return { t: "Unit" };
    if (this.opt(Tok.Underscore)) return {t: "Hole"};
    if (this.opt(Tok.LParen)) {
      const inner = this.parseType();
      this.eat(Tok.RParen);
      return inner;
    }
    if (this.at(Tok.Ident)) {
      const head = this.eat(Tok.Ident).s;
      const args: SType[] = [];
      while (this.at(Tok.Ident) || this.at(Tok.Nat) || this.at(Tok.LParen) || this.at(Tok.Underscore)) {
        args.push(this.parseTypeAtom());
      }
      return args.length ? {t: "ADTApp", head, args} : {t: "Var", name: head};
    }
    throw new Error("type expected at " + this.cur().pos);
  }

  // ------------- Pratt expression parser -------------
  // Precedence (low → high). Higher = binds tighter.
  // 10: ||
  // 20: &&
  // 30: =, ==, !=
  // 40: <, <=, >, >=
  // 50: +, -, ^
  // 60: *, /, %
  // 80: application (juxtaposition, left-assoc)
  private lbp(tok: Tok): number {
    switch (tok) {
    case Tok.OrOr:
      return 10;
    case Tok.AndAnd:
      return 20;
    case Tok.Eq:     // '=' as equality in expressions
    case Tok.EqEq:
    case Tok.Neq:
      return 30;
    case Tok.Lt:
    case Tok.Le:
    case Tok.Gt:
    case Tok.Ge:
      return 40;
    case Tok.Plus:
    case Tok.Minus:
    case Tok.Caret:
      return 50;
    case Tok.Star:
    case Tok.Slash:
    case Tok.Percent:
      return 60;
    default:
      return -1; // not an infix op
    }
  }

  private tokToOp(tok: Tok): BinOp | null {
    switch (tok) {
    case Tok.OrOr:
      return "||";
    case Tok.AndAnd:
      return "&&";
    case Tok.Eq:
    case Tok.EqEq:
      return "=";
    case Tok.Neq:
      return "!=";
    case Tok.Lt:
      return "<";
    case Tok.Le:
      return "<=";
    case Tok.Gt:
      return ">";
    case Tok.Ge:
      return ">=";
    case Tok.Plus:
      return "+";
    case Tok.Minus:
      return "-";
    case Tok.Caret:
      return "^";
    case Tok.Star:
      return "*";
    case Tok.Slash:
      return "/";
    case Tok.Percent:
      return "%";
    default:
      return null;
    }
  }

  private isAppRHSStart(k: Tok): boolean {
    // Tokens that can start an atomic term (allow as application RHS without parentheses)
    return (
      k === Tok.LParen || k === Tok.Ident || k === Tok.Zero || k === Tok.Succ ||
      k === Tok.LBracket || k === Tok.Str || k === Tok.Int
    );
  }

  parseTerm(): STerm {
    return this.parseExpr(0);
  }

  private parseExpr(minBP: number): STerm {
    // ----- nud (prefix / atoms / special forms) -----
    let left: STerm;

    // let ... = ... in ...
    if (this.opt(Tok.Let)) {
      const name = this.parseBinder();
      this.eat(Tok.Eq);
      const v = this.parseExpr(0);
      this.eat(Tok.In);
      const b = this.parseExpr(0);
      left = {t: "Let", name, val: v, body: b};
    }
    // fun (x [: ty]?) -> body
    else if (this.opt(Tok.Fun)) {
      this.eat(Tok.LParen);
      const x = this.parseBinder();
      let ty: SType | undefined;
      if (this.opt(Tok.Colon)) ty = this.parseType();
      this.eat(Tok.RParen);
      this.eat(Tok.Arrow);
      const body = this.parseExpr(0);
      left = {t: "Lam", name: x, ty, body};
    }
    // if cond then a else b
    else if (this.opt(Tok.If)) {
      const cond = this.parseExpr(0);
      this.eat(Tok.Then);
      const thn = this.parseExpr(0);
      this.eat(Tok.Else);
      const els = this.parseExpr(0);
      left = {t: "If", cond, thn, els};
    }
    // match ... with ...
    else if (this.opt(Tok.Match)) {
      const scrut = this.parseExpr(0);
      this.eat(Tok.With);
      this.eat(Tok.Bar);
      if (this.opt(Tok.Zero)) {
        this.eat(Tok.Arrow);
        const z = this.parseExpr(0);
        this.eat(Tok.Bar);
        this.eat(Tok.Succ);
        const k = this.parseBinder();
        this.eat(Tok.Comma);
        const acc = this.parseBinder();
        this.eat(Tok.Arrow);
        const s = this.parseExpr(0);
        left = {t: "MatchNat", n: scrut, z, k, acc, s};
      } else {
        // ADT-style cases: | Nil -> ... | Cons of h, t -> ...
        const cases: ADTCase[] = [];
        const firstCtor = this.eat(Tok.Ident).s;
        const firstBinders: string[] = [];
        if (this.opt(Tok.Of)) {
          firstBinders.push(this.parseBinder());
          while (this.opt(Tok.Comma)) firstBinders.push(this.parseBinder());
        }
        this.eat(Tok.Arrow);
        const firstBody = this.parseExpr(0);
        cases.push({ctor: firstCtor, binders: firstBinders, body: firstBody});
        while (this.opt(Tok.Bar)) {
          const c = this.eat(Tok.Ident).s;
          const bs: string[] = [];
          if (this.opt(Tok.Of)) {
            bs.push(this.parseBinder());
            while (this.opt(Tok.Comma)) bs.push(this.parseBinder());
          }
          this.eat(Tok.Arrow);
          const b = this.parseExpr(0);
          cases.push({ctor: c, binders: bs, body: b});
        }
        left = {t: "MatchADT", scrut, typeName: "_", cases};
      }
    }
    // '(' expr ')'
    else if (this.opt(Tok.LParen)) {
      left = this.parseExpr(0);
      this.eat(Tok.RParen);
    }
    // list literal: [a, b, c]
    else if (this.opt(Tok.LBracket)) {
      const items: STerm[] = [];
      if (!this.opt(Tok.RBracket)) {
        items.push(this.parseExpr(0));
        while (this.opt(Tok.Comma)) items.push(this.parseExpr(0));
        this.eat(Tok.RBracket);
      }
      left = {t: "ListLit", items};
    }
    // string / int literals
    else if (this.at(Tok.Str)) {
      const v = this.eat(Tok.Str).s;
      left = {t: "Str", value: v};
    } else if (this.at(Tok.Int)) {
      const v = parseInt(this.eat(Tok.Int).s, 10);
      left = {t: "Int", value: v};
    }
    // naturals: zero / succ e
    else if (this.opt(Tok.Zero)) {
      left = {t: "Zero"};
    } else if (this.opt(Tok.Succ)) {
      const n = this.parseExpr(70);
      left = {t: "Succ", n};
    } // prefix succ, tight
    // unary minus: -e   (desugar to 0 - e)
    else if (this.opt(Tok.Minus)) {
      const rhs = this.parseExpr(70); // tighter than * / %
      left = {t: "BinOp", op: "-", left: {t: "Int", value: 0}, right: rhs};
    }
    // variable or qualified variable
    else if (this.at(Tok.Ident)) {
      left = this.parseVarOrQVar();  // <-- FIX: handle Mod.Ident here
    } else {
      throw new Error("term expected");
    }

    // ----- led loop (infix & application) -----
    while (true) {
      // Application: if the next token can start an atom, treat as implicit infix with high precedence
      if (this.isAppRHSStart(this.cur().k)) {
        const appPrec = 80;
        if (appPrec <= minBP) break;
        const arg = this.parseExpr(appPrec);
        left = {t: "App", f: left, a: arg};
        continue;
      }

      const opTok = this.cur().k;
      const op = this.tokToOp(opTok);
      if (!op) break;
      const lbp = this.lbp(opTok);
      if (lbp <= minBP) break;

      // left-associative operators
      this.i++; // consume operator token
      const right = this.parseExpr(lbp);
      left = {t: "BinOp", op, left, right};
    }

    return left;
  }
}
