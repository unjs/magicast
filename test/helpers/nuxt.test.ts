import { parseModule } from "magicast";
import { addNuxtModule } from "magicast/helpers";
import { describe, expect, it } from "vitest";
import { generate } from "../_utils";

describe("helpers > nuxt", () => {
  it("add module", async () => {
    const code = `export default defineNuxtConfig({})`;
    const mod = parseModule(code);

    addNuxtModule(mod, "@vueuse/nuxt", "vueuse", { hello: "world" });
    addNuxtModule(mod, "@unocss/nuxt", "unocss", { another: "config" });

    expect(await generate(mod)).toMatchInlineSnapshot(`
      "export default defineNuxtConfig({
        modules: ["@vueuse/nuxt", "@unocss/nuxt"],

        vueuse: {
          hello: "world",
        },

        unocss: {
          another: "config",
        },
      });"
    `);
  });

  it("add module, keep format", () => {
    const code = `export default defineNuxtConfig({
      modules: [
        'foo',
      ]
    })`;

    const mod = parseModule(code);
    addNuxtModule(mod, "@vueuse/nuxt", "vueuse", { hello: "world" });
    addNuxtModule(mod, "@unocss/nuxt", "unocss", { another: "config" });

    expect(mod.generate().code).toMatchInlineSnapshot(`
      "export default defineNuxtConfig({
        modules: [
          'foo',
          '@vueuse/nuxt',
          '@unocss/nuxt'
        ],

        vueuse: {
          hello: 'world'
        },

        unocss: {
          another: 'config'
        }
      })"
    `);
  });

  it("does not add a module already registered as a tuple", async () => {
    const mod = parseModule(`export default defineNuxtConfig({
  modules: [["@vueuse/nuxt", { hello: "world" }]],
})`);
    const config = mod.exports.default.$args[0];

    addNuxtModule(mod, "@vueuse/nuxt");
    expect(config.modules).toHaveLength(1);

    // Options are still merged when the module is already listed
    addNuxtModule(mod, "@vueuse/nuxt", "vueuse", { foo: "bar" });
    expect(config.modules).toHaveLength(1);
    expect(config.vueuse.foo).toBe("bar");

    // A different module is still added, and only once
    addNuxtModule(mod, "@unocss/nuxt");
    addNuxtModule(mod, "@unocss/nuxt");

    expect(await generate(mod)).toMatchInlineSnapshot(`
      "export default defineNuxtConfig({
        modules: [["@vueuse/nuxt", { hello: "world" }], "@unocss/nuxt"],

        vueuse: {
          foo: "bar",
        },
      });"
    `);
  });
});
