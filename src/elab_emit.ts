// --- Elaboration (surface -> core) and JS emitter ---
import {
  ADT, Decl, Env, Program, STerm, SType, Term,
  TType, TNat, TLam, TVar, TZero, TSucc
} from "./ast";

// ---------- Env helpers ----------
export function baseEnv(): Env {
  return {adts: {}, vars: []};
}

function applyDecl(env: Env, d: Decl) {
  if (d.d === "TypeDecl") {
    env.adts[d.name] = {name: d.name, params: d.params, ctors: d.ctors};
  }
}

// ---------- Program elaboration ----------
export function elabProgram(p: Program): Term {
  const env = baseEnv();
  for (const d of p.decls) applyDecl(env, d);
  return elabTerm(env, p.main, []);
}

// ---------- Expression emitter (Core -> JS expr) ----------
export function emitExpr(t: Term): string {
  function go(t: Term): string {
    switch (t.tag) {
      case "JS":
        return t.code;
      case "Type":
        return "undefined"; // erased
      case "Var":
        return t.name ?? `v${t.index}`;
      case "Lam":
        return `((${t.name})=>${go(t.body)})`;
      case "App":
        return `${go(t.fn)}(${go(t.arg)})`;
      case "Let":
        return `(()=>{ const ${t.name}=${go(t.val)}; return ${go(t.body)}; })()`;
      case "Nat":
        return "undefined";
      case "Zero":
        return "0";
      case "Succ":
        return `((${go(t.n)})+1)`;
      case "NatElim": {
        const z = go(t.z);
        const s = go(t.s);
        const n = go(t.n);
        return `(()=>{let __acc=${z}; for(let __i=0; __i<${n}; __i++){ __acc = (${s})(__i)(__acc); } return __acc; })()`;
      }
      default:
        // Exhaustiveness guard for future tags
        // eslint-disable-next-line @typescript-eslint/restrict-template-expressions
        throw new Error(`emitExpr: unhandled term tag ${(t as any).tag}`);
    }
  }

  return go(t);
}

