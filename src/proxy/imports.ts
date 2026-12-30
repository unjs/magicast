import type {
  ImportDeclaration,
  ImportDefaultSpecifier,
  ImportNamespaceSpecifier,
  ImportSpecifier,
  Program,
} from "@babel/types";
import type {
  ImportItemInput,
  ProxifiedImportItem,
  ProxifiedImportsMap,
  ProxifiedModule,
} from "./types";
import * as recast from "recast";
import { MagicastError } from "../error";
import { createProxy } from "./_utils";

const b = recast.types.builders;
const _importProxyCache = new WeakMap<any, ProxifiedImportItem>();

// Whether `specifier` can be added to `declaration` while keeping the import valid
function canMergeSpecifier(
  declaration: ImportDeclaration,
  specifier: { type: string },
  importKind: ImportDeclaration["importKind"] = "value",
): boolean {
  // Do not merge into side-effect imports (`import "a"`)
  if (declaration.specifiers.length === 0) {
    return false;
  }
  // `import type { A } from "a"` can only hold type imports, and the reverse
  if ((declaration.importKind ?? "value") !== importKind) {
    return false;
  }
  // `import * as a from "a"` cannot be combined with other specifiers
  if (
    specifier.type === "ImportNamespaceSpecifier"
    || declaration.specifiers.some(s => s.type === "ImportNamespaceSpecifier")
  ) {
    return false;
  }
  // `import type A, { B } from "a"` is invalid (TS1363)
  if (
    importKind === "type"
    && declaration.specifiers.some(
      s => (s.type === "ImportDefaultSpecifier")
        !== (specifier.type === "ImportDefaultSpecifier"),
    )
  ) {
    return false;
  }
  // An import declaration can only have one default specifier
  if (specifier.type === "ImportDefaultSpecifier") {
    return !declaration.specifiers.some(
      s => s.type === "ImportDefaultSpecifier",
    );
  }
  return true;
}

function addSpecifier(
  declaration: ImportDeclaration,
  specifier: { type: string },
): void {
  // A default specifier must precede named specifiers in the AST
  if (specifier.type === "ImportDefaultSpecifier") {
    declaration.specifiers.unshift(specifier as any);
  }
  else {
    declaration.specifiers.push(specifier as any);
  }
}

export function createImportProxy(
  node: ImportDeclaration,
  specifier:
    ImportSpecifier | ImportNamespaceSpecifier | ImportDefaultSpecifier,
  root: Program,
): ProxifiedImportItem {
  if (_importProxyCache.has(specifier)) {
    return _importProxyCache.get(specifier)!;
  }
  const proxy = createProxy(
    specifier,
    {
      get $declaration() {
        return node;
      },
      get imported() {
        if (specifier.type === "ImportDefaultSpecifier") {
          return "default";
        }
        if (specifier.type === "ImportNamespaceSpecifier") {
          return "*";
        }
        if (specifier.imported.type === "Identifier") {
          return specifier.imported.name;
        }
        return specifier.imported.value;
      },
      set imported(value) {
        if (specifier.type !== "ImportSpecifier") {
          throw new MagicastError(
            "Changing import name is not yet implemented",
          );
        }
        if (specifier.imported.type === "Identifier") {
          specifier.imported.name = value;
        }
        else {
          specifier.imported.value = value;
        }
      },
      get local() {
        return specifier.local.name;
      },
      set local(value) {
        specifier.local.name = value;
      },
      get from() {
        return node.source.value;
      },
      set from(value) {
        if (value === node.source.value) {
          return;
        }

        const importKind = node.importKind ?? "value";
        const declaration = root.body.find(
          i =>
            i.type === "ImportDeclaration"
            && i.source.value === value
            && canMergeSpecifier(i, specifier, importKind),
        ) as ImportDeclaration | undefined;
        if (!declaration && node.specifiers.length === 1) {
          // Keep the original declaration so recast can preserve its formatting.
          node.source.value = value;
          return;
        }

        node.specifiers = node.specifiers.filter(s => s !== specifier);
        if (node.specifiers.length === 0) {
          root.body = root.body.filter(s => s !== node);
        }

        if (declaration) {
          // TODO: insert after the last import maybe?
          addSpecifier(declaration, specifier);
          node = declaration;
        }
        else {
          const newDeclaration = b.importDeclaration(
            [specifier as any],
            b.stringLiteral(value),
            importKind,
          );
          root.body.unshift(newDeclaration as any);
          node = newDeclaration as any;
        }
      },
      toJSON() {
        return {
          imported: this.imported,
          local: this.local,
          from: this.from,
        };
      },
    },
    {
      ownKeys() {
        return ["imported", "local", "from", "toJSON"];
      },
    },
  ) as ProxifiedImportItem;
  _importProxyCache.set(specifier, proxy);
  return proxy;
}

