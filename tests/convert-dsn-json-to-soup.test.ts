import { expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import * as Soup from "@tscircuit/soup"
import { circuitJsonToPcbSvg } from "circuit-to-svg"
import { convertDsnJsonToTscircuitSoupJson, parseDsnToJson } from "lib"

test("converts simpledsn1 DSN JSON into valid tscircuit soup elements", () => {
  const simpleDsn = readFileSync("./tests/simpledsn1/simpledsn1.dsn", "utf8")
  const dsnJson = parseDsnToJson(simpleDsn)
  const soup = convertDsnJsonToTscircuitSoupJson(dsnJson)

  expect(soup.length).toBeGreaterThan(0)

  const boards = soup.filter((el) => el.type === "pcb_board")
  const components = soup.filter((el) => el.type === "pcb_component")
  const sourceComponents = soup.filter((el) => el.type === "source_component")
  const smtPads = soup.filter((el) => el.type === "pcb_smtpad")
  const sourceNets = soup.filter((el) => el.type === "source_net")

  expect(boards).toHaveLength(1)
  expect(boards[0]).toMatchObject({
    type: "pcb_board",
    width: 10.5,
    height: 6,
    center: { x: 152.75, y: -105 },
  })
  expect(sourceComponents).toHaveLength(2)
  expect(components).toHaveLength(2)
  expect(smtPads).toHaveLength(4)
  expect(sourceNets.length).toBeGreaterThan(0)

  for (const el of soup) {
    expect(() => Soup.any_soup_element.parse(el)).not.toThrow()
  }

  const svg = circuitJsonToPcbSvg(soup as any)
  expect(svg).toContain("<svg")
})

test("converts freerouting-complex1 DSN JSON including plated holes, traces, vias, and rotation", () => {
  const complexDsn = readFileSync(
    "./tests/assets/freerouting-complex1.dsn",
    "utf8",
  )
  const dsnJson = parseDsnToJson(complexDsn)
  const soup = convertDsnJsonToTscircuitSoupJson(dsnJson)

  const boards = soup.filter((el) => el.type === "pcb_board")
  const components = soup.filter((el) => el.type === "pcb_component")
  const smtPads = soup.filter((el) => el.type === "pcb_smtpad")
  const platedHoles = soup.filter((el) => el.type === "pcb_plated_hole")
  const traces = soup.filter((el) => el.type === "pcb_trace")
  const vias = soup.filter((el) => el.type === "pcb_via")

  expect(boards).toHaveLength(1)
  expect(components.length).toBeGreaterThanOrEqual(6)
  expect(smtPads.length).toBeGreaterThan(0)
  expect(platedHoles.length).toBeGreaterThan(0)
  expect(traces).toHaveLength(dsnJson.wiring.wires.length)
  expect(vias).toHaveLength(dsnJson.wiring.vias.length)

  // Verify no duplicate pcb_component_id or source_port_id
  const compIds = new Set(components.map((c: any) => c.pcb_component_id))
  expect(compIds.size).toBe(components.length)

  const portIds = new Set(
    soup
      .filter((el) => el.type === "source_port")
      .map((p: any) => p.source_port_id),
  )
  expect(portIds.size).toBe(
    soup.filter((el) => el.type === "source_port").length,
  )

  for (const el of soup) {
    expect(() => Soup.any_soup_element.parse(el)).not.toThrow()
  }

  const svg = circuitJsonToPcbSvg(soup as any)
  expect(svg).toContain("<svg")
})

test("converts mil units and rotated component pins accurately", () => {
  const dsn = `
(pcb "mil-rotated.dsn"
  (parser (host_cad "test"))
  (resolution mil 10)
  (unit mil)
  (structure
    (layer top (type signal))
    (layer bottom (type signal))
    (boundary (rect pcb 0 0 1000 500))
    (via "Via0")
    (rule (width 10) (clearance 10))
  )
  (placement
    (component "R1_IMG"
      (place R1 500 250 front 90)
    )
  )
  (library
    (image "R1_IMG"
      (outline (rect top -50 -25 50 25))
      (pin "RectPad" 1 -100 0)
      (pin "CirclePad" 2 100 0)
    )
    (padstack "RectPad"
      (shape (rect top -40 -20 40 20))
    )
    (padstack "CirclePad"
      (shape (circle top 60))
    )
  )
  (network
    (net "N1" (pins R1-1 R1-2))
  )
  (wiring
    (wire (path top 10 500 150 500 350) (net "N1"))
    (via "Via0" 500 250 (net "N1"))
  )
)
`
  const dsnJson = parseDsnToJson(dsn)
  const soup = convertDsnJsonToTscircuitSoupJson(dsnJson)

  const board = soup.find((el) => el.type === "pcb_board") as any
  expect(board.width).toBeCloseTo(25.4, 4)
  expect(board.height).toBeCloseTo(12.7, 4)

  const pads = soup.filter((el) => el.type === "pcb_smtpad") as any[]
  expect(pads).toHaveLength(2)

  // Pin 1 at (-100, 0) rotated 90 deg CCW -> (0, -100) relative to (500, 250) => (500, 150) mil
  expect(pads[0].shape).toBe("rect")
  expect(pads[0].x).toBeCloseTo(500 * 0.0254, 4)
  expect(pads[0].y).toBeCloseTo(150 * 0.0254, 4)
  // 80x40 mil rotated 90 deg -> width 40 mil, height 80 mil
  expect(pads[0].width).toBeCloseTo(40 * 0.0254, 4)
  expect(pads[0].height).toBeCloseTo(80 * 0.0254, 4)

  // Pin 2 at (+100, 0) rotated 90 deg CCW -> (0, +100) relative to (500, 250) => (500, 350) mil
  expect(pads[1].shape).toBe("circle")
  expect(pads[1].x).toBeCloseTo(500 * 0.0254, 4)
  expect(pads[1].y).toBeCloseTo(350 * 0.0254, 4)
  expect(pads[1].radius).toBeCloseTo(30 * 0.0254, 4)

  const trace = soup.find((el) => el.type === "pcb_trace") as any
  expect(trace.route).toHaveLength(2)
  expect(trace.route[0].width).toBeCloseTo(10 * 0.0254, 4)
})