// ---------- Surface -> Core elaboration ----------
export function elabTerm(env: Env, t: STerm, ctx: string[]): Term {
  switch (t.t) {
    case "Var": {
      // Builtins (IO thunks + misc)
      const builtins: Record<string, string> = {
        pure: "__io.pure",
        bind: "__io.bind",
        println: "__io.println",
        promptYesNo: "__io.promptYesNo",

        readFileUtf8: "__io.readFileUtf8",
        writeFileUtf8: "__io.writeFileUtf8",
        readStdinUtf8: "__io.readStdinUtf8",
        readLine: "__io.readLine",
        args: "__io.args",
        isYes: "__io.isYes",
        unit: "undefined", // Unit value
      };
      if (t.name in builtins) return {tag: "JS", code: builtins[t.name]};
      const ix = ctx.indexOf(t.name);
      if (ix < 0) throw new Error("unbound " + t.name);
      return TVar(ix, t.name);
    }

    case "Str":
      return {tag: "JS", code: JSON.stringify(t.value)};
    case "Int":
      return {tag: "JS", code: String(t.value)};
    case "Zero":
      return TZero;
    case "Succ":
      return TSucc(elabTerm(env, t.n, ctx));

    case "Lam":
      return TLam(t.name, TType(0), elabTerm(env, t.body, [t.name, ...ctx]));

    case "App":
      return {tag: "App", fn: elabTerm(env, t.f, ctx), arg: elabTerm(env, t.a, ctx)};

    case "If": {
      const c = emitExpr(elabTerm(env, t.cond, ctx)); // expected to produce 0/1
      const a = emitExpr(elabTerm(env, t.thn, ctx));
      const b = emitExpr(elabTerm(env, t.els, ctx));
      return {tag: "JS", code: `((${c}) ? (${a}) : (${b}))`};
    }

    case "BinOp": {
      const L = emitExpr(elabTerm(env, t.left, ctx));
      const R = emitExpr(elabTerm(env, t.right, ctx));
      switch (t.op) {
        // arithmetic
        case "+":
          return {tag: "JS", code: `(Number(${L})+Number(${R}))`};
        case "-":
          return {tag: "JS", code: `(Number(${L})-Number(${R}))`};
        case "*":
          return {tag: "JS", code: `(Number(${L})*Number(${R}))`};
        case "/":
          return {tag: "JS", code: `(Number(${L})/Number(${R}))`};
        case "%":
          return {tag: "JS", code: `(Number(${L})%Number(${R}))`};

        // string concat (ScriptML '^')
        case "^":
          return {tag: "JS", code: `(String(${L})+String(${R}))`};

        // comparisons -> 0|1
        case "=":
          return {tag: "JS", code: `((Number(${L})===Number(${R}))?1:0)`};
        case "!=":
          return {tag: "JS", code: `((Number(${L})!==Number(${R}))?1:0)`};
        case "<":
          return {tag: "JS", code: `((Number(${L})< Number(${R}))?1:0)`};
        case "<=":
          return {tag: "JS", code: `((Number(${L})<=Number(${R}))?1:0)`};
        case ">":
          return {tag: "JS", code: `((Number(${L})> Number(${R}))?1:0)`};
        case ">=":
          return {tag: "JS", code: `((Number(${L})>=Number(${R}))?1:0)`};

        // logical (0=false, nonzero=true) -> 0|1
        case "&&":
          return {tag: "JS", code: `((Number(${L})!==0 && Number(${R})!==0)?1:0)`};
        case "||":
          return {tag: "JS", code: `((Number(${L})!==0 || Number(${R})!==0)?1:0)`};

        default:
          // eslint-disable-next-line @typescript-eslint/restrict-template-expressions
          throw new Error(`elabTerm BinOp: unhandled op ${t.op as any}`);
      }
    }

    case "Let": {
      const v = elabTerm(env, t.val, [t.name, ...ctx]);
      const b = elabTerm(env, t.body, [t.name, ...ctx]);
      return {tag: "Let", name: t.name, val: v, body: b};
    }

    case "ListLit": {
      const items = t.items.map(e => emitExpr(elabTerm(env, e, ctx)));
      return {tag: "JS", code: `[${items.join(",")}]`};
    }

    case "MatchNat": {
      // (still lowered to a loop; ok for total/structural Nat folds)
      const z = elabTerm(env, t.z, ctx);
      const stepBody = elabTerm(env, t.s, [t.acc, t.k, ...ctx]);
      const stepFn = TLam(t.k, TType(0), TLam(t.acc, TType(0), stepBody));
      return {tag: "NatElim", P: TLam("_", TNat, TType(0)), z, s: stepFn, n: elabTerm(env, t.n, ctx)};
    }

    case "MatchADT": {
      // List-only lowering: Nil/Cons as JS arrays
      const scr = emitExpr(elabTerm(env, t.scrut, ctx));
      const nilCase = t.cases.find(c => c.ctor === "Nil");
      const consCase = t.cases.find(c => c.ctor === "Cons");
      if (!nilCase || !consCase) throw new Error("List match must cover Nil and Cons");

      const nilJS = emitExpr(elabTerm(env, nilCase.body, ctx));
      const [hBinder, tBinder] = consCase.binders.length === 2 ? consCase.binders : ["h", "t"];
      const consBody = elabTerm(env, consCase.body, [hBinder, tBinder, ...ctx]);
      const consJS = emitExpr(consBody);

      const js =
        `(()=>{const __x=${scr};` +
        ` if(!Array.isArray(__x)||__x.length===0){return (${nilJS});}` +
        ` const ${hBinder}=__x[0]; const ${tBinder}=__x.slice(1);` +
        ` return (${consJS});})()`;
      return {tag: "JS", code: js};
    }

    default:
      // Exhaustiveness guard
      // eslint-disable-next-line @typescript-eslint/restrict-template-expressions
      throw new Error(`elabTerm: unhandled surface tag ${(t as any).t}`);
  }
}