import { builders, parseModule } from "magicast";
import { print } from "recast";
import { describe, expect, it } from "vitest";

describe("literalToAst", () => {
  function run(value: any) {
    return print(builders.literal(value)).code;
  }

  it("basic", () => {
    expect(run(1)).toMatchInlineSnapshot("\"1\"");
    expect(run(true)).toMatchInlineSnapshot("\"true\"");
    expect(run(undefined)).toMatchInlineSnapshot("\"undefined\"");
    expect(run(null)).toMatchInlineSnapshot("\"null\"");
    expect(run([
      undefined,
      1,
      { foo: "bar" },
    ])).toMatchInlineSnapshot(`
      "[undefined, 1, {
          foo: "bar"
      }]"
    `);
  });

  it("bigint", () => {
    expect(run(0n)).toBe("0n");
    expect(run(456n)).toBe("456n");
    expect(run(9007199254740993n)).toBe("9007199254740993n");
    expect(run(-456n)).toBe("-456n");
  });

  it("built-in objects", () => {
    expect(run(new Set(["foo", 1]))).toMatchInlineSnapshot(
      `"new Set(["foo", 1])"`,
    );

    expect(run(new Date("2010-01-01"))).toMatchInlineSnapshot(
      `"new Date("2010-01-01T00:00:00.000Z")"`,
    );

    const map = new Map();
    map.set(1, "foo");
    map.set(2, "bar");
    expect(run(map)).toMatchInlineSnapshot(
      `"new Map([[1, "foo"], [2, "bar"]])"`,
    );
  });

  it("forward proxy", () => {
    const mod = parseModule(`export default { foo: 1 }`);
    const node = mod.exports.default;

    expect(builders.literal(node)).toBe(node.$ast);
  });

  it("circular reference", () => {
    const obj: any = {};
    obj.foo = obj;
    expect(() => run(obj)).toThrowError("Can not serialize circular reference");

    const shared = { a: 1 };
    const a: any = { shared };
    const b: any = { a, shared };
    a.b = b;
    expect(() => run(a)).toThrowError("Can not serialize circular reference");
  });

  it("shared references", () => {
    const shared = [1];
    expect(run([shared, shared])).toBe("[[1], [1]]");
    const map = new Map().set(shared, shared);
    expect(run(map)).toBe("new Map([[[1], [1]]])");
    const nested = { a: shared, b: shared };
    expect(run(nested)).toMatchInlineSnapshot(`
      "{
          a: [1],
          b: [1]
      }"
    `);
    expect(run([nested, nested])).toMatchInlineSnapshot(`
      "[{
          a: [1],
          b: [1]
      }, {
          a: [1],
          b: [1]
      }]"
    `);
  });

  describe("makeProxyUtils", () => {
    it("trap in operator", () => {
      const mod = parseModule("");
      const keys = [
        "$code",
        "$type",
        "$ast",
        "__magicast_proxy",
      ];
      for (const key of keys) {
        expect(key in mod).toBe(true);
      }
    });
  });
});
