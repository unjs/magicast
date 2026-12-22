import { builders, generateCode, parseExpression, parseModule } from "magicast";
import { describe, expect, it } from "vitest";

describe("conditional expression", () => {
  it("builders.raw supports ternary", () => {
    const mod = parseModule("export default {}");
    mod.exports.default.foo = builders.raw("a ? b : c");
    expect(generateCode(mod).code).toContain("foo: a ? b : c");
  });

  it("exposes $test, $consequent, $alternate", () => {
    const expr = parseExpression<any>("a ? b : c");
    expect(expr.$type).toBe("conditional-expression");
    expect(expr.$test.$name).toBe("a");
    expect(expr.$consequent.$name).toBe("b");
    expect(expr.$alternate.$name).toBe("c");
  });

  it("reads and modifies branches in a module", () => {
    const mod = parseModule("export default { a: isProd ? { minify: true } : { minify: false } }");
    const expr = mod.exports.default.a;
    expect(expr.$type).toBe("conditional-expression");
    expect(expr.$test.$name).toBe("isProd");
    expect(expr.$consequent.minify).toBe(true);
    expect(expr.$alternate.minify).toBe(false);

    expr.$alternate.sourcemap = true;
    expect(generateCode(mod).code).toMatchInlineSnapshot(`
      "export default { a: isProd ? { minify: true } : {
        minify: false,
        sourcemap: true
      } }"
    `);
  });

  it("supports nested conditional expressions", () => {
    const expr = parseExpression<any>("a ? 1 : b ? 2 : 3");
    expect(expr.$type).toBe("conditional-expression");
    expect(expr.$test.$name).toBe("a");
    expect(expr.$consequent).toBe(1);
    expect(expr.$alternate.$type).toBe("conditional-expression");
    expect(expr.$alternate.$test.$name).toBe("b");
    expect(expr.$alternate.$consequent).toBe(2);
    expect(expr.$alternate.$alternate).toBe(3);
  });
});
