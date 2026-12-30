import { parseModule } from "magicast";
import { describe, expect, it } from "vitest";
import { generate } from "./_utils";

describe("imports", () => {
  it("manipulate imports", async () => {
    const mod = parseModule(`
import { defineConfig, Plugin } from 'vite'
import Vue from '@vitejs/plugin-vue'
import * as path from 'path'

export default defineConfig({
foo: []
})`);
    expect(mod.exports.default.$args[0]).toMatchInlineSnapshot(`
    {
      "foo": [],
    }
  `);
    expect(mod.imports).toMatchInlineSnapshot(`
    {
      "Plugin": {
        "from": "vite",
        "imported": "Plugin",
        "local": "Plugin",
      },
      "Vue": {
        "from": "@vitejs/plugin-vue",
        "imported": "default",
        "local": "Vue",
      },
      "defineConfig": {
        "from": "vite",
        "imported": "defineConfig",
        "local": "defineConfig",
      },
      "path": {
        "from": "path",
        "imported": "*",
        "local": "path",
      },
    }
  `);

    expect(mod.imports.path).toMatchInlineSnapshot(`
    {
      "from": "path",
      "imported": "*",
      "local": "path",
    }
  `);

    mod.imports.path.local = "path2";
    mod.imports.Vue.local = "VuePlugin";

    expect(Object.keys(mod.imports)).toMatchInlineSnapshot(`
      [
        "defineConfig",
        "Plugin",
        "VuePlugin",
        "path2",
      ]
    `);

    delete mod.imports.Plugin;

    expect(await generate(mod)).toMatchInlineSnapshot(`
      "import { defineConfig } from "vite";
      import VuePlugin from "@vitejs/plugin-vue";
      import * as path2 from "path";

      export default defineConfig({
        foo: [],
      });"
    `);

    expect(await generate(mod)).toMatchInlineSnapshot(`
      "import { defineConfig } from "vite";
      import VuePlugin from "@vitejs/plugin-vue";
      import * as path2 from "path";

      export default defineConfig({
        foo: [],
      });"
    `);

    mod.imports.$prepend({
      from: "foo",
      imported: "default",
      local: "Foo",
    });
    mod.imports.$prepend({
      from: "star",
      imported: "*",
      local: "Star",
    });
    mod.imports.$prepend({
      from: "vite",
      imported: "Good",
    });
    mod.imports.$append({
      from: "append-foo",
      imported: "default",
      local: "AppendFoo",
    });
    mod.imports.$append({
      from: "append-star",
      imported: "*",
      local: "AppendStar",
    });
    mod.imports.$append({
      from: "vite",
      imported: "AppendGood",
    });

    expect(await generate(mod)).toMatchInlineSnapshot(`
      "import * as Star from "star";
      import Foo from "foo";
      import { defineConfig, Good, AppendGood } from "vite";
      import VuePlugin from "@vitejs/plugin-vue";
      import * as path2 from "path";

      import AppendFoo from "append-foo";
      import * as AppendStar from "append-star";

      export default defineConfig({
        foo: [],
      });"
    `);

    mod.imports.defineConfig.from = "vitest/config";

    expect(await generate(mod)).toMatchInlineSnapshot(`
      "import { defineConfig } from "vitest/config";
      import * as Star from "star";
      import Foo from "foo";
      import { Good, AppendGood } from "vite";
      import VuePlugin from "@vitejs/plugin-vue";
      import * as path2 from "path";

      import AppendFoo from "append-foo";
      import * as AppendStar from "append-star";

      export default defineConfig({
        foo: [],
      });"
    `);
  });

  it("keeps an import proxy in sync after moving its source", () => {
    const mod = parseModule(`import { foo } from "a"`);
    const item = mod.imports.foo;

    item.from = "b";

    expect(item.from).toBe("b");
    expect(mod.imports.foo.from).toBe("b");
  });

  it("preserves the original import formatting when moving its source", () => {
    const mod = parseModule(`import { foo } from "a"`);

    mod.imports.foo.from = "b";

    expect(mod.generate().code).toBe(`import { foo } from "b"`);

    const withSemi = parseModule(`import { foo } from 'a';`);
    withSemi.imports.foo.from = "b";
    expect(withSemi.generate().code).toBe(`import { foo } from 'b';`);
  });

  it("does not merge a named import into a namespace import", async () => {
    const mod = parseModule(`import * as path from "path"`);

    mod.imports.$append({ imported: "join", from: "path" });

    expect(await generate(mod)).toMatchInlineSnapshot(`
      "import * as path from "path";
      import { join } from "path";"
    `);
  });

  it("does not merge a value import into a type-only import", async () => {
    const mod = parseModule(`import type { UserConfig } from "vite"`);

    mod.imports.$append({ imported: "defineConfig", from: "vite" });

    expect(await generate(mod)).toMatchInlineSnapshot(`
      "import type { UserConfig } from "vite";
      import { defineConfig } from "vite";"
    `);
  });

  it("keeps a moved type-only import type-only", async () => {
    const mod = parseModule(`import type { Foo } from "a"
import type { Bar } from "b"
import { baz } from "b"`);

    mod.imports.Foo.from = "b";

    expect(await generate(mod)).toMatchInlineSnapshot(`
      "import type { Bar, Foo } from "b";
      import { baz } from "b";"
    `);

    mod.imports.Bar.from = "c";

    expect(await generate(mod)).toMatchInlineSnapshot(`
      "import type { Bar } from "c";
      import type { Foo } from "b";
      import { baz } from "b";"
    `);
  });

  it("keeps default and named type-only imports separate", async () => {
    const mod = parseModule(`import type Foo from "a"
import type { Bar } from "b"`);

    mod.imports.Foo.from = "b";

    expect(await generate(mod)).toMatchInlineSnapshot(`
      "import type Foo from "b";
      import type { Bar } from "b";"
    `);

    mod.imports.Bar.from = "c";
    mod.imports.Foo.from = "c";

    expect(await generate(mod)).toMatchInlineSnapshot(`
      "import type Foo from "c";
      import type { Bar } from "c";"
    `);
  });

  it("does not merge a moved import into a namespace import", async () => {
    const mod = parseModule(`import * as path from "path"
import { join } from "pathe"`);

    mod.imports.join.from = "path";

    expect(await generate(mod)).toMatchInlineSnapshot(`
      "import * as path from "path";
      import { join } from "path";"
    `);
  });

  it("does not merge duplicate default or namespace-onto-named imports", async () => {
    const dupDefault = parseModule(`import a from "x"`);
    dupDefault.imports.$append({ imported: "default", local: "b", from: "x" });
    expect(await generate(dupDefault)).toMatchInlineSnapshot(`
      "import a from "x";
      import b from "x";"
    `);

    const nsOntoNamed = parseModule(`import { a } from "x"`);
    nsOntoNamed.imports.$append({ imported: "*", local: "ns", from: "x" });
    expect(await generate(nsOntoNamed)).toMatchInlineSnapshot(`
      "import { a } from "x";
      import * as ns from "x";"
    `);
  });

  it("places default specifiers before named specifiers when merging", async () => {
    const mod = parseModule(`import { b } from "x"`);
    mod.imports.$append({ imported: "default", local: "a", from: "x" });

    expect(mod.imports.a.$declaration.specifiers.map(s => s.type)).toEqual([
      "ImportDefaultSpecifier",
      "ImportSpecifier",
    ]);
    expect(await generate(mod)).toMatchInlineSnapshot(`
      "import a, { b } from "x";"
    `);
  });

  it("adds side-effect imports when `imported` is omitted", async () => {
    const mod = parseModule(`import { defineConfig } from "vite"

export default defineConfig({})`);

    mod.imports.$add({ from: "my-global-styles.css" });
    mod.imports.$append({ from: "theme.css" });

    expect(await generate(mod)).toMatchInlineSnapshot(`
      "import "my-global-styles.css";
      import { defineConfig } from "vite";

      import "theme.css";

      export default defineConfig({});"
    `);
  });

  it("does not duplicate a side-effect import", async () => {
    const mod = parseModule(`import "a.css"
import { foo } from "b"
import type { Bar } from "c"
import type {} from "d"
import { type Baz } from "e"
import { type Qux, quux } from "f"`);

    // Already a side-effect import ("a.css"), or evaluated by a value import
    // ("b" and "f"), so those are no-ops. Type-only forms ("c", "d", "e")
    // do not evaluate their module, so the side-effect import is still added.
    mod.imports.$add({ from: "a.css" });
    mod.imports.$append({ from: "b" });
    mod.imports.$append({ from: "c" });
    mod.imports.$append({ from: "d" });
    mod.imports.$append({ from: "e" });
    mod.imports.$append({ from: "f" });

    expect(await generate(mod)).toMatchInlineSnapshot(`
      "import "a.css";
      import { foo } from "b";
      import type { Bar } from "c";
      import type {} from "d";
      import { type Baz } from "e";
      import { type Qux, quux } from "f";
      import "c";
      import "d";
      import "e";"
    `);
  });

  it("rejects side-effect imports with a local binding", async () => {
    const mod = parseModule(`export default {}`);

    expect(() => {
      // @ts-expect-error local is disallowed when `imported` is omitted
      mod.imports.$prepend({ from: "a.css", local: "foo" });
    }).toThrow(/Side-effect imports cannot have a local binding/);

    expect(() => {
      // @ts-expect-error assigning a side-effect import via property key is disallowed
      mod.imports.foo = { from: "a.css" };
    }).toThrow(/Side-effect imports cannot have a local binding/);

    expect(await generate(mod)).toMatchInlineSnapshot(`"export default {};"`);
  });

  it("appends side-effect imports when no imports exist yet", async () => {
    const mod = parseModule(`export default {}`);

    mod.imports.$append({ from: "a.css" });

    expect(await generate(mod)).toMatchInlineSnapshot(`
      "import "a.css";
      export default {};"
    `);
  });

  it("appends after side-effect imports", async () => {
    const mod = parseModule(`import "a.css"

export default {}`);

    mod.imports.$append({ imported: "foo", from: "b" });

    expect(await generate(mod)).toMatchInlineSnapshot(`
      "import "a.css";

      import { foo } from "b";

      export default {};"
    `);
  });

  it("does not merge type imports into side-effect imports", async () => {
    const declType = parseModule(`import "x"
import type { A } from "a"`);
    declType.imports.A.from = "x";
    expect(await generate(declType)).toMatchInlineSnapshot(`
      "import "x";
      import type { A } from "x";"
    `);

    const inlineType = parseModule(`import "x"
import { type A } from "a"`);
    inlineType.imports.A.from = "x";
    expect(await generate(inlineType)).toMatchInlineSnapshot(`
      "import "x";
      import { type A } from "x";"
    `);
  });

  it("keeps default and namespace imports that are added again", async () => {
    const code = `import vue from "vue";\nimport * as path from "path";`;
    const mod = parseModule(code);
    mod.imports.$add({ from: "vue", imported: "default", local: "vue" });
    mod.imports.$add({ from: "path", imported: "*", local: "path" });
    expect(await generate(mod)).toBe(code);
  });

  it("does not reuse a default import of another module or a type import", async () => {
    for (const code of [
      `import plugin from "pkg-a";`,
      `import type plugin from "pkg-b";`,
    ]) {
      const mod = parseModule(code);
      expect(() =>
        mod.imports.$add({ from: "pkg-b", imported: "default", local: "plugin" }),
      ).toThrow("Changing import name is not yet implemented");
      expect(await generate(mod)).toBe(code);
    }
  });
});
