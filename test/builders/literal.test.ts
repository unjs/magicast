import { builders, generateCode, parseModule } from "magicast";
import { describe, expect, it } from "vitest";
import { generate } from "../_utils";

describe("builders/literal", () => {
  it("assigned as a value", async () => {
    const mod = parseModule("export default { list: [] }");
    mod.exports.default.object = builders.literal({ foo: "bar" });
    mod.exports.default.string = builders.literal("foo");
    mod.exports.default.nothing = builders.literal(undefined);
    mod.exports.default.nested = {
      regex: builders.literal(/foo/g),
    };
    mod.exports.default.list.push(builders.literal(1));
    mod.exports.default.call = builders.functionCall(
      "fn",
      builders.literal([true]),
    );
    mod.exports.named = builders.literal({});

    expect(await generate(mod)).toMatchInlineSnapshot(`
      "export default {
        list: [1],

        object: {
          foo: "bar",
        },

        string: "foo",
        nothing: undefined,

        nested: {
          regex: /foo/g,
        },

        call: fn([true]),
      };
      export const named = {};"
    `);

    mod.exports.default.object.foo = "baz";
    expect(mod.exports.default.object).toEqual({ foo: "baz" });
  });

  it("printed on its own", () => {
    expect(generateCode(builders.literal([1, "a"])).code).toBe(`[1, "a"]`);
  });
});
