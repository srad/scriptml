import {describe, test, expect} from "@jest/globals";
import {compileToStandaloneJS, runJSString, fixture, normalizeOut} from "./helpers";

function golden(name: string, answersFile?: string) {
  const src = fixture(`${name}.sml`);
  const js = compileToStandaloneJS(src);
  const answers = answersFile ? fixture(answersFile) : undefined;
  const res = runJSString(js, answers);
  if (res.status !== 0) {
    throw new Error(`node exited with ${res.status}\nSTDERR:\n${res.stderr}\nSTDOUT:\n${res.stdout}`);
  }
  const expected = normalizeOut(fixture(`${name}.stdout`)).trim();
  const actual = normalizeOut(res.stdout).trim();
  expect(actual).toBe(expected);
}

describe("Golden programs", () => {
  test('nim_21.sml', () => {
    golden('nim_21', 'nim_21.answers');
  });

  test("arith.sml", () => {
    golden("arith");
  });

  test("io_print.sml", () => {
    golden("io_print");
  });

  test("guess_number.sml (target 42)", () => {
    golden("guess_number", "guess_42.answers");
  });
});
