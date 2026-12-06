import { expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { parseSexpElements } from "../lib/parse-sexp-element"

test("parseSexpElement parses s-expression array representation without throwing", () => {
  const sampleData = JSON.parse(
    readFileSync("./tests/assets/simple2.json", "utf8"),
  )

  const result = parseSexpElements(sampleData)

  expect(result).toBeTruthy()
  expect(typeof result.pcb_id).toBe("string")
  expect(result.parser).toBeTruthy()
  expect(result.resolution).toBeTruthy()
  expect(result.unit).toBeTruthy()
  expect(result.structure).toBeTruthy()
  expect(result.placement).toBeTruthy()
  expect(result.library).toBeTruthy()
  expect(result.network).toBeTruthy()
})
