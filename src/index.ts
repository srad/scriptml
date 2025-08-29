import * as fs from "fs";
import { compile, compileFile, Mode } from "./compiler";

function main() {
  const mode = (process.argv[2] as Mode) || undefined;
  const file = process.argv[3];

  const valid: Mode[] = ["run", "js", "js-expr", "js-factory"];
  if (!mode || !file || !valid.includes(mode)) {
    console.error(
      "Usage:\n" +
      "  npx ts-node src/index.ts run <file.sml>         # run in-process\n" +
      "  npx ts-node src/index.ts js <file.sml>           # emit standalone runnable JS\n" +
      "  npx ts-node src/index.ts js-expr <file.sml>      # emit bare JS expression\n" +
      "  npx ts-node src/index.ts js-factory <file.sml>   # emit (function(__io){...}) factory\n"
    );
    process.exit(1);
  }

  const src = fs.readFileSync(file, "utf8");
  const out = compileFile(file, mode);
  process.stdout.write(String(out));
}

main();