export function bundleStandaloneJS(jsExpr: string): string {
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

export function runInProcess(jsExpr: string) {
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