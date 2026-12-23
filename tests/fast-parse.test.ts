import { expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import parseSExpression from "s-expression"
import { parseSExpressionFast } from "../lib/fast-sexp"
import { replaceStringClassesDeep } from "../lib/replaceStringClassesDeep"

test("fast scanner matches the reference s-expression parser", () => {
  const dsn = readFileSync(
    "./tests/assets/freerouting-complex1.dsn",
    "utf8",
  ).replace(`(string_quote ")`, "")

  const reference = parseSExpression(dsn)
  replaceStringClassesDeep(reference)

  expect(parseSExpressionFast(dsn)).toEqual(reference)
})

test("fast scanner handles escaped strings and nested lists", () => {
  const input = `(pcb "a \\"quoted\\" name" (list 1 (2 3) ()) (esc "tab\\there"))`
  const reference = parseSExpression(input)
  replaceStringClassesDeep(reference)

  expect(parseSExpressionFast(input)).toEqual(reference)
})