export function createImportsProxy(
  root: Program,
  _mod: ProxifiedModule,
): ProxifiedImportsMap {
  // TODO: cache
  const getAllImports = () => {
    const imports: ReturnType<typeof createImportProxy>[] = [];
    for (const n of root.body) {
      if (n.type === "ImportDeclaration") {
        for (const specifier of n.specifiers) {
          imports.push(createImportProxy(n, specifier, root));
        }
      }
    }
    return imports;
  };

  const getImportDeclarations = () =>
    root.body.filter(
      (n): n is ImportDeclaration => n.type === "ImportDeclaration",
    );

  const insertImportDeclaration = (
    declaration: ImportDeclaration,
    order: "prepend" | "append",
    declarations?: ImportDeclaration[],
  ) => {
    if (order === "prepend") {
      root.body.unshift(declaration);
      return;
    }
    const lastImport = (declarations ?? getImportDeclarations()).at(-1);
    if (!lastImport) {
      root.body.unshift(declaration);
    }
    else {
      // Append after the last import declaration, including side-effect
      // imports (`import "a"`), which have no specifiers to anchor on.
      root.body.splice(root.body.indexOf(lastImport) + 1, 0, declaration);
    }
  };

  // Add a side-effect import (`import "from"`), e.g. for CSS files.
  // No-op when the module is already imported for its side effects:
  // an existing side-effect import, or any value import from the same
  // source, already evaluates it. Type-only imports do not.
  const addSideEffectImport = (from: string, order: "prepend" | "append") => {
    const declarations = getImportDeclarations();
    const alreadyImported = declarations.some(
      d =>
        d.source.value === from
        && (d.importKind ?? "value") !== "type"
        && (
          d.specifiers.length === 0
          || d.specifiers.some(
            s => s.type !== "ImportSpecifier" || (s.importKind ?? "value") !== "type",
          )
        ),
    );
    if (alreadyImported) {
      return true;
    }
    insertImportDeclaration(
      b.importDeclaration([], b.stringLiteral(from)) as any,
      order,
      declarations,
    );
    return true;
  };

  const updateImport = (
    key: string | undefined,
    value: ImportItemInput,
    order: "prepend" | "append",
  ) => {
    if (!value.imported) {
      if (key !== undefined || value.local !== undefined) {
        throw new MagicastError(
          "Side-effect imports cannot have a local binding; omit `local` or use `$prepend`/`$append`",
        );
      }
      return addSideEffectImport(value.from, order);
    }
    const imports = getAllImports();
    const item = imports.find(i => i.local === key);
    const local = value.local || key || value.imported;
    if (item) {
      const isTypeOnly = item.$declaration.importKind === "type";
      if (
        !isTypeOnly
        && item.imported === value.imported
        && item.local === local
        && item.from === value.from
      ) {
        return true;
      }
      item.imported = value.imported;
      item.local = local;
      item.from = value.from;
      return true;
    }

    const specifier
      = value.imported === "default"
        ? b.importDefaultSpecifier(b.identifier(local))
        : value.imported === "*"
          ? b.importNamespaceSpecifier(b.identifier(local))
          : b.importSpecifier(
              b.identifier(value.imported),
              b.identifier(local),
            );

    const declaration = imports.find(
      i =>
        i.from === value.from && canMergeSpecifier(i.$declaration, specifier),
    )?.$declaration;
    if (declaration) {
      addSpecifier(declaration, specifier);
    }
    else {
      insertImportDeclaration(
        b.importDeclaration([specifier], b.stringLiteral(value.from)) as any,
        order,
      );
    }
    return true;
  };

  const removeImport = (key: string) => {
    const item = getAllImports().find(i => i.local === key);
    if (!item) {
      return false;
    }
    const node = item.$declaration;
    const specifier = item.$ast;
    node.specifiers = node.specifiers.filter(s => s !== specifier);
    if (node.specifiers.length === 0) {
      root.body = root.body.filter(n => n !== node);
    }
    return true;
  };

  const proxy = createProxy(
    root,
    {
      $type: "imports",
      $add(item: ImportItemInput) {
        updateImport(item.local || item.imported || undefined, item, "prepend");
      },
      $prepend(item: ImportItemInput) {
        updateImport(item.local || item.imported || undefined, item, "prepend");
      },
      $append(item: ImportItemInput) {
        updateImport(item.local || item.imported || undefined, item, "append");
      },
      get $items() {
        return getAllImports();
      },
      toJSON() {
        return getAllImports().reduce((acc, i) => {
          acc[i.local] = i;
          return acc;
        }, {} as any);
      },
    },
    {
      get(_, prop) {
        return getAllImports().find(i => i.local === prop);
      },
      set(_, prop, value) {
        return updateImport(prop as string, value, "prepend");
      },
      deleteProperty(_, prop) {
        return removeImport(prop as string);
      },
      ownKeys() {
        return getAllImports().map(i => i.local);
      },
      has(_, prop) {
        return getAllImports().some(i => i.local === prop);
      },
    },
  ) as any as ProxifiedImportsMap;

  return proxy;
}
