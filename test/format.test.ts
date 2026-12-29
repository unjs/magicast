import type { CodeFormatOptions } from "magicast";
import { promises as fsp } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { detectCodeFormat, generateCode, loadFile, parseModule, writeFile } from "magicast";
import { addVitePlugin } from "magicast/helpers";
import { describe, expect, it } from "vitest";

describe("format", () => {
  const cases: Array<{
    name: string;
    code: string;
    todo?: boolean;
    format: CodeFormatOptions;
  }> = [
    {
      name: "single quote",
      code: "console.log('hello')",
      format: { quote: "single" },
    },
    {
      name: "double quote",
      code: "console.log(\"hello\")",
      format: { quote: "double" },
    },
    {
      name: "indent 2",
      code: "// hello;  if (test)\n    {console.log(\"hello\")\n  }    ",
      format: { tabWidth: 2, useTabs: false },
    },
    {
      name: "indent 2 + tabs",
      code: "// hello;\tif (test)\n\t\t{console.log(\"hello\")\n\t}    ",
      format: { tabWidth: 1, useTabs: true },
    },
    {
      name: "parans",
      code: "const test = (a) => a + 1",
      format: { arrowParensAlways: true },
    },
    {
      name: "no parans",
      code: "const test = a => a + 1",
      format: { arrowParensAlways: false },
    },
    {
      name: "semi",
      code: "console.log('hello');",
      format: { useSemi: true },
    },
    {
      name: "no semi",
      code: "console.log('hello')",
      format: { useSemi: false },
    },
    {
      name: "trailing comma (multi line)",
      code: "console.log(['hello',\n'world',\n])",
      format: { trailingComma: true },
    },
    {
      name: "trailing comma (single line)",
      code: "console.log(['hello', 'world',])",
      format: { trailingComma: true },
    },
  ];

  for (const testCase of cases) {
    (testCase.todo ? it.todo : it)(testCase.name, () => {
      const detectedFormat = detectCodeFormat(testCase.code);
      expect(detectedFormat).toMatchObject(testCase.format);
    });
  }

  it("omits undetected options instead of returning them as undefined", () => {
    // recast resolves its defaults with `hasOwnProperty`, so an own key holding
    // `undefined` shadows the default instead of falling back to it.
    const detectedFormat = detectCodeFormat("console.log('hello')");
    expect(Object.keys(detectedFormat)).not.toContain("objectCurlySpacing");
    expect(Object.keys(detectedFormat)).not.toContain("arrayBracketSpacing");
  });

  it("keeps object curly spacing when generating code", () => {
    const mod = parseModule("import { defineConfig } from 'vite'\n");
    mod.imports.$add({ from: "vite-plugin-pwa", imported: "VitePWA" });
    expect(generateCode(mod).code).toContain(
      "import { VitePWA } from 'vite-plugin-pwa'",
    );
  });

  it("respects useSemi when printing generated imports", () => {
    const mod = parseModule("export default {}\n");
    mod.imports.$append({ from: "foo", imported: "foo" });

    const code = generateCode(mod, {
      format: { useSemi: false },
    }).code;
    expect(code).toContain("import { foo } from \"foo\"");
    expect(code).not.toContain("import { foo } from \"foo\";");
    expect(
      generateCode(mod, {
        format: { useSemi: true },
      }).code,
    ).toContain("import { foo } from \"foo\";");
  });

  it("auto-detects useSemi for multi-line config files on generated imports", () => {
    const withSemi = parseModule(
      "import { defineConfig } from \"vite\";\n\nexport default {\n  foo: 1,\n  bar: 2,\n};\n",
    );
    withSemi.imports.$append({ from: "pkg", imported: "bar" });
    expect(detectCodeFormat(withSemi.$code).useSemi).toBe(true);
    expect(generateCode(withSemi).code).toContain("import { bar } from \"pkg\";");

    const withoutSemi = parseModule(
      "import { defineConfig } from \"vite\"\n\nexport default {\n  foo: 1,\n  bar: 2,\n}\n",
    );
    withoutSemi.imports.$append({ from: "pkg", imported: "bar" });
    expect(detectCodeFormat(withoutSemi.$code).useSemi).toBe(false);
    const noSemiCode = generateCode(withoutSemi).code;
    expect(noSemiCode).toContain("import { bar } from \"pkg\"");
    expect(noSemiCode).not.toContain("import { bar } from \"pkg\";");
  });

  it("keeps a separator when regenerating an originally same-line import with useSemi: false", () => {
    const onlyImport = parseModule("import { a } from 'x'; export default {}\n");
    onlyImport.imports.$append({ from: "x", imported: "b" });

    const onlyImportCode = generateCode(onlyImport, {
      format: { useSemi: false },
    }).code;
    expect(onlyImportCode).toBe("import { a, b } from 'x'; export default {}");
    expect(parseModule(onlyImportCode).imports.b.from).toBe("x");

    const withBodyChange = parseModule("import { a } from 'x'; export default {}\n");
    withBodyChange.imports.$append({ from: "x", imported: "b" });
    withBodyChange.exports.extra = true;

    const withBodyCode = generateCode(withBodyChange, {
      format: { useSemi: false },
    }).code;
    const reparsed = parseModule(withBodyCode);
    expect(reparsed.imports.b.from).toBe("x");
    expect(reparsed.exports.extra).toBe(true);
  });

  it("respects an explicit objectCurlySpacing override", () => {
    const mod = parseModule("import { defineConfig } from 'vite'\n");
    mod.imports.$add({ from: "vite-plugin-pwa", imported: "VitePWA" });
    expect(
      generateCode(mod, {
        format: { objectCurlySpacing: false },
      }).code,
    ).toContain("import {VitePWA} from 'vite-plugin-pwa'");
  });

  it("keeps detected values when a user option is undefined", () => {
    // `undefined` means "not specified" for detection, so it must not overwrite
    // the detected value nor become an own key shadowing recast's default.
    const code = "console.log('hello')";
    const detectedFormat = detectCodeFormat(code, {
      quote: undefined,
      useTabs: undefined,
    });
    expect(detectedFormat.quote).toBe(detectCodeFormat(code).quote);
    expect(detectedFormat.quote).toBe("single");
    expect(detectedFormat.useTabs).toBe(false);
  });

  it("preserves detected code format in writeFile", async () => {
    const dir = await fsp.mkdtemp(join(tmpdir(), "magicast-format-"));
    const file = join(dir, "config.js");
    try {
      await fsp.writeFile(
        file,
        "import { defineConfig } from 'vite'\n\nexport default defineConfig({\n\tfoo: ['a'],\n})\n",
      );
      const mod = await loadFile(file);
      mod.imports.$append({ from: "pkg", imported: "bar" });
      mod.exports.default.$args[0].foo.push("b");

      await writeFile(mod, file);
      const written = await fsp.readFile(file, "utf8");

      expect(written).toBe(generateCode(mod).code);
      expect(written).toContain("import { bar } from 'pkg'\n");
      expect(written).toContain("\tfoo: ['a', 'b'],");
    }
    finally {
      await fsp.rm(dir, { recursive: true, force: true });
    }
  });

  it("keeps the detected format when an option is undefined", () => {
    const mod = parseModule("export default {\n  foo: ['a'],\n}\n");
    mod.exports.default.foo.push("b");

    expect(generateCode(mod, { quote: undefined }).code).toContain("['a', 'b']");
    expect(generateCode(mod, { quote: "double" }).code).toContain("['a', \"b\"]");
  });

  it("respects format options for a bare AST", () => {
    const mod = parseModule("export default {}");
    mod.exports.default.foo = "a";

    expect(generateCode(mod.$ast).code).toContain("foo: \"a\"");
    expect(
      generateCode(mod.$ast, {
        format: { quote: "single" },
      }).code,
    ).toContain("foo: 'a'");
  });

  it("respects format options in writeFile", async () => {
    const dir = await fsp.mkdtemp(join(tmpdir(), "magicast-format-"));
    const file = join(dir, "config.js");
    try {
      await fsp.writeFile(file, "export default {\n  foo: ['a'],\n}\n");
      const mod = await loadFile(file);
      mod.exports.default.foo.push("b");

      await writeFile(mod, file, {
        format: { quote: "double" },
      });
      const written = await fsp.readFile(file, "utf8");

      expect(written).toContain("['a', \"b\"]");

      await writeFile(mod, file, { quote: "double" });
      expect(await fsp.readFile(file, "utf8")).toBe(written);
    }
    finally {
      await fsp.rm(dir, { recursive: true, force: true });
    }
  });
});

