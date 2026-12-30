import type { Identifier, Program, StringLiteral } from "@babel/types";
import type { ReexportItem } from "./types";

function getName(name: Identifier | StringLiteral) {
  return name.type === "Identifier"
    ? name.name
    : name.value;
}

export function getReexports(root: Program): readonly ReexportItem[] {
  const items: ReexportItem[] = [];
  for (const node of root.body) {
    if (node.type === "ExportAllDeclaration") {
      // ESTree puts the namespace alias on the export-all declaration.
      const { exported } = node as typeof node & { exported?: Identifier | StringLiteral | null };
      items.push({
        from: node.source.value,
        imported: "*",
        exported: exported
          ? getName(exported)
          : "*",
      });
    }
    else if (node.type === "ExportNamedDeclaration" && node.source) {
      for (const spec of node.specifiers) {
        const imported = spec.type === "ExportSpecifier"
          ? getName(spec.local)
          : spec.type === "ExportNamespaceSpecifier"
            ? "*"
            : "default";
        items.push({
          from: node.source.value,
          imported,
          exported: getName(spec.exported),
        });
      }
    }
  }
  return items;
}
