import { parse as babelParse } from "@babel/parser";
import { describe, expect, it } from "vitest";
import { generateCode, parseExpression, parseModule } from "../src";
import { deepMergeObject } from "../src/helpers/deep-merge";
import { generate } from "./_utils";

describe("object", () => {
  it("object property", async () => {
    const mod = parseModule(
      `
export default {
  foo: {
    ['a']: 1,
    ['a-b']: 2,
    foo() {},
    1: 3,
    [true]: 4,
    "c": { key: 5 },
    'd': { key: 6 },
  }
}
    `.trim(),
    );

    expect(mod.exports.default.foo.a).toBe(1);
    expect(mod.exports.default.foo["a-b"]).toBe(2);
    expect(mod.exports.default.foo[1]).toBe(3);
    expect(mod.exports.default.foo.true).toBe(4);
    expect(mod.exports.default.foo.c?.key).toBe(5);
    expect(mod.exports.default.foo.d?.key).toBe(6);
    expect(Object.keys(mod.exports.default.foo)).toMatchInlineSnapshot(`
      [
        "a",
        "a-b",
        "foo",
        "1",
        "true",
        "c",
        "d",
      ]
    `);

    mod.exports.default.foo["a-b-c"] = 3;

    expect(Object.keys(mod.exports.default.foo)).toMatchInlineSnapshot(`
      [
        "a",
        "a-b",
        "foo",
        "1",
        "true",
        "c",
        "d",
        "a-b-c",
      ]
    `);

    mod.exports.default.foo["a-b"] = "updated";

    expect(await generate(mod)).toMatchInlineSnapshot(`
      "export default {
        foo: {
          ["a"]: 1,
          ["a-b"]: "updated",
          foo() {},
          1: 3,
          [true]: 4,
          c: { key: 5 },
          d: { key: 6 },
          "a-b-c": 3,
        },
      };"
    `);
  });

  it("recursively create objects", async () => {
    const mod = parseModule(
      `
export default {
  foo: {
  }
}
    `.trim(),
    );

    // Update existing object keys
    expect(mod.exports.default.foo).toEqual({});
    mod.exports.default.foo.value = 1;
    expect(mod.exports.default.foo.value).toEqual(1);

    // Create nested object
    mod.exports.default.bar = {};
    mod.exports.default.bar.testValue = {};
    mod.exports.default.bar.testValue.value = "a";

    expect(await generate(mod)).toMatchInlineSnapshot(`
      "export default {
        foo: {
          value: 1,
        },

        bar: {
          testValue: {
            value: "a",
          },
        },
      };"
    `);
  });

  it("recursively merge objects", async () => {
    const mod = parseModule(
      `
export default {
  foo: {
  },
  100: 10,
  true: 10
}
    `.trim(),
    );

    const obj = {
      foo: {
        value: 1,
      },

      bar: {
        testValue: {
          value: "a",
        },
      },

      100: 20,

      true: 20,
    };

    // Recursively merge existing object with `obj`
    deepMergeObject(mod.exports.default, obj);

    expect(await generate(mod)).toMatchInlineSnapshot(`
      "export default {
        foo: {
          value: 1,
        },

        100: 20,
        true: 20,

        bar: {
          testValue: {
            value: "a",
          },
        },
      };"
    `);
  });

  it("object keys camelCase style", async () => {
    const mod = parseModule(`export default defineAppConfig({
      test: {
        foo: 1,
      }
    })`);

    const config
      = mod.exports.default.$type === "function-call"
        ? mod.exports.default.$args[0]
        : mod.exports.default;

    const obj1 = { kebabCase: 1 };

    deepMergeObject(config, obj1);

    expect(await generate(mod)).toMatchInlineSnapshot(`
      "export default defineAppConfig({
        test: {
          foo: 1,
        },

        kebabCase: 1,
      });"
    `);

    const obj2 = {
      kebabCaseParent: { kebabCaseChild: 1 },
    };

    deepMergeObject(config, obj2);

    expect(await generate(mod)).toMatchInlineSnapshot(`
      "export default defineAppConfig({
        test: {
          foo: 1,
        },

        kebabCase: 1,

        kebabCaseParent: {
          kebabCaseChild: 1,
        },
      });"
    `);
  });

  it("object keys kebab-case style", async () => {
    const mod = parseModule(`export default defineAppConfig({
      test: {
        foo: 1,
      }
    })`);

    const config
      = mod.exports.default.$type === "function-call"
        ? mod.exports.default.$args[0]
        : mod.exports.default;

    const obj1 = { "kebab-case": 1 };

    deepMergeObject(config, obj1);

    // Valid
    expect(await generate(mod)).toMatchInlineSnapshot(`
      "export default defineAppConfig({
        test: {
          foo: 1,
        },

        "kebab-case": 1,
      });"
    `);

    const obj2 = {
      "kebab-case-parent": { "kebab-case-child": 1 },
    };

    deepMergeObject(config, obj2);

    // TODO: Should be valid
    expect(await generate(mod)).toMatchInlineSnapshot(`
      "export default defineAppConfig({
        test: {
          foo: 1,
        },

        "kebab-case": 1,

        "kebab-case-parent": {
          "kebab-case-child": 1,
        },
      });"
    `);
  });

  it("reads back quoted keys of an assigned object", async () => {
    const mod = parseModule(`export default {}`);

    mod.exports.default.alias = { "@": "./src" };
    const alias = mod.exports.default.alias;

    expect(alias["@"]).toBe("./src");
    expect(Object.keys(alias)).toEqual(["@"]);
    expect("@" in alias).toBe(true);

    alias["@"] = "./app";

    expect(await generate(mod)).toMatchInlineSnapshot(`
      "export default {
        alias: {
          "@": "./app",
        },
      };"
    `);

    delete alias["@"];
    expect(Object.keys(alias)).toEqual([]);
  });

  it("deep merges into quoted keys added by a previous merge", async () => {
    const mod = parseModule(`export default {}`);

    deepMergeObject(mod.exports.default, {
      server: {
        proxy: {
          "/api": { target: "http://localhost:3000" },
        },
      },
    });
    deepMergeObject(mod.exports.default, {
      server: {
        proxy: {
          "/api": { changeOrigin: true },
        },
      },
    });

    expect(await generate(mod)).toMatchInlineSnapshot(`
      "export default {
        server: {
          proxy: {
            "/api": {
              target: "http://localhost:3000",
              changeOrigin: true,
            },
          },
        },
      };"
    `);
  });

  it("binary expressions inside functions and arrow functions inside object array", async () => {
    const mod = parseModule(`
        export default {
          x: [{
            pattern: ({ req }) => req.method === 'GET'
          },{
            pattern({ req }) { return req.method === 'GET' }
          },{
            pattern: async ({ req }) => req.method === 'GET'
          },{
            async pattern({ req }) { return req.method === 'GET' }
          }]
      }
      `);
    expect(typeof mod.exports.default.x[0].pattern).toBe("function");
    expect(
      await generate(mod.exports.default.x[0].pattern),
    ).toMatchInlineSnapshot(`"({ req }) => req.method === "GET";"`);
    expect(typeof mod.exports.default.x[1].pattern).toBe("function");
    expect(await generate(mod.exports.default.x[1].pattern))
      .toMatchInlineSnapshot(`
        "(function ({ req }) {
          return req.method === "GET";
        });"
      `);
    expect(typeof mod.exports.default.x[2].pattern).toBe("function");
    expect(
      await generate(mod.exports.default.x[2].pattern),
    ).toMatchInlineSnapshot(`"async ({ req }) => req.method === "GET";"`);
    expect(typeof mod.exports.default.x[2].pattern).toBe("function");
    expect(await generate(mod.exports.default.x[3].pattern))
      .toMatchInlineSnapshot(`
      "(async function ({ req }) {
        return req.method === "GET";
      });"
    `);
  });

  it("object property with RegExp", async () => {
    const mod = parseModule(
      `export default { urlPattern: /\\/api\\/pwa\\/.*/ }`,
    );

    const urlPattern = mod.exports.default.urlPattern;
    expect(typeof urlPattern).toBe("object");
    expect(urlPattern).toBeInstanceOf(RegExp);
    expect(urlPattern.source).toBe("\\/api\\/pwa\\/.*");

    mod.exports.default.urlPattern = /\/api\/pwa\/v1\/.*/;

    expect(await generate(mod)).toMatchInlineSnapshot(
      `"export default { urlPattern: /\\/api\\/pwa\\/v1\\/.*/ };"`,
    );
  });

  it("object property with null literal", () => {
    const mod = parseModule(
      `export default { proxy: null, port: 3000, list: [null, 1] }`,
    );
    const config = mod.exports.default;

    expect(config.proxy).toBeNull();
    expect("proxy" in config).toBe(true);
    expect(config.missing).toBeUndefined();
    expect(config.list[0]).toBeNull();
    expect({ ...config.list }).toEqual({ 0: null, 1: 1 });
  });

  it("object property with negative number", async () => {
    const mod = parseModule(
      `export default { zIndex: -1, offset: { x: -0.5 }, list: [1, -2] }`,
    );
    const config = mod.exports.default;

    expect(config.zIndex).toBe(-1);
    expect([...config.list]).toEqual([1, -2]);
    expect(JSON.stringify(config)).toBe(
      `{"zIndex":-1,"offset":{"x":-0.5},"list":[1,-2]}`,
    );

    config.zIndex -= 1;

    expect(await generate(mod)).toMatchInlineSnapshot(
      `"export default { zIndex: -2, offset: { x: -0.5 }, list: [1, -2] };"`,
    );

    // Custom ESTree parser emits Literal instead of NumericLiteral
    const estreeMod = parseModule(
      `export default { zIndex: -1, invalid: -"1" }`,
      {
        parser: {
          parse: (src: string) => babelParse(src, {
            sourceType: "module",
            tokens: true,
            plugins: ["estree"],
          }),
        },
      },
    );
    expect(estreeMod.exports.default.zIndex).toBe(-1);
    expect(() => estreeMod.exports.default.invalid).toThrow(
      `Casting "UnaryExpression" is not supported`,
    );

    // Non-numeric unary expressions still throw
    const nonNumeric = parseModule(`export default { a: -foo, b: !true }`);
    expect(() => nonNumeric.exports.default.a).toThrow(
      `Casting "UnaryExpression" is not supported`,
    );
    expect(() => nonNumeric.exports.default.b).toThrow(
      `Casting "UnaryExpression" is not supported`,
    );
  });

  it("proxified array should be an array", async () => {
    const mod = parseModule(`export default { myArray: [1, "a"] }`);

    const myArray = mod.exports.default.myArray;
    expect(Array.isArray(myArray)).toBe(true);

    myArray.push(true);

    expect(await generate(mod)).toMatchInlineSnapshot(
      `"export default { myArray: [1, "a", true] };"`,
    );
  });

  it("object destructuring", () => {
    const mod = parseModule(
      `
export default {
  foo: {
    a: 1,
    ...bar
  }
}
    `.trim(),
    );

    // Destructuring should now work and only copy own properties
    const newObj = { ...mod.exports.default.foo };
    expect(newObj).toEqual({ a: 1 });
  });
  it("object introspection with Object.keys and in operator", () => {
    const mod = parseModule(`export default { a: 1, b: 'foo' }`);
    const proxy = mod.exports.default;

    expect(Object.keys(proxy)).toEqual(["a", "b"]);
    expect("a" in proxy).toBe(true);
    expect("c" in proxy).toBe(false);
  });

  it("expands a shorthand property when its value is replaced", () => {
    const mod = parseModule(`export default defineConfig({ modules, ssr: true })`);

    mod.exports.default.$args[0].modules = ["@nuxt/ui"];

    expect(generateCode(mod).code).toBe(
      `export default defineConfig({ modules: ["@nuxt/ui"], ssr: true })`,
    );
  });

  it("preserves inner comment when adding a property to an empty object", async () => {
    const mod = parseModule(
      `
export default {
  /* inner comment */
}
    `.trim(),
    );

    mod.exports.default.foo = 1;

    expect(await generate(mod)).toMatchInlineSnapshot(`
      "export default {
        /* inner comment */
        foo: 1,
      };"
    `);
  });

  it("preserves inner line comment when adding a property to an empty object", async () => {
    const mod = parseModule(
      `
export default {
  // inner comment
}
    `.trim(),
    );

    mod.exports.default.foo = 1;

    expect(await generate(mod)).toContain("// inner comment");
  });

  it("keeps empty-string keys", async () => {
    const mod = parseModule(`export default { "": 1, regular: 2, nested: { "": 3 } }`);
    const proxy = mod.exports.default;

    expect(proxy[""]).toBe(1);
    expect(Object.keys(proxy)).toEqual(["", "regular", "nested"]);
    expect("" in proxy).toBe(true);
    expect(Object.getOwnPropertyDescriptor(proxy, "")?.enumerable).toBe(true);
    expect(JSON.stringify(proxy)).toBe(`{"":1,"regular":2,"nested":{"":3}}`);
    expect({ ...proxy.nested }).toEqual({ "": 3 });

    proxy[""] = 4;
    expect(await generate(mod)).toMatchInlineSnapshot(`"export default { "": 4, regular: 2, nested: { "": 3 } };"`);

    delete proxy[""];
    expect("" in proxy).toBe(false);
    expect(Object.keys(proxy)).toEqual(["regular", "nested"]);
  });

  it("does not treat computed identifier keys as static keys", async () => {
    const mod = parseModule(
      `
const key = "other";
export default {
  [key]: 1,
  key: 2,
}
    `.trim(),
    );
    const proxy = mod.exports.default;

    expect(proxy.key).toBe(2);
    expect(Object.keys(proxy)).toEqual(["key"]);

    proxy.key = 3;

    expect(await generate(mod)).toMatchInlineSnapshot(`
      "const key = "other";
      export default {
        [key]: 1,
        key: 3,
      };"
    `);
  });

  it("object property with BigInt literal", () => {
    const mod = parseModule<{
      default: {
        dec: bigint;
        hex: bigint;
        bin: bigint;
        oct: bigint;
        sep: bigint;
        large: bigint;
        list: bigint[];
      };
    }>(
      `export default { dec: 123n, hex: 0xffn, bin: 0b1010n, oct: 0o77n, sep: 1_000_000n, large: 9007199254740993n, list: [0n, 42n] }`,
    );
    const config = mod.exports.default;

    expect(config.dec).toBe(123n);
    expect(config.hex).toBe(255n);
    expect(config.bin).toBe(10n);
    expect(config.oct).toBe(63n);
    expect(config.sep).toBe(1_000_000n);
    expect(config.large).toBe(9007199254740993n);
    expect(config.list[0]).toBe(0n);
    expect(config.list[1]).toBe(42n);
    expect(parseExpression<bigint>("123n")).toBe(123n);
  });

  it("writes and round-trips BigInt literals", () => {
    const mod = parseModule<{
      default: { a: bigint; large: bigint; neg: bigint };
    }>(`export default { a: 1n }`);

    mod.exports.default.a = 456n;
    mod.exports.default.large = 9007199254740993n;
    mod.exports.default.neg = -42n;

    expect(mod.exports.default.a).toBe(456n);
    expect(mod.exports.default.large).toBe(9007199254740993n);
    expect(mod.exports.default.neg).toBe(-42n);

    const code = generateCode(mod).code;
    expect(code).toContain("a: 456n");
    expect(code).toContain("large: 9007199254740993n");
    expect(code).toContain("neg: -42n");

    const reparsed = parseModule<{
      default: { a: bigint; large: bigint; neg: bigint };
    }>(code);
    expect(reparsed.exports.default.a).toBe(456n);
    expect(reparsed.exports.default.large).toBe(9007199254740993n);
    expect(reparsed.exports.default.neg).toBe(-42n);
  });

  it("supports keys named like inherited object members", async () => {
    const mod = parseModule(
      `export default { "toString": 1, valueOf: null, foo: 2 }`,
    );
    const config = mod.exports.default;

    expect(config.toString).toBe(1);
    expect(config.valueOf).toBe(null);

    config.toString = 3;
    config.constructor = "added";
    (mod.exports as any).hasOwnProperty = 4;

    expect(config.toString).toBe(3);
    expect(config.constructor).toBe("added");
    expect(await generate(mod)).toMatchInlineSnapshot(`
      "export default {
        toString: 3,
        valueOf: null,
        foo: 2,
        constructor: "added",
      };
      export const hasOwnProperty = 4;"
    `);
  });

  it("reads undefined from keys named like inherited object members", () => {
    const mod = parseModule(`export default { valueOf: undefined }`);
    const config = mod.exports.default;
    expect(config.valueOf).toBe(undefined);

    config.toString = undefined;
    (mod.exports as any).constructor = undefined;
    expect(config.toString).toBe(undefined);
    expect((mod.exports as any).constructor).toBe(undefined);

    delete config.toString;
    expect(typeof config.toString).toBe("function");
  });

  it("can still be converted to a string", () => {
    const mod = parseModule(`export default { foo: 1 }`);
    expect(`${mod.exports.default}`).toBe("[object Object]");
  });
});
