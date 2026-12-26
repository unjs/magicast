import type { Options as ParseOptions } from "recast";
import type { ASTNode, GenerateOptions, ProxifiedModule } from "./types";
import { promises as fsp } from "node:fs";
import { generateCode, parseModule } from "./code";

export async function loadFile<Exports extends object = any>(
  filename: string,
  options: ParseOptions = {},
): Promise<ProxifiedModule<Exports>> {
  const contents = await fsp.readFile(filename, "utf8");
  options.sourceFileName = options.sourceFileName ?? filename;
  return parseModule(contents, options);
}

export async function writeFile(
  node: { $ast: ASTNode } | ASTNode | ProxifiedModule<any>,
  filename: string,
  options?: GenerateOptions,
): Promise<void> {
  const { code, map } = generateCode(node, options);
  await fsp.writeFile(filename as string, code);
  if (map) {
    await fsp.writeFile(`${filename}.map`, map);
  }
}
