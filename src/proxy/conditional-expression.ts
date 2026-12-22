import type { ConditionalExpression } from "@babel/types";
import type { ProxifiedConditionalExpression, ProxifiedModule } from "./types";
import { MagicastError } from "../error";
import { createProxy } from "./_utils";
import { proxify } from "./proxify";

export function proxifyConditionalExpression(
  node: ConditionalExpression,
  mod?: ProxifiedModule,
): ProxifiedConditionalExpression {
  if (node.type !== "ConditionalExpression") {
    throw new MagicastError("Not a conditional expression");
  }

  return createProxy(
    node,
    {
      $type: "conditional-expression",
      $test: proxify(node.test, mod),
      $consequent: proxify(node.consequent, mod),
      $alternate: proxify(node.alternate, mod),
    },
    {},
  ) as ProxifiedConditionalExpression;
}