it.each([undefined, 4])("preserves tab indentation with tabWidth %s", (tabWidth) => {
  const mod = parseModule(
    "import { defineConfig } from 'vite'\n\nexport default defineConfig({\n\tplugins: []\n})\n",
    tabWidth === undefined
      ? undefined
      : { tabWidth },
  );
  addVitePlugin(mod, {
    from: "@vitejs/plugin-vue",
    constructor: "vue",
    options: { owo: true },
  });
  const code = generateCode(mod, {
    format: { tabWidth },
  }).code;
  expect(code).toContain("\n\tplugins: [vue({\n\t\towo: true\n\t})]");
});

describe("multi-line template literals", () => {
  // The text after a newline in a template literal is part of the string's
  // value, so it must not be reindented along with the code around it.
  it.each([
    ["an object that starts on one line", "export default { banner: `a\nb` }\n"],
    ["unindented properties", "export default {\nbanner: `a\n  b\n`,\n}\n"],
    ["an array", "export default { list: [`a\nb`] }\n"],
    ["a function body", "export default { banner() {\n  return `a\nb`\n} }\n"],
    ["a tagged template", "export default { banner: css`a\n  b\nc` }\n"],
    ["a function call", "export default defineConfig({ banner: `a\nb` })\n"],
  ])("keeps the text when adding a property to %s", (_, code) => {
    const template = code.match(/`[^`]*`/)![0];
    const mod = parseModule(code);
    const config = mod.exports.default.$type === "function-call"
      ? mod.exports.default.$args[0]
      : mod.exports.default;
    config.extra = true;

    const generated = generateCode(mod).code;
    expect(generated).toContain("extra: true");
    expect(generated).toContain(template);
  });

  it("still reindents the code after a template literal", () => {
    const mod = parseModule("export default { banner: `a\nb`, nested: {\n  foo: 1\n} }\n");
    mod.exports.default.extra = true;

    expect(generateCode(mod).code).toMatchInlineSnapshot(`
      "export default {
        banner: \`a
      b\`,

        nested: {
          foo: 1
        },

        extra: true
      };"
    `);
  });
});
