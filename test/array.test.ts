import { parseModule } from "magicast";
import { describe, expect, it } from "vitest";
import { generate } from "./_utils";

describe("array", () => {
  it("array operations", async () => {
    const mod = parseModule<{ default: (number | any | string)[] }>(
      `export default [1, 2, 3, 4, 5]`,
    );

    expect(Array.isArray(mod.exports.default)).toBe(true);
    expect(mod.exports.default.length).toBe(5);
    expect(mod.exports.default.includes(5)).toBe(true);
    expect(mod.exports.default.includes(6)).toBe(false);

    const deleted = mod.exports.default.splice(1, 3, { foo: "bar" }, "bar");

    expect(deleted).toEqual([2, 3, 4]);

    expect(await generate(mod)).toMatchInlineSnapshot(
      `
      "export default [
        1,
        {
          foo: "bar",
        },
        "bar",
        5,
      ];"
    `,
    );

    const foundIndex = mod.exports.default.findIndex(
      item => item.foo === "bar",
    );
    const found = mod.exports.default.find(item => item.foo === "bar");

    expect(foundIndex).toBe(1);
    expect(found).toMatchInlineSnapshot(`
      {
        "foo": "bar",
      }
    `);
  });

  it("array should be iterable", () => {
    const mod = parseModule(`
      export const config = {
        array: ['a']
      }
    `);
    expect(Array.isArray(mod.exports.config.array)).toBe(true);
    const arr = [...mod.exports.config.array];
    expect(arr).toMatchInlineSnapshot(`
      [
        "a",
      ]
    `);
  });

  it("array iterator methods", () => {
    const mod = parseModule<{ default: { id: number }[] }>(
      `export default [{ id: 1 }, { id: 2 }, { id: 3 }]`,
    );

    const arr = mod.exports.default;
    expect(Array.isArray(arr)).toBe(true);

    // .map()
    const ids = arr.map(item => item.id);
    expect(ids).toEqual([1, 2, 3]);

    // .filter()
    const filtered = arr.filter(item => item.id > 1);
    expect(filtered.map(item => item.id)).toEqual([2, 3]);
    expect(filtered.length).toBe(2);

    // .reduce()
    const sum = arr.reduce((acc, item) => acc + item.id, 0);
    expect(sum).toBe(6);

    // .forEach()
    let count = 0;
    arr.forEach(() => count++);
    expect(count).toBe(3);

    // Destructuring (tests Symbol.iterator)
    const [first] = arr;
    expect(first.id).toBe(1);

    // Spread syntax (tests Symbol.iterator)
    const fullArray = [...arr];
    expect(fullArray.length).toBe(3);
    expect(fullArray[2].id).toBe(3);
  });

  it("push and unshift accept multiple values", async () => {
    const mod = parseModule<{ default: string[] }>(`export default ["c"]`);
    const arr = mod.exports.default;

    expect(arr.push("d", "e")).toBe(3);
    expect(arr.unshift("a", "b")).toBe(5);

    expect([...arr]).toEqual(["a", "b", "c", "d", "e"]);
    expect(await generate(mod)).toMatchInlineSnapshot(
      `"export default ["a", "b", "c", "d", "e"];"`,
    );
  });

  it("splice without a deleteCount removes the rest of the array", async () => {
    const mod = parseModule<{ default: number[] }>(
      `export default [1, 2, 3, 4]`,
    );

    const deleted = mod.exports.default.splice(1);

    expect(deleted).toEqual([2, 3, 4]);
    expect(mod.exports.default.length).toBe(1);
    expect(await generate(mod)).toMatchInlineSnapshot(`"export default [1];"`);
  });

  it("splice with no arguments leaves elements intact", async () => {
    const mod = parseModule<{ default: number[] }>(`export default [1, 2]`);

    const deleted = (
      mod.exports.default.splice as (start?: number) => number[]
    )();

    expect(deleted).toEqual([]);
    expect([...mod.exports.default]).toEqual([1, 2]);
    expect(await generate(mod)).toMatchInlineSnapshot(`"export default [1, 2];"`);

    const deletedFromUndefined = (
      mod.exports.default.splice as (start?: number) => number[]
    )(undefined);

    expect(deletedFromUndefined).toEqual([1, 2]);
    expect([...mod.exports.default]).toEqual([]);
    expect(await generate(mod)).toMatchInlineSnapshot(`"export default [];"`);
  });

  it("supports iterating sparse arrays", () => {
    const mod = parseModule<{ default: Array<number | undefined> }>(
      `export default [1, , 3]`,
    );

    expect([...mod.exports.default]).toEqual([1, undefined, 3]);
    expect(Object.keys(mod.exports.default)).toEqual(["0", "2"]);
    expect(mod.exports.default.shift()).toBe(1);
    expect(mod.exports.default.shift()).toBeUndefined();
    expect(mod.exports.default.pop()).toBe(3);
  });

  it("preserves holes in array callbacks and splice results", () => {
    const mod = parseModule<{ default: Array<number | undefined> }>(
      `export default [1, , 3]`,
    );
    const indexes: number[] = [];

    const mapped = mod.exports.default.map((value, index) => {
      indexes.push(index);
      return value;
    });
    expect(indexes).toEqual([0, 2]);
    expect(mapped).toHaveLength(3);
    expect(Object.keys(mapped)).toEqual(["0", "2"]);
    expect(mod.exports.default.filter(Boolean)).toEqual([1, 3]);

    indexes.length = 0;
    mod.exports.default.forEach((_, index) => indexes.push(index));
    expect(indexes).toEqual([0, 2]);
    expect(
      mod.exports.default.reduce((sum, value) => Number(sum) + Number(value)),
    ).toBe(4);

    const deleted = mod.exports.default.splice(0);
    expect([...deleted]).toEqual([1, undefined, 3]);
    expect(Object.keys(deleted)).toEqual(["0", "2"]);
  });

  it("does not visit elements appended during callbacks", () => {
    for (const method of ["map", "filter", "forEach", "reduce"] as const) {
      const mod = parseModule<{ default: number[] }>(`export default [1, 2]`);
      const visited: number[] = [];
      const visit = (value: number) => {
        visited.push(value);
        if (value === 1)
          mod.exports.default.push(3);
        return value;
      };

      if (method === "reduce")
        mod.exports.default.reduce((sum, value) => sum + visit(value), 0);
      else if (method === "filter")
        mod.exports.default.filter(visit);
      else
        mod.exports.default[method](visit);

      expect(visited).toEqual([1, 2]);
    }
  });

  it("supports native methods that check whether an index exists", () => {
    const list = () =>
      parseModule<{ default: string[] }>(`export default ["a", "b", "c", "b"]`)
        .exports
        .default;

    expect(list().some(value => value.startsWith("b"))).toBe(true);
    expect(list().every(value => value.startsWith("a"))).toBe(false);
    expect(list().indexOf("b")).toBe(1);
    expect(list().lastIndexOf("b")).toBe(3);
    expect(list().slice(1)).toEqual(["b", "c", "b"]);
    expect(list().concat("d")).toEqual(["a", "b", "c", "b", "d"]);
    expect(list().flatMap(value => [value, value])).toHaveLength(8);
    expect(list().reduceRight((all, value) => all + value)).toBe("bcba");
  });

  it("sorts, reverses and copies elements in place", async () => {
    const mod = parseModule<{ default: { name: string }[] }>(
      `export default [{ name: "b" }, { name: "c" }, { name: "a" }]`,
    );

    mod.exports.default.sort((a, b) => a.name.localeCompare(b.name));
    expect(await generate(mod)).toMatchInlineSnapshot(
      `"export default [{ name: "a" }, { name: "b" }, { name: "c" }];"`,
    );

    mod.exports.default.reverse();
    expect(await generate(mod)).toMatchInlineSnapshot(
      `"export default [{ name: "c" }, { name: "b" }, { name: "a" }];"`,
    );

    mod.exports.default.copyWithin(0, 2);
    expect(await generate(mod)).toMatchInlineSnapshot(
      `"export default [{ name: "a" }, { name: "b" }, { name: "a" }];"`,
    );
  });

  it("reports existing indexes and skips empty slots", () => {
    const mod = parseModule<{ default: number[] }>(`export default [1, , 3]`);
    const arr = mod.exports.default;

    expect(0 in arr).toBe(true);
    expect(1 in arr).toBe(false);
    expect(3 in arr).toBe(false);
    expect("" in arr).toBe(false);
    expect("00" in arr).toBe(false);
    expect("-0" in arr).toBe(false);
    expect("length" in arr).toBe(true);
    expect("push" in arr).toBe(true);

    const visited: number[] = [];
    arr.some((value) => {
      visited.push(value);
      return false;
    });
    expect(visited).toEqual([1, 3]);
  });

  it("treats only canonical array indexes as elements", async () => {
    const mod = parseModule<{ default: number[] }>(`export default [1, 2]`);
    const arr = mod.exports.default;
    const nonIndexes = [
      "",
      "01",
      " 1",
      "1.0",
      "-0",
      "0x1",
      "1e1",
      "4294967295",
    ];

    for (const key of nonIndexes) {
      expect((arr as any)[key], `get ${JSON.stringify(key)}`).toBeUndefined();
      expect(key in arr, `has ${JSON.stringify(key)}`).toBe(false);
      (arr as any)[key] = 99;
      expect((arr as any)[key], `get after set ${JSON.stringify(key)}`).toBe(99);
      expect(Object.keys(arr)).toEqual(["0", "1", key]);
      expect({ ...arr }).toEqual({ 0: 1, 1: 2, [key]: 99 });
      expect([...arr]).toEqual([1, 2]);
      expect(delete (arr as any)[key]).toBe(true);
      expect(key in arr).toBe(false);
      expect([...arr]).toEqual([1, 2]);
    }

    const symbol = Symbol("ordinary property");
    Reflect.set(arr, symbol, 99);
    expect(Reflect.ownKeys(arr)).toContain(symbol);
    expect(Reflect.get({ ...arr }, symbol)).toBe(99);
    Reflect.deleteProperty(arr, symbol);
    expect(Reflect.ownKeys(arr)).not.toContain(symbol);

    expect(await generate(mod)).toMatchInlineSnapshot(`"export default [1, 2];"`);

    for (const key of nonIndexes) {
      delete (arr as any)[key];
    }
    expect(await generate(mod)).toMatchInlineSnapshot(`"export default [1, 2];"`);

    expect(arr[0]).toBe(1);
    expect(arr[1]).toBe(2);
    expect("0" in arr).toBe(true);
    expect("1" in arr).toBe(true);
    arr[0] = 10;
    arr["1"] = 20;
    expect(arr[0]).toBe(10);
    expect(arr[1]).toBe(20);
    delete (arr as any)["1"];
    expect(arr[1]).toBeUndefined();
    expect(await generate(mod)).toMatchInlineSnapshot(
      `"export default [10, undefined];"`,
    );
  });

  it("applies changes to length", async () => {
    const mod = parseModule<{ default: number[] }>(`export default [1, 2, 3]`);

    mod.exports.default.length = 2;
    expect(await generate(mod)).toMatchInlineSnapshot(
      `"export default [1, 2];"`,
    );

    mod.exports.default.length = 4;
    expect(mod.exports.default.length).toBe(4);
    expect(2 in mod.exports.default).toBe(false);
    expect(3 in mod.exports.default).toBe(false);
    expect(Object.keys(mod.exports.default)).toEqual(["0", "1"]);
    expect(await generate(mod)).toMatchInlineSnapshot(
      `"export default [1, 2, , ,];"`,
    );

    mod.exports.default.length = 0;
    expect(await generate(mod)).toMatchInlineSnapshot(`"export default [];"`);
  });
});
