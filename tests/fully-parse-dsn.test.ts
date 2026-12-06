import { expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { parseDsnToJson } from "lib"
import { pcbDesignSchema } from "lib/zod-schema"

test("parses full DSN files with optional wiring, parser directives, circle/rect boundaries, and spare vias", () => {
  const dsn = `
(pcb "test-board.dsn"
  (parser
    (string_quote ")
    (space_in_quoted_tokens on)
    (host_cad "KiCad's Pcbnew")
    (host_version "8.0.3")
    (constant pcb_xlo -57.1000)
    (write_resolution mil 10)
    (routes_include testpoint guides)
    (wires_include all)
    (case_sensitive on)
    (rotate_first off)
  )
  (resolution um 10)
  (structure
    (layer F.Cu
      (type signal)
      (direction horizontal)
      (cost 2)
      (property (index 0))
    )
    (layer B.Cu
      (type signal)
      (direction vertical)
      (property (index 1))
    )
    (boundary (rect pcb 0 0 10000 5000))
    (boundary (circle pcb 500 5000 2500))
    (via "Via0" "Via1" "Via2")
    (rule (width 200) (clearance 150))
  )
  (placement
    (component "R_0603"
      (place R1 2000 2500 front 90 (PN "10k"))
    )
  )
  (library
    (image "R_0603"
      (outline (path signal 100 -500 -250 500 -250 500 250 -500 250 -500 -250))
      (pin "Pad_SMD" 1 -400 0)
      (pin "Pad_SMD" 2 400 0)
    )
    (padstack "Pad_SMD"
      (shape (rect F.Cu -200 -200 200 200))
      (attach off)
    )
  )
  (network
    (net "NET1" (pins R1-1))
    (class "default" "NET1" (rule (width 200)))
  )
)
`

  const parsed = parseDsnToJson(dsn)
  const validated = pcbDesignSchema.parse(parsed)

  expect(validated.pcb_id).toBe("test-board.dsn")
  expect(validated.unit).toBe("um")
  expect(validated.parser.constant).toEqual({ pcb_xlo: "-57.1000" })
  expect(validated.parser.write_resolution).toEqual([["mil", 10]])
  expect(validated.parser.routes_include).toEqual(["testpoint", "guides"])
  expect(validated.parser.wires_include).toBe("all")
  expect(validated.parser.case_sensitive).toBe(true)
  expect(validated.parser.rotate_first).toBe(false)
  expect(validated.structure.layers[0]?.direction).toBe("horizontal")
  expect(validated.structure.layers[0]?.cost).toBe(2)
  expect(validated.structure.boundaries).toHaveLength(2)
  expect(validated.structure.boundaries[0]?.type).toBe("rect")
  expect(validated.structure.boundaries[1]).toEqual({
    type: "circle",
    layer: "pcb",
    radius: 500,
    x: 5000,
    y: 2500,
  })
  expect(validated.structure.via?.primary_padstack).toBe("Via0")
  expect(validated.structure.via?.spare_padstacks).toEqual(["Via1", "Via2"])
  expect(validated.wiring).toEqual({ wires: [], vias: [] })
})

test("parses DSN file without via or rules in structure", () => {
  const minimalDsn = `
(pcb "minimal.dsn"
  (resolution mm 100)
  (unit mm)
  (structure
    (layer top (type signal))
    (boundary (rect pcb 0 0 1000 1000))
  )
  (placement)
  (library)
  (network)
)
`

  const parsed = parseDsnToJson(minimalDsn)
  expect(parsed.pcb_id).toBe("minimal.dsn")
  expect(parsed.structure.via).toBeUndefined()
  expect(parsed.structure.rules).toEqual([])
  expect(parsed.wiring).toEqual({ wires: [], vias: [] })
})

test("throws clear error on malformed DSN s-expression", () => {
  expect(() => parseDsnToJson('(pcb "unterminated" (structure')).toThrow()
})

test("complex freerouting DSN validates against pcbDesignSchema", () => {
  const complex1 = readFileSync(
    "./tests/assets/freerouting-complex1.dsn",
    "utf8",
  )
  const parsed = parseDsnToJson(complex1)
  expect(() => pcbDesignSchema.parse(parsed)).not.toThrow()
  expect(parsed.wiring.wires.length).toBeGreaterThan(0)
  expect(parsed.wiring.vias.length).toBeGreaterThan(0)
})
