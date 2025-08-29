import {describe, test, expect} from "@jest/globals";
import { compileToStandaloneJS, runJSString, fixture, normalizeOut, compileFileToStandaloneJS } from "./helpers";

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

function goldenEntry(entryRel: string, stdoutFixtureRel: string, stdin?: string) {
  const js = compileFileToStandaloneJS(entryRel);
  const res = runJSString(js, stdin);
  if (res.status !== 0) {
    throw new Error(
      `node exited with ${res.status}\nSTDERR:\n${res.stderr}\nSTDOUT:\n${res.stdout}`
    );
  }
  const expected = normalizeOut(fixture(stdoutFixtureRel)).trim();
  const actual = normalizeOut(res.stdout).trim();
  expect(actual).toBe(expected);
}

describe("Modules", () => {
  test("qualified import: use_math_qualified.sml", () => {
    goldenEntry(
      "tests/fixtures/use_math_qualified.sml",
      "use_math_qualified.stdout"
    );
  });

  test("open import: use_math_open.sml", () => {
    goldenEntry(
      "tests/fixtures/use_math_open.sml",
      "use_math_open.stdout"
    );
  });
});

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
