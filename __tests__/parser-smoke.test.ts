import {lex} from "../src/lexer";
import {Parser} from "../src/parser";
import { describe, test, expect } from '@jest/globals';

function parse(src: string) {
  const p = new Parser(lex(src));
  return p.parseProgram();
}

describe("Parser smoke", () => {
  test("if-then-else", () => {
    parse(`if 1 = 1 then 2 else 3`);
  });

  test("infix precedence", () => {
    parse(`1 + 2 * 3 = 7`);
  });

  test("application binds tighter than infix", () => {
    parse(`f x + y`);
  });
});
