import type { ParsedFileNode } from "../types";
import type { ProxifiedModule } from "./types";
import { parse } from "recast";
import { getBabelParser } from "../babel";
import { generateCode } from "../code";
import { MagicastError } from "../error";
import { createProxy } from "./_utils";
import { createExportsProxy } from "./exports";
import { createImportsProxy } from "./imports";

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
  } as ProxifiedModule<T>;

  const mod = createProxy(root, util, {
    ownKeys() {
      return ["imports", "exports", "generate"];
    },
  }) as ProxifiedModule<T>;

  util.exports = createExportsProxy(root, mod) as any;
  util.imports = createImportsProxy(root, mod) as any;
  util.generate = options => generateCode(mod, options);
  util.$prepend = (code) => {
    const statements = parseStatements(code);
    separateStatements(statements, root.body);
    root.body.unshift(...statements);
  };
  util.$append = (code) => {
    const statements = parseStatements(code);
    separateStatements(root.body, statements);
    root.body.push(...statements);
  };

  return mod;
}

function parseStatements(code: string) {
  const fragment: ParsedFileNode = parse(code, {
    parser: getBabelParser(),
  });
  if (fragment.program.interpreter || fragment.program.directives.length) {
    throw new MagicastError("Expected statements, not a shebang or directive");
  }
  if (!fragment.program.body.length && code.trim()) {
    throw new MagicastError("Expected a statement, received only comments");
  }
  // The fragment's leading and trailing whitespace belongs to another file.
  // Let Recast separate the new statements from their new neighbours.
  for (const statement of fragment.program.body) {
    statement.loc = null;
  }
  return fragment.program.body;
}

type Body = ParsedFileNode["program"]["body"];

function separateStatements(left: Body, right: Body) {
  // Reusing the original text of a semicolon-free statement can turn
  // fn() followed by [1] into a single member expression.
  let last: Body[number] | undefined = left.findLast(node => node.type !== "EmptyStatement");
  const first = right.find(node => node.type !== "EmptyStatement");
  if (!last || first?.type !== "ExpressionStatement") {
    return;
  }
  // An unbraced clause may itself end with a reusable expression.
  while (true) {
    switch (last.type) {
      case "IfStatement":
        last = last.alternate ?? last.consequent;
        break;
      case "ForStatement":
      case "ForInStatement":
      case "ForOfStatement":
      case "WhileStatement":
      case "WithStatement":
      case "LabeledStatement":
        last = last.body;
        break;
      case "BlockStatement":
      case "EmptyStatement":
        // In an empty control body, the semicolon is the body itself.
        return;
      default:
        if ("original" in last) {
          last.original = null;
        }
        return;
    }
  }
}
