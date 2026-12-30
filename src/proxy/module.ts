import type { ParsedFileNode } from "../types";
import type { ProxifiedModule } from "./types";
import { generateCode } from "../code";
import { MagicastError } from "../error";
import { createProxy } from "./_utils";
import { createExportsProxy } from "./exports";
import { createImportsProxy } from "./imports";
import { getReexports } from "./reexports";

export function proxifyModule<T extends object>(
  ast: ParsedFileNode,
  code: string,
): ProxifiedModule<T> {
  const root = ast.program;
  if (root.type !== "Program") {
    throw new MagicastError(`Cannot proxify ${ast.type} as module`);
  }

  const util = {
    $code: code,
    $type: "module",
    get $reexports() {
      return getReexports(root);
    },
  } as ProxifiedModule<T>;

  const mod = createProxy(root, util, {
    ownKeys() {
      return ["imports", "exports", "generate"];
    },
  }) as ProxifiedModule<T>;

  util.exports = createExportsProxy(root, mod) as any;
  util.imports = createImportsProxy(root, mod) as any;
  util.generate = options => generateCode(mod, options);

  return mod;
}
