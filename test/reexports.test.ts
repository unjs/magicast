import { parseModule } from "magicast";
import { expect, it } from "vitest";

it("indexes re-exports in source order without introducing local bindings", () => {
  const mod = parseModule(`
    export { default as one, two } from "bar";
    export { default } from "foo";
    export { x as v } from "mod";
    export * as ns from "mod";
    export * from "all";
    export { "one-two" as "three-four" } from "strings";
    const local = 1;
    export { local };
  `);
  expect(mod.$reexports).toEqual([
    { from: "bar", imported: "default", exported: "one" },
    { from: "bar", imported: "two", exported: "two" },
    { from: "foo", imported: "default", exported: "default" },
    { from: "mod", imported: "x", exported: "v" },
    { from: "mod", imported: "*", exported: "ns" },
    { from: "all", imported: "*", exported: "*" },
    { from: "strings", imported: "one-two", exported: "three-four" },
  ]);
  expect(Object.keys(mod.imports)).toEqual([]);
  expect(Object.keys(mod)).toEqual(["imports", "exports", "generate"]);
});
