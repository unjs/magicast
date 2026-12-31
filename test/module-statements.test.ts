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

it.each(["$prepend", "$append"] as const)("keeps a shebang before directives with %s", (method) => {
  const mod = parseModule("#!/usr/bin/env node\n\"use strict\";\nmain()");
  mod[method]("const n = 1;");
  const code = mod.generate().code;
  expect(code.split(/\r?\n/)[0]).toBe("#!/usr/bin/env node");
  const ast = parseModule(code).$ast;
  if (ast.type !== "Program") {
    throw new Error("Expected a program");
  }
  expect(ast.directives[0].value.value).toBe("use strict");
  expect(ast.body).toHaveLength(2);
});

it("rejects comment-only snippets before modifying the module", () => {
  const mod = parseModule("main()");
  expect(() => mod.$prepend("/* eslint-disable */")).toThrow(/statement/i);
  expect(() => mod.$append("// comment")).toThrow(/statement/i);
  expect(mod.generate().code).toBe("main()");
});

it("separates TypeScript export assignments from following expressions", () => {
  const left = parseModule("export = a;");
  left.$append("[1].map(f)");
  const right = parseModule("[1].map(f)");
  right.$prepend("export = a");
  for (const mod of [left, right]) {
    const ast = parseModule(mod.generate().code).$ast;
    if (ast.type !== "Program") {
      throw new Error("Expected a program");
    }
    expect(ast.body.map(node => node.type)).toEqual([
      "TSExportAssignment",
      "ExpressionStatement",
    ]);
  }
});

it("keeps a trailing directive comment without adding an empty statement", () => {
  const mod = parseModule("\"use strict\"; /* keep */");
  mod.$append("[1].map(f)");
  const code = mod.generate().code;
  expect(code).toContain("/* keep */");
  const ast = parseModule(code).$ast;
  if (ast.type !== "Program") {
    throw new Error("Expected a program");
  }
  expect(ast.directives).toHaveLength(1);
  expect(ast.body.map(node => node.type)).toEqual(["ExpressionStatement"]);
});

it.each(["$prepend", "$append"] as const)("preserves a comment-only module with %s", (method) => {
  for (const source of ["// keep", "/* keep */", "#!/usr/bin/env node\n// keep"]) {
    const mod = parseModule(source);
    mod[method]("bar()");
    const code = mod.generate().code;
    expect(code).toContain(source);
    const ast = parseModule(code).$ast;
    if (ast.type !== "Program") {
      throw new Error("Expected a program");
    }
    expect(ast.body.map(node => node.type)).toEqual(["ExpressionStatement"]);
  }
});

it("separates expressions from unbraced control statements", () => {
  for (const source of ["if (a) x = {}", "if (a) b(); else while (c) x = {}"]) {
    const left = parseModule(source);
    left.$append("[1].map(f)");
    const right = parseModule("[1].map(f)");
    right.$prepend(source);
    for (const mod of [left, right]) {
      const ast = parseModule(mod.generate().code).$ast;
      if (ast.type !== "Program") {
        throw new Error("Expected a program");
      }
      expect(ast.body.map(node => node.type)).toEqual([
        "IfStatement",
        "ExpressionStatement",
      ]);
    }
  }
});

it("preserves the semicolon in an empty control body", () => {
  const left = parseModule("if (a) label:;");
  left.$append("bar()");
  const right = parseModule("bar()");
  right.$prepend("if (a) label:;");
  for (const mod of [left, right]) {
    const ast = parseModule(mod.generate().code).$ast;
    if (ast.type !== "Program") {
      throw new Error("Expected a program");
    }
    expect(ast.body.map(node => node.type)).toEqual([
      "IfStatement",
      "ExpressionStatement",
    ]);
  }
});

it.each(["$prepend", "$append"] as const)("keeps a string expression from becoming a directive with %s", (method) => {
  const mod = parseModule("");
  mod[method](";\"use strict\";");
  const ast = parseModule(mod.generate().code).$ast;
  if (ast.type !== "Program") {
    throw new Error("Expected a program");
  }
  expect(ast.directives).toHaveLength(0);
  expect(ast.body.map(node => node.type)).toEqual(["EmptyStatement", "ExpressionStatement"]);
});
