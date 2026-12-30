import { parseModule } from "magicast";
import { expect, it } from "vitest";

it("inserts full statements on either side of existing declarations", () => {
  const mod = parseModule("export default {}");
  mod.$prepend("const a = 1; const b = a + 2;");
  mod.$append("export const c = b;");
  const ast = parseModule(mod.generate().code).$ast;
  if (ast.type !== "Program") {
    throw new Error("Expected a program");
  }
  expect(ast.body.map(node => node.type)).toEqual([
    "VariableDeclaration",
    "VariableDeclaration",
    "ExportDefaultDeclaration",
    "ExportNamedDeclaration",
  ]);
});

it("leaves the original body untouched when a fragment is invalid", () => {
  const mod = parseModule("export default {}");
  const before = mod.generate().code;
  expect(() => mod.$prepend("const broken =")).toThrow();
  expect(() => mod.$append("'use strict'")).toThrow();
  expect(mod.generate().code).toBe(before);
});

it("keeps semicolon-free statements from joining at either boundary", () => {
  const mod = parseModule("(fn)()");
  mod.$prepend("const f = getFn()");
  mod.$append("[1, 2].forEach(f)");

  const ast = parseModule(mod.generate().code).$ast;
  if (ast.type !== "Program") {
    throw new Error("Expected a program");
  }
  expect(ast.body.map(node => node.type)).toEqual([
    "VariableDeclaration",
    "ExpressionStatement",
    "ExpressionStatement",
  ]);
});
