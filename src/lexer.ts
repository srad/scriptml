// --- Lexer: tokens, keywords, and lex() ---

export enum Tok {
  Ident, Int, Str,
  // punctuation
  LParen, RParen, LBracket, RBracket, Comma, Semi, Colon, Arrow, Bar, Eq,
  // operators
  Caret, Plus, Minus, Star, Slash, Percent, Lt, Gt, Le, Ge, EqEq, Neq, AndAnd, OrOr,
  // keywords
  Let, In, Fun, Match, With, Zero, Succ, Nat, Unit, TypeDecl, Of, Underscore,
  If, Then, Else,
  Module, Import, As, Open, Val, Dot, StringLit,
  EOF
}

export const KW: Record<string, Tok> = {
  let: Tok.Let, in: Tok.In, fun: Tok.Fun, match: Tok.Match, with: Tok.With,
  zero: Tok.Zero, succ: Tok.Succ, Nat: Tok.Nat, Unit: Tok.Unit, type: Tok.TypeDecl, of: Tok.Of,
  _: Tok.Underscore,
  if: Tok.If, then: Tok.Then, else: Tok.Else,
  module: Tok.Module,
  import: Tok.Import,
  as: Tok.As,
  open: Tok.Open,
  val: Tok.Val,
};

export type Token = { k: Tok; s: string; pos: number };

export function lex(src: string): Token[] {
  const out: Token[] = [];
  let i = 0;
  const add = (k: Tok, s: string) => out.push({k, s, pos: i});

  function skipWSandComments() {
    for (; ;) {
      while (i < src.length && /\s/.test(src[i])) i++;
      if (src.startsWith("//", i)) {
        i += 2;
        while (i < src.length && src[i] !== "\n") i++;
        continue;
      }
      if (src.startsWith("(*", i)) {
        i += 2;
        let d = 1;
        while (i < src.length && d > 0) {
          if (src.startsWith("(*", i)) {
            d++;
            i += 2;
            continue;
          }
          if (src.startsWith("*)", i)) {
            d--;
            i += 2;
            continue;
          }
          i++;
        }
        if (d !== 0) throw new Error("unterminated block comment");
        continue;
      }
      break;
    }
  }

  while (true) {
    skipWSandComments();
    if (i >= src.length) break;
    const c = src[i];

    // string literal
    if (c === '"') {
      i++;
      let s = "";
      while (i < src.length && src[i] !== '"') {
        if (src[i] === "\\") {
          const n = src[i + 1];
          const map: Record<string, string> = {n: "\n", r: "\r", t: "\t", '"': '"', "\\": "\\"};
          s += map[n] ?? n;
          i += 2;
        } else {
          s += src[i++];
        }
      }
      if (src[i] !== '"') throw new Error("unterminated string literal");
      i++;
      add(Tok.Str, s);
      continue;
    }

    // identifiers / keywords
    if (/[a-zA-Z_]/.test(c)) {
      let j = i;
      while (j < src.length && /[a-zA-Z0-9_]/.test(src[j])) j++;
      const w = src.slice(i, j);
      add(KW[w] ?? Tok.Ident, w);
      i = j;
      continue;
    }

    // integers
    if (/[0-9]/.test(c)) {
      let j = i;
      while (j < src.length && /[0-9]/.test(src[j])) j++;
      add(Tok.Int, src.slice(i, j));
      i = j;
      continue;
    }

    // multi-char operators
    if (src.startsWith("->", i)) {
      add(Tok.Arrow, "->");
      i += 2;
      continue;
    }
    if (src.startsWith("<=", i)) {
      add(Tok.Le, "<=");
      i += 2;
      continue;
    }
    if (src.startsWith(">=", i)) {
      add(Tok.Ge, ">=");
      i += 2;
      continue;
    }
    if (src.startsWith("==", i)) {
      add(Tok.EqEq, "==");
      i += 2;
      continue;
    }
    if (src.startsWith("!=", i)) {
      add(Tok.Neq, "!=");
      i += 2;
      continue;
    }
    if (src.startsWith("&&", i)) {
      add(Tok.AndAnd, "&&");
      i += 2;
      continue;
    }
    if (src.startsWith("||", i)) {
      add(Tok.OrOr, "||");
      i += 2;
      continue;
    }

    // single-char operators / punctuation
    const singles: Record<string, Tok> = {
      "(": Tok.LParen, ")": Tok.RParen, "[": Tok.LBracket, "]": Tok.RBracket,
      ",": Tok.Comma, ";": Tok.Semi, ":": Tok.Colon, "|": Tok.Bar, "=": Tok.Eq,
      "^": Tok.Caret, "+": Tok.Plus, "-": Tok.Minus, "*": Tok.Star, "/": Tok.Slash,
      "%": Tok.Percent, "<": Tok.Lt, ">": Tok.Gt,
      ".": Tok.Dot,
    };
    const k = singles[c];
    if (k !== undefined) {
      add(k, c);
      i++;
      continue;
    }

    throw new Error("lex error at " + i + " near " + JSON.stringify(src.slice(i, i + 10)));
  }

  out.push({k: Tok.EOF, s: "", pos: i});
  return out;
}
