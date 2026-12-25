import { expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { parseDsnToJson } from "lib"
import { convertArrayDsnToDsn } from "lib/convert-array-dsn-to-dsn"

test("load simple dsn file", async () => {
  const simple1 = readFileSync("./tests/assets/simple1.json", "utf8")
  const simple1Dsn = convertArrayDsnToDsn(JSON.parse(simple1))

  const json = parseDsnToJson(simple1Dsn)

  expect(json.pcb_id).toBeTruthy()
  expect(json.structure.layers.length).toBeGreaterThan(0)
  expect(json.placement.length).toBeGreaterThan(0)
  expect(json.library.length).toBeGreaterThan(0)
})
