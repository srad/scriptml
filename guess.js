(function(){
  const fs = require('fs'), process = require('process');
  const __io = {
    // --- IO as thunks (curried bind) ---
    pure: (x) => () => x,
    bind: (m) => (k) => () => {
      const mv = (typeof m === 'function') ? m() : m;
      const r  = k(mv);
      return (typeof r === 'function') ? r() : r;
    },

    // --- Effects ---
    println: (x) => () => { console.log(x); return 0; },
    promptYesNo: (msg) => () => {
      process.stdout.write(String(msg) + "\n");
      const buf = Buffer.alloc(1024);
      const n = fs.readSync(0, buf, 0, 1024, null);
      const line = buf.toString("utf8", 0, n).trim();
      return (/^\s*y/i.test(line) ? 1 : 0);
    },

    // --- Misc you may use elsewhere ---
    readFileUtf8: (p) => fs.readFileSync(p, 'utf8'),
    writeFileUtf8: (p, txt) => { fs.writeFileSync(p, txt); return 0; },
    readStdinUtf8: () => fs.readFileSync(0, 'utf8'),
    readLine: () => {
      const buf = Buffer.alloc(1024);
      const n = fs.readSync(0, buf, 0, 1024, null);
      return buf.toString('utf8', 0, n).trim();
    },
    args: process.argv.slice(2),
    isYes: (s) => (/^\s*y/i.test(String(s)) ? 1 : 0),
  };

  const __res = ((()=>{ const mid=((lo)=>((hi)=>(()=>{ const d=(Number(hi)-Number(lo)); return (Number(lo)+Number((Number((Number(d)-Number((Number(d)%Number(2)))))/Number(2)))); })())); return (()=>{ const loop=((lo)=>((hi)=>(()=>{ const d=(Number(hi)-Number(lo)); return ((((Number(d)===Number(0))?1:0)) ? (__io.bind(__io.println((String("Your number is ")+String(hi))))(((_$0)=>__io.pure(hi)))) : ((()=>{ const m=mid(lo)(hi); return __io.bind(__io.promptYesNo((String((String("Is your number greater than ")+String(m)))+String("? (y/n)"))))(((yn)=>((((Number(yn)===Number(1))?1:0)) ? (loop((Number(m)+Number(1)))(hi)) : (loop(lo)(m))))); })())); })())); return loop(1)(100); })(); })());
  if (typeof __res === 'function') return __res();
  return __res;
})();
