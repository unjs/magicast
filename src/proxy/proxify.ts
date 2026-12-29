import type { ASTNode } from "../types";
import type { Proxified, ProxifiedModule, ProxifiedValue } from "./types";
import { MagicastError } from "../error";
import { LITERALS_AST, LITERALS_TYPEOF } from "./_utils";
import { proxifyArray } from "./array";
import { proxifyArrowFunctionExpression } from "./arrow-function-expression";
import { proxifyAwaitExpression } from "./await-expression";
import { proxifyBinaryExpression } from "./binary-expression";
import { proxifyBlockStatement } from "./block-statement";
import { proxifyConditionalExpression } from "./conditional-expression";
import { proxifyFunctionCall } from "./function-call";
import { proxifyFunctionExpression } from "./function-expression";
import { proxifyIdentifier } from "./identifier";
import { proxifyLogicalExpression } from "./logical-expression";
import { proxifyMemberExpression } from "./member-expression";
import { proxifyNewExpression } from "./new-expression";
import { proxifyObject } from "./object";

const _cache = new WeakMap<ASTNode, any>();

export function proxify<T>(node: ASTNode, mod?: ProxifiedModule): Proxified<T> {
  // Array holes (sparse slots) are parsed as `null`; treat them as `undefined`.
  if (node == null) {
    return undefined as any;
  }

  if (LITERALS_TYPEOF.has(typeof node)) {
    return node as any;
  }

  // Handle special identifiers first
  if (node.type === "Identifier" && node.name === "undefined") {
    return undefined as any;
  }

  if (node.type === "RegExpLiteral") {
    const { pattern, flags } = node;
    return new RegExp(pattern, flags) as any;
  }

  // Babel's NullLiteral has no `value` property
  if (node.type === "NullLiteral") {
    return null as any;
  }

  // Babel's BigIntLiteral stores `value` as a string
  if (node.type === "BigIntLiteral") {
    return BigInt(node.value) as any;
  }

  // A negative number or bigint is parsed as a UnaryExpression over a literal
  if (node.type === "UnaryExpression" && node.operator === "-") {
    const arg = node.argument as any;
    if (
      arg.type === "NumericLiteral"
      || (arg.type === "Literal" && (typeof arg.value === "number" || typeof arg.value === "bigint"))
    ) {
      return -arg.value as any;
    }
    if (arg.type === "BigIntLiteral") {
      return -BigInt(arg.value) as any;
    }
  }

  if (LITERALS_AST.has(node.type)) {
    return (node as any).value as any;
  }

  if (_cache.has(node)) {
    return _cache.get(node) as Proxified<T>;
  }

  let proxy: ProxifiedValue;
  switch (node.type) {
    case "ObjectExpression": {
      proxy = proxifyObject(node, mod);
      break;
    }
    case "ArrayExpression": {
      proxy = proxifyArray(node, mod);
      break;
    }
    case "CallExpression": {
      proxy = proxifyFunctionCall(node, mod);
      break;
    }
    case "ArrowFunctionExpression": {
      proxy = proxifyArrowFunctionExpression(node, mod);
      break;
    }
    case "FunctionExpression": {
      proxy = proxifyFunctionExpression(node, mod);
      break;
    }
    case "NewExpression": {
      proxy = proxifyNewExpression(node, mod);
      break;
    }
    case "Identifier": {
      proxy = proxifyIdentifier(node);
      break;
    }
    case "LogicalExpression": {
      proxy = proxifyLogicalExpression(node);
      break;
    }
    case "MemberExpression": {
      proxy = proxifyMemberExpression(node);
      break;
    }
    case "BinaryExpression": {
      proxy = proxifyBinaryExpression(node, mod);
      break;
    }
    case "AwaitExpression": {
      proxy = proxifyAwaitExpression(node, mod);
      break;
    }
    case "ConditionalExpression": {
      proxy = proxifyConditionalExpression(node, mod);
      break;
    }
    case "BlockStatement": {
      proxy = proxifyBlockStatement(node, mod);
      break;
    }
    case "TSAsExpression":
    case "TSSatisfiesExpression": {
      proxy = proxify(node.expression, mod) as ProxifiedValue;
      break;
    }
    default: {
      throw new MagicastError(
        `Casting "${(node as any).type}" is not supported`,
        {
          ast: node,
          code: mod?.$code,
        },
      );
    }
  }

  _cache.set(node, proxy);
  return proxy as unknown as Proxified<T>;
}
