// --- compile(): glue lex + parse + elab + emit + run ---
import { lex } from "./lexer";
import { Parser } from "./parser";
import { elabProgram, emitExpr } from "./elab_emit";

export type Mode = "run" | "js" | "js-expr" | "js-factory";

export function compile(source: string, mode: Mode) {
  // Frontend: lex -> parse -> elaborate -> core -> JS expr
  const toks = lex(source);
  const parser = new Parser(toks);
  const program = parser.parseProgram();
  const core = elabProgram(program);
  const jsExpr = emitExpr(core); // single JS expression; may be a thunk (IO)

  // ---------------- Emission modes ----------------

  // Bare expression (expects __io in scope if program uses IO)
  if (mode === "js-expr") {
    return `${jsExpr}\n`;
  }

  // Factory: returns a function (__io) => <expr>
  if (mode === "js-factory") {
    return `(function(__io){ return (${jsExpr}); })\n`;
  }

  // Standalone JS: embeds an __io runtime and prints non-undefined results
  if (mode === "js") {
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
        // If n === 0, no bytes now; let caller loop to check again.
        return;
      } catch (e) {
        if (e && e.code === 'EAGAIN') {
          // no bytes available yet; spin and retry
          continue;
        }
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
        __readMoreTTY();               // interactive: block until user hits Enter
        if (__inBuf.length === before) continue;
      } else {
        __readAllPipedOnce();          // piped: fill buffer once
        // After filling, if EOF, only return tail when there is no newline left.
        if (__eof) {
          if (__inIdx < __inBuf.length) {
            const nl2 = __inBuf.indexOf('\\n', __inIdx);
            if (nl2 >= 0) {
              // There is still a newline — loop again to slice a single line.
              continue;
            }
            // No newline left: return final tail as the last line.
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
    // IO as thunks (curried bind)
    pure: (x) => () => x,
    bind: (m) => (k) => () => {
      const mv = (typeof m === 'function') ? m() : m;
      const r  = k(mv);
      return (typeof r === 'function') ? r() : r;
    },

    // Effects (ANSI-free)
    println: (x) => () => {
      process.stdout.write(String(x) + "\\n");
      return undefined; // Unit
    },
    promptYesNo: (msg) => () => {
      process.stdout.write(String(msg) + "\\n");
      const line = __readLine().trim();
      return (/^\\s*y/i.test(line) ? 1 : 0);
    },

    // Misc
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

  // In-process RUN: inject __io and execute; return value to TS caller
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

      // Effects (ANSI-free)
      println: (x) => () => {
        process.stdout.write(String(x) + "\\n");
        return undefined; // Unit
      },
      promptYesNo: (msg) => () => {
        process.stdout.write(String(msg) + "\\n");
        const line = __readLine().trim();
        return (/^\\s*y/i.test(line) ? 1 : 0);
      },

      // Misc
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
      const v = __res();   // run IO thunk
      return v;            // run-mode: return value; do not auto-print
    } else {
      return __res;
    }
    `
  );

  try {
    // @ts-ignore - Node-style require available at runtime
    return runner(require("fs"), process);
  } catch (e) {
    console.error("---- Generated JS ----\\n" + jsExpr + "\\n----------------------");
    throw e;
  }
}
