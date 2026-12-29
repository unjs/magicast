import type { ASTNode } from "../types";
import type { ProxifiedFunctionCall, ProxifiedModule } from "./types";
import { MagicastError } from "../error";
import { createProxy, literalToAst } from "./_utils";
import { proxifyArrayElements } from "./array";

function isSameLiteral(node: ASTNode, value: any): boolean {
  if (node.type === "NullLiteral") {
    return value === null;
  }
  if (node.type === "Identifier" && node.name === "undefined") {
    return value === undefined;
  }
  return node.type !== "BigIntLiteral" && "value" in node && node.value === value;
}

/**
 * Converts a value to an argument. The node of an argument that is kept is used
 * again, with its comments and type assertions.
 */
function toArgument(value: any, index: number, previous: ASTNode[]): ASTNode {
  const ast = literalToAst(value);
  const same = previous.find(node => node && unwrapTypes(node) === ast);
  if (same) {
    return same;
  }
  const current = previous[index] && unwrapTypes(previous[index]);
  if (current && isSameLiteral(current, value)) {
    return previous[index];
  }
  return ast;
}

function unwrapTypes(node: ASTNode): ASTNode {
  while (node.type === "TSAsExpression" || node.type === "TSSatisfiesExpression") {
    node = node.expression as ASTNode;
  }
  return node;
}

export function proxifyFunctionCall<T extends []>(
  node: ASTNode,
  mod?: ProxifiedModule,
): ProxifiedFunctionCall<T> {
  if (node.type !== "CallExpression") {
    throw new MagicastError("Not a function call");
  }

  function stringifyExpression(node: ASTNode): string {
    if (node.type === "Identifier") {
      return node.name;
    }
    if (node.type === "Import") {
      return "import";
    }
    if (node.type === "MemberExpression") {
      return `${stringifyExpression(node.object)}.${stringifyExpression(
        node.property,
      )}`;
    }
    throw new MagicastError("Not implemented");
  }

  const argumentsProxy = proxifyArrayElements<T>(node, node.arguments, mod);

  return createProxy(
    node,
    {
      $type: "function-call",
      $callee: stringifyExpression(node.callee as any),
      get $args() {
        return argumentsProxy;
      },
      set $args(value: any[]) {
        if (value === argumentsProxy) {
          return;
        }
        const previous = [...node.arguments] as ASTNode[];
        node.arguments.splice(
          0,
          node.arguments.length,
          ...Array.from(value, (item, i) => toArgument(item, i, previous) as any),
        );
      },
    },
    {},
  ) as ProxifiedFunctionCall<T>;
}
