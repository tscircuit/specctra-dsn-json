import { describe, expect, test } from "bun:test"
import { parseRulesToJson } from "../lib"

const sampleRulesFile = `
(rules PCB sample_board
  (snap_angle
    fortyfive_degree
  )
  (autoroute_settings
    (fanout off)
    (autoroute on)
    (postroute on)
    (vias on)
    (via_costs 50)
    (plane_via_costs 5)
    (start_ripup_costs 100)
    (start_pass_no 1)
    (layer_rule F.Cu
      (active on)
      (preferred_direction horizontal)
      (preferred_direction_trace_costs 1.0)
      (against_preferred_direction_trace_costs 2.5)
    )
    (layer_rule B.Cu
      (active on)
      (preferred_direction vertical)
      (preferred_direction_trace_costs 1.0)
      (against_preferred_direction_trace_costs 2.0)
    )
  )
  (rule
    (width 250.0)
    (clear 200.2)
    (clear 125.0 (type smd_to_turn_gap))
    (clear 50.0 (type smd_smd))
  )
  (padstack "Via[0-1]_800:400_um"
    (shape
      (circle F.Cu 800.0 0.0 0.0)
    )
    (shape
      (circle B.Cu 800.0 0.0 0.0)
    )
    (attach off)
  )
  (via
    "Via[0-1]_800:400_um" "Via[0-1]_800:400_um" default
  )
  (via
    "Via[0-1]_800:400_um-kicad_default" "Via[0-1]_800:400_um" "kicad_default"
  )
  (via_rule
    default "Via[0-1]_800:400_um"
  )
  (via_rule
    "kicad_default" "Via[0-1]_800:400_um-kicad_default" "Via[0-1]_800:400_um"
  )
  (class default
    "Net-(R1-Pad1)" GND
    (clearance_class default)
    (via_rule default)
    (rule
      (width 250.0)
    )
    (circuit
      (use_layer F.Cu B.Cu)
    )
  )
  (class "kicad_default"
    VCC
    (clearance_class "kicad_default")
    (via_rule "kicad_default")
    (rule
      (width 500.0)
      (clear 300.0)
    )
    (circuit
      (use_layer F.Cu B.Cu)
    )
  )
)
`

describe("parseRulesToJson (#4)", () => {
  test("parses full KiCad/Freerouting Specctra .rules file into structured JSON", () => {
    const parsed = parseRulesToJson(sampleRulesFile)

    expect(parsed.design_type).toBe("PCB")
    expect(parsed.pcb_id).toBe("sample_board")
    expect(parsed.snap_angle).toBe("fortyfive_degree")

    expect(parsed.autoroute_settings).toEqual({
      fanout: false,
      autoroute: true,
      postroute: true,
      vias: true,
      via_costs: 50,
      plane_via_costs: 5,
      start_ripup_costs: 100,
      start_pass_no: 1,
      layer_rule: [
        {
          name: "F.Cu",
          active: true,
          preferred_direction: "horizontal",
          preferred_direction_trace_costs: 1.0,
          against_preferred_direction_trace_costs: 2.5,
        },
        {
          name: "B.Cu",
          active: true,
          preferred_direction: "vertical",
          preferred_direction_trace_costs: 1.0,
          against_preferred_direction_trace_costs: 2.0,
        },
      ],
    })

    expect(parsed.rules).toEqual([
      {
        width: 250,
        clearances: [
          { value: 200.2 },
          { value: 125, type: "smd_to_turn_gap" },
          { value: 50, type: "smd_smd" },
        ],
      },
    ])

    expect(parsed.padstacks).toHaveLength(1)
    expect(parsed.padstacks[0]?.name).toBe("Via[0-1]_800:400_um")
    expect(parsed.padstacks[0]?.shapes).toHaveLength(2)
    expect(parsed.padstacks[0]?.attach).toBe("off")

    expect(parsed.vias).toEqual([
      {
        name: "Via[0-1]_800:400_um",
        padstack: "Via[0-1]_800:400_um",
        clearance_class: "default",
      },
      {
        name: "Via[0-1]_800:400_um-kicad_default",
        padstack: "Via[0-1]_800:400_um",
        clearance_class: "kicad_default",
      },
    ])

    expect(parsed.via_rules).toEqual([
      { name: "default", vias: ["Via[0-1]_800:400_um"] },
      {
        name: "kicad_default",
        vias: ["Via[0-1]_800:400_um-kicad_default", "Via[0-1]_800:400_um"],
      },
    ])

    expect(parsed.classes).toHaveLength(2)
    expect(parsed.classes[0]).toEqual({
      name: "default",
      nets: ["Net-(R1-Pad1)", "GND"],
      clearance_class: "default",
      via_rule: "default",
      rule: { width: 250 },
      circuit: { use_layer: ["F.Cu", "B.Cu"] },
    })
    expect(parsed.classes[1]).toEqual({
      name: "kicad_default",
      nets: ["VCC"],
      clearance_class: "kicad_default",
      via_rule: "kicad_default",
      rule: { width: 500, clearances: [{ value: 300 }] },
      circuit: { use_layer: ["F.Cu", "B.Cu"] },
    })
  })

  test("parses rules file with resolution, unit, control, and shorthand header", () => {
    const parsed = parseRulesToJson(`
      (rules minimal_board
        (resolution um 10)
        (unit um)
        (control (via_at_smd on))
        (rule (width 150) (clear 100))
      )
    `)
    expect(parsed.pcb_id).toBe("minimal_board")
    expect(parsed.resolution).toEqual({ unit: "um", value: 10 })
    expect(parsed.unit).toBe("um")
    expect(parsed.control).toEqual({ via_at_smd: true })
    expect(parsed.rules).toEqual([{ width: 150, clearances: [{ value: 100 }] }])
  })

  test("rejects non-rules s-expressions and malformed syntax", () => {
    expect(() => parseRulesToJson("(pcb foo)")).toThrow(/rules/i)
    expect(() => parseRulesToJson("(rules PCB broken")).toThrow()
  })
})
