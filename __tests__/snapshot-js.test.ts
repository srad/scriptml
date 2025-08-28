import {describe, expect, test} from "@jest/globals";
import {compile} from "../src/compiler";

// Helper: compile to a bare JS expression string (no runtime)
const toJSexpr = (src: string) => String(compile(src, "js-expr")).trim();

describe("JS emission snapshots", () => {
  test("simple lambda + app", () => {
    const src = `
      let id = fun (x: _) -> x in
      id (succ zero)
    `;
    expect(toJSexpr(src)).toMatchSnapshot();
  });

  test("if / binops / concat", () => {
    const src = `
      if 1 = 1 then "ok" ^ "!" else "nope"
    `;
    expect(toJSexpr(src)).toMatchSnapshot();
  });
});
