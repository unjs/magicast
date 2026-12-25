import { describe, expect, it } from "vitest";
import { generateCode, parseModule } from "../../src";
import { deepMergeObject } from "../../src/helpers/deep-merge";

describe("deepMergeObject", () => {
  it("should not cause infinite recursion when merging objects with shared references", () => {
    const mod = parseModule(`export default { config: { nested: {} } }`);
    const proxifiedObject = mod.exports.default;
    const sourceObject = {
      config: proxifiedObject.config,
    };

    expect(() => deepMergeObject(proxifiedObject, sourceObject)).not.toThrow();
    expect(Object.keys(proxifiedObject.config)).toEqual(["nested"]);
  });

  it("should correctly merge null and undefined values", () => {
    const mod = parseModule(`export default { a: 1, b: { c: 2 } }`);
    const proxifiedObject = mod.exports.default;

    const sourceWithNull = { a: null, d: null };
    deepMergeObject(proxifiedObject, sourceWithNull);
    expect(proxifiedObject.a).toBeNull();
    expect(proxifiedObject.d).toBeNull();

    const sourceWithUndefined = { b: undefined };
    deepMergeObject(proxifiedObject, sourceWithUndefined);
    expect(proxifiedObject.b).toBeUndefined();
  });

  // Regression test for #51: merging a parsed module into an empty one
  // recursed into properties that are undefined on the target.
  it("should merge a parsed module into an empty module", () => {
    const ast = parseModule("");
    const importsAst = parseModule(
      `import { browser } from "$app/environment"\nimport { x } from "y"`,
    );

    expect(() => deepMergeObject(ast as any, importsAst)).not.toThrow();
    const { code } = generateCode(ast);
    expect(code).toContain(`from "$app/environment"`);
    expect(code).toContain(`from "y"`);
  });

  it("should merge nested objects into undefined properties", () => {
    const mod = parseModule(`export default {}`);
    deepMergeObject(mod.exports.default, { a: { b: { c: 1 } } });
    expect(generateCode(mod).code).toContain("c: 1");
  });
});
