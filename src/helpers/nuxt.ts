import type { ProxifiedModule } from "../proxy/types";
import { getDefaultExportOptions } from "./config";
import { deepMergeObject } from "./deep-merge";

export function addNuxtModule(
  magicast: ProxifiedModule<any>,
  name: string,
  optionsKey?: string,
  options?: any,
) {
  const config = getDefaultExportOptions(magicast);

  config.modules ||= [];
  if (!config.modules.some((item: any) => isModuleEntry(item, name))) {
    config.modules.push(name);
  }

  if (optionsKey) {
    config[optionsKey] ||= {};
    deepMergeObject(config[optionsKey], options);
  }
}

/**
 * Match both forms of a Nuxt module entry: `"name"` and `["name", options]`.
 */
function isModuleEntry(item: any, name: string): boolean {
  if (Array.isArray(item)) {
    // Read the AST directly, as proxifying an unsupported expression throws
    return (item as any).$ast.elements[0]?.value === name;
  }
  return item === name;
}
