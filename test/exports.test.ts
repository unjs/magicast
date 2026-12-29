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

  it("export const with more than one variable", async () => {
    const mod = parseModule(`export const a = 1, b = 2, c = 3;`);

    expect(mod.exports.b).toBe(2);

    mod.exports.b = 4;
    expect(await generate(mod)).toBe(`export const a = 1,\n  b = 4,\n  c = 3;`);

    delete mod.exports.a;
    delete mod.exports.c;
    expect(await generate(mod)).toBe(`export const b = 4;`);

    delete mod.exports.b;
    expect(await generate(mod)).toBe("");
  });
});
