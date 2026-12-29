import { promises as fsp } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { loadFile, parseModule, writeFile } from "../src";

describe("code", () => {
  it("should load and parse a file", async () => {
    const stub = await loadFile("./test/stubs/config.ts");

    expect(stub).toBeDefined();
    expect(stub.$type).toBe("module");
    expect(stub.$ast).toBeDefined();

    expect(stub.$code).toMatchInlineSnapshot(`
      "export default {
        foo: ["a"],
      };
      "
    `);

    const mod = parseModule(
      `
    export default {
      foo: ["a"],
    };
    `,
      { sourceFileName: "./test/stubs/config.ts" },
    );

    expect(stub.exports).toEqual(mod.exports);
  });

  it("should write file from a module", async () => {
    const mod = parseModule(
      `
    export default {
      foo: ["a"],
    };
    `,
      { sourceFileName: "./test/stubs/config.ts" },
    );

    const dir = await fsp.mkdtemp(join(tmpdir(), "magicast-code-"));
    const file = join(dir, "config2.ts");
    try {
      await writeFile(mod, file);

      const stub = await fsp.readFile(file, "utf8");

      expect(stub).toMatchInlineSnapshot(`
        "export default {
          foo: ["a"],
        };"
      `);
    }
    finally {
      await fsp.rm(dir, { recursive: true, force: true });
    }
  });
});
