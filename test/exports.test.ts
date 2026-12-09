import { MagicastError, parseModule } from "magicast";
import { describe, expect, it } from "vitest";
import { generate } from "./_utils";

describe("exports", () => {
  it("manipulate exports", async () => {
    const mod = parseModule("");

    expect(Object.keys(mod.exports)).toEqual([]);
    expect(mod.exports).toMatchInlineSnapshot(`{}`);
    expect(await generate(mod)).toMatchInlineSnapshot("\"\"");

    mod.exports.default = { foo: "1" };

    expect(await generate(mod)).toMatchInlineSnapshot(`
      "export default {
        foo: "1",
      };"
    `);

    mod.exports.default.foo = 2;

    expect(await generate(mod)).toMatchInlineSnapshot(`
    "export default {
      foo: 2,
    };"
  `);

    mod.exports.named ||= [];
    mod.exports.named.push("a");

    expect(Object.keys(mod.exports)).toEqual(["default", "named"]);

    expect(await generate(mod)).toMatchInlineSnapshot(`
      "export default {
        foo: 2,
      };

      export const named = ["a"];"
    `);

    expect(Object.keys(mod)).toEqual(["imports", "exports", "generate"]);
    expect(JSON.stringify(mod, undefined, 2)).toMatchInlineSnapshot(`
      "{
        "imports": {},
        "exports": {
          "default": {
            "foo": 2
          },
          "named": [
            "a"
          ]
        }
      }"
    `);

    // delete
    delete mod.exports.default;

    expect(await generate(mod)).toMatchInlineSnapshot(
      `"export const named = ["a"];"`,
    );

    delete mod.exports.named;

    expect(Object.keys(mod.exports)).toEqual([]);

    expect(await generate(mod)).toMatchInlineSnapshot("\"\"");
  });
  it("reads each variable in a shared export declaration", () => {
    const mod = parseModule("export const a = 1, b = 2");

    expect(Object.keys(mod.exports)).toEqual(["a", "b"]);
    expect(mod.exports.a).toBe(1);
    expect(mod.exports.b).toBe(2);
  });

  it("updates a later variable in a shared export declaration", async () => {
    const mod = parseModule("export const a = 1, b = 2");

    mod.exports.b = 3;

    expect(await generate(mod)).toMatchInlineSnapshot(`
      "export const a = 1,
        b = 3;"
    `);
  });

  it.each([
    ["a", "b", 2],
    ["b", "a", 1],
  ] as const)("deletes %s from a shared export declaration", async (key, remaining, value) => {
    const mod = parseModule("export const a = 1, b = 2");

    delete mod.exports[key];

    expect(Object.keys(mod.exports)).toEqual([remaining]);
    expect(await generate(mod)).toBe(`export const ${remaining} = ${value};`);

    delete mod.exports[remaining];

    expect(Object.keys(mod.exports)).toEqual([]);
    expect(await generate(mod)).toBe("");
  });

  it("export function", async () => {
    let mod = parseModule(
      `export function greet(name: string) { return "Hello " + name; }`,
    );
    expect(typeof mod.exports.greet).toBe("function");
    expect(() => mod.exports.greet("World")).toThrow(MagicastError);
    expect(await generate(mod.exports.greet)).toMatchInlineSnapshot(`
      "(function greet(name: string) {
        return "Hello " + name;
      });"
    `);
    // add async test
    mod = parseModule(
      `export async function fetchData() { return Promise.resolve(42); }`,
    );

    expect(typeof mod.exports.fetchData).toBe("function");
    expect(() => mod.exports.fetchData()).toThrow(MagicastError);
    expect(await generate(mod.exports.fetchData)).toMatchInlineSnapshot(`
      "(async function fetchData() {
        return Promise.resolve(42);
      });"
    `);
  });
});
