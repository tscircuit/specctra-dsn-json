import type {
  AutorouteSettings,
  Boundary,
  Circle,
  Class,
  Control,
  DsnPcbDesign,
  Image,
  Keepout,
  Layer,
  Library,
  Net,
  Network,
  Padstack,
  Parser,
  PathShape,
  Place,
  Placement,
  Resolution,
  Rule,
  Shape,
  Structure,
  Via,
  ViaRule,
  Wire,
  Wiring,
} from "./types"

type Dict = Record<string, any>

const isRecord = (value: unknown): value is Dict =>
  typeof value === "object" && value !== null && !Array.isArray(value)
const isString = (value: unknown): value is string => typeof value === "string"
const isBoolean = (value: unknown): value is boolean =>
  typeof value === "boolean"
const isFiniteNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value)
const isStringOrBoolean = (value: unknown): value is string | boolean =>
  isString(value) || isBoolean(value)

function optString(out: Dict, src: Dict, key: string): boolean {
  const value = src[key]
  if (value === undefined) return true
  if (!isString(value)) return false
  out[key] = value
  return true
}

function optNumber(out: Dict, src: Dict, key: string): boolean {
  const value = src[key]
  if (value === undefined) return true
  if (!isFiniteNumber(value)) return false
  out[key] = value
  return true
}

function optBoolean(out: Dict, src: Dict, key: string): boolean {
  const value = src[key]
  if (value === undefined) return true
  if (!isBoolean(value)) return false
  out[key] = value
  return true
}

function optEnum(
  out: Dict,
  src: Dict,
  key: string,
  allowed: readonly string[],
): boolean {
  const value = src[key]
  if (value === undefined) return true
  if (!isString(value) || !allowed.includes(value)) return false
  out[key] = value
  return true
}

function reqString(out: Dict, src: Dict, key: string): boolean {
  const value = src[key]
  if (!isString(value)) return false
  out[key] = value
  return true
}

function reqNumber(out: Dict, src: Dict, key: string): boolean {
  const value = src[key]
  if (!isFiniteNumber(value)) return false
  out[key] = value
  return true
}

function reqBoolean(out: Dict, src: Dict, key: string): boolean {
  const value = src[key]
  if (!isBoolean(value)) return false
  out[key] = value
  return true
}

function normalizeParser(src: unknown): Parser | null {
  if (!isRecord(src)) return null
  const out: Dict = {}
  if (!optBoolean(out, src, "space_in_quoted_tokens")) return null
  if (!optString(out, src, "host_cad")) return null
  if (!optString(out, src, "host_version")) return null
  if (src.constant !== undefined) {
    if (!isRecord(src.constant)) return null
    const record: Record<string, string> = {}
    for (const key of Object.keys(src.constant)) {
      const value = src.constant[key]
      if (!isString(value)) return null
      record[key] = value
    }
    out.constant = record
  }
  if (!optBoolean(out, src, "generated_by_freeroute")) return null
  return out as Parser
}

function normalizeResolution(src: unknown): Resolution | null {
  if (!isRecord(src)) return null
  const out: Dict = {}
  if (!reqString(out, src, "unit")) return null
  if (!reqNumber(out, src, "value")) return null
  return out as Resolution
}

function normalizeLayer(src: unknown): Layer | null {
  if (!isRecord(src)) return null
  const out: Dict = {}
  if (!reqString(out, src, "name")) return null
  if (!reqString(out, src, "type")) return null
  if (src.properties !== undefined) {
    if (!isRecord(src.properties)) return null
    const properties: Record<string, string | number> = {}
    for (const key of Object.keys(src.properties)) {
      const value = src.properties[key]
      if (!isString(value) && !isFiniteNumber(value)) return null
      properties[key] = value
    }
    out.properties = properties
  }
  if (!optEnum(out, src, "direction", ["horizontal", "vertical"])) return null
  if (!optNumber(out, src, "cost")) return null
  return out as Layer
}

function normalizeCoordinates(src: unknown): [number, number][] | null {
  if (!Array.isArray(src)) return null
  const out: [number, number][] = new Array(src.length)
  for (let i = 0; i < src.length; i++) {
    const pair = src[i]
    if (
      !Array.isArray(pair) ||
      pair.length !== 2 ||
      !isFiniteNumber(pair[0]) ||
      !isFiniteNumber(pair[1])
    )
      return null
    out[i] = [pair[0], pair[1]]
  }
  return out
}

function normalizeShape(src: unknown): Shape | null {
  if (!isRecord(src)) return null
  const out: Dict = {}
  if (!reqString(out, src, "layer")) return null
  if (!optNumber(out, src, "aperture_width")) return null
  const type = src.type
  if (type === "circle") {
    out.type = "circle"
    if (!reqNumber(out, src, "radius")) return null
    if (!optNumber(out, src, "x")) return null
    if (!optNumber(out, src, "y")) return null
    return out as Circle
  }
  if (type === "rect") {
    out.type = "rect"
    const coordinates = src.coordinates
    if (!Array.isArray(coordinates) || coordinates.length !== 2) return null
    const first = coordinates[0]
    const second = coordinates[1]
    if (
      !Array.isArray(first) ||
      first.length !== 2 ||
      !isFiniteNumber(first[0]) ||
      !isFiniteNumber(first[1]) ||
      !Array.isArray(second) ||
      second.length !== 2 ||
      !isFiniteNumber(second[0]) ||
      !isFiniteNumber(second[1])
    )
      return null
    out.coordinates = [
      [first[0], first[1]],
      [second[0], second[1]],
    ]
    return out as Boundary
  }
  if (type === "path" || type === "polyline_path") {
    out.type = type
    if (!reqNumber(out, src, "width")) return null
    const coordinates = normalizeCoordinates(src.coordinates)
    if (!coordinates) return null
    out.coordinates = coordinates
    return out as PathShape
  }
  if (type === "polygon") {
    out.type = "polygon"
    const coordinates = normalizeCoordinates(src.coordinates)
    if (!coordinates) return null
    out.coordinates = coordinates
    return out as Boundary
  }
  return null
}

function normalizeKeepout(src: unknown): Keepout | null {
  if (!isRecord(src)) return null
  const out: Dict = {}
  if (!optString(out, src, "id")) return null
  const shape = normalizeShape(src.shape)
  if (!shape) return null
  out.shape = shape
  if (!optNumber(out, src, "aperture_width")) return null
  if (!optString(out, src, "clearance_class")) return null
  return out as Keepout
}

function normalizeVia(src: unknown): Via | null {
  if (!isRecord(src)) return null
  const out: Dict = {}
  if (!reqString(out, src, "primary_padstack")) return null
  if (!optNumber(out, src, "x")) return null
  if (!optNumber(out, src, "y")) return null
  if (!optString(out, src, "net")) return null
  if (!optString(out, src, "net_code")) return null
  if (!optString(out, src, "via_type")) return null
  if (!optString(out, src, "clearance_class")) return null
  if (src.spare_padstacks !== undefined) {
    if (!Array.isArray(src.spare_padstacks)) return null
    for (const value of src.spare_padstacks) if (!isString(value)) return null
    out.spare_padstacks = src.spare_padstacks.slice()
  }
  if (!optString(out, src, "property")) return null
  return out as Via
}

function normalizeRule(src: unknown): Rule | null {
  if (!isRecord(src)) return null
  const out: Dict = {}
  if (!optString(out, src, "name")) return null
  if (!optNumber(out, src, "width")) return null
  if (src.clearances !== undefined) {
    if (!Array.isArray(src.clearances)) return null
    const clearances: Array<{ value: number; type?: string }> = []
    for (const item of src.clearances) {
      if (!isRecord(item)) return null
      const clearance: Dict = {}
      if (!reqNumber(clearance, item, "value")) return null
      if (!optString(clearance, item, "type")) return null
      clearances.push(clearance as { value: number; type?: string })
    }
    out.clearances = clearances
  }
  if (src.length !== undefined) {
    if (!isRecord(src.length)) return null
    const length: Dict = {}
    if (!reqNumber(length, src.length, "min")) return null
    if (!reqNumber(length, src.length, "max")) return null
    out.length = length
  }
  if (!optNumber(out, src, "via_costs")) return null
  if (!optNumber(out, src, "layer_change_costs")) return null
  return out as Rule
}

function normalizeControl(src: unknown): Control | null {
  if (!isRecord(src)) return null
  const out: Dict = {}
  if (!optBoolean(out, src, "via_at_smd")) return null
  if (!optBoolean(out, src, "off_grid_wires")) return null
  if (!optBoolean(out, src, "ignore_conduction")) return null
  if (
    !optEnum(out, src, "fanout_direction", ["clockwise", "counterclockwise"])
  )
    return null
  return out as Control
}

function normalizeAutorouteSettings(src: unknown): AutorouteSettings | null {
  if (!isRecord(src)) return null
  const out: Dict = {}
  for (const key of ["fanout", "autoroute", "postroute", "vias"] as const) {
    const value = src[key]
    if (!isStringOrBoolean(value)) return null
    out[key] = value
  }
  if (!reqNumber(out, src, "via_costs")) return null
  if (!reqNumber(out, src, "plane_via_costs")) return null
  if (!reqNumber(out, src, "start_ripup_costs")) return null
  if (!reqNumber(out, src, "start_pass_no")) return null
  if (!Array.isArray(src.layer_rule)) return null
  const layerRules: Dict[] = []
  for (const item of src.layer_rule) {
    if (!isRecord(item)) return null
    const rule: Dict = {}
    if (!reqString(rule, item, "name")) return null
    const active = item.active
    if (!isStringOrBoolean(active)) return null
    rule.active = active
    if (
      !optEnum(rule, item, "preferred_direction", [
        "horizontal",
        "vertical",
      ])
    )
      return null
    if (!reqNumber(rule, item, "preferred_direction_trace_costs")) return null
    if (!reqNumber(rule, item, "against_preferred_direction_trace_costs"))
      return null
    layerRules.push(rule)
  }
  out.layer_rule = layerRules
  return out as AutorouteSettings
}

function normalizeStructure(src: unknown): Structure | null {
  if (!isRecord(src)) return null
  const out: Dict = {}
  if (!Array.isArray(src.layers)) return null
  const layers: Layer[] = []
  for (const item of src.layers) {
    const layer = normalizeLayer(item)
    if (!layer) return null
    layers.push(layer)
  }
  out.layers = layers
  if (!Array.isArray(src.boundaries)) return null
  const boundaries: Boundary[] = []
  for (const item of src.boundaries) {
    const boundary = normalizeShape(item)
    if (!boundary) return null
    boundaries.push(boundary)
  }
  out.boundaries = boundaries
  if (src.keepouts !== undefined) {
    if (!Array.isArray(src.keepouts)) return null
    const keepouts: Keepout[] = []
    for (const item of src.keepouts) {
      const keepout = normalizeKeepout(item)
      if (!keepout) return null
      keepouts.push(keepout)
    }
    out.keepouts = keepouts
  }
  const via = normalizeVia(src.via)
  if (!via) return null
  out.via = via
  if (!Array.isArray(src.rules)) return null
  const rules: Rule[] = []
  for (const item of src.rules) {
    const rule = normalizeRule(item)
    if (!rule) return null
    rules.push(rule)
  }
  out.rules = rules
  if (
    !optEnum(out, src, "snap_angle", ["fortyfive_degree", "ninety_degree"])
  )
    return null
  if (src.control !== undefined) {
    const control = normalizeControl(src.control)
    if (!control) return null
    out.control = control
  }
  if (src.autoroute_settings !== undefined) {
    const settings = normalizeAutorouteSettings(src.autoroute_settings)
    if (!settings) return null
    out.autoroute_settings = settings
  }
  return out as Structure
}

function normalizePlace(src: unknown): Place | null {
  if (!isRecord(src)) return null
  const out: Dict = {}
  if (!reqString(out, src, "component_id")) return null
  if (!reqNumber(out, src, "x")) return null
  if (!reqNumber(out, src, "y")) return null
  const side = src.side
  if (side !== "front" && side !== "back") return null
  out.side = side
  if (!reqNumber(out, src, "rotation")) return null
  if (!optString(out, src, "part_number")) return null
  if (src.pins !== undefined) {
    if (!Array.isArray(src.pins)) return null
    const pins: Array<{ pin_id: string; clearance_class: string }> = []
    for (const item of src.pins) {
      if (!isRecord(item)) return null
      const pin: Dict = {}
      if (!reqString(pin, item, "pin_id")) return null
      if (!reqString(pin, item, "clearance_class")) return null
      pins.push(pin as { pin_id: string; clearance_class: string })
    }
    out.pins = pins
  }
  return out as Place
}

function normalizePlacement(src: unknown): Placement | null {
  if (!Array.isArray(src)) return null
  const out: Placement = []
  for (const item of src) {
    if (!isRecord(item)) return null
    const component: Dict = {}
    if (!reqString(component, item, "component")) return null
    if (!Array.isArray(item.places)) return null
    const places: Place[] = []
    for (const placeItem of item.places) {
      const place = normalizePlace(placeItem)
      if (!place) return null
      places.push(place)
    }
    component.places = places
    out.push(component as { component: string; places: Place[] })
  }
  return out
}

function normalizeImage(src: unknown): Image | null {
  if (!isRecord(src)) return null
  const out: Dict = {}
  if (!reqString(out, src, "name")) return null
  if (!Array.isArray(src.outlines)) return null
  const outlines: Shape[] = []
  for (const item of src.outlines) {
    const shape = normalizeShape(item)
    if (!shape) return null
    outlines.push(shape)
  }
  out.outlines = outlines
  if (!Array.isArray(src.pins)) return null
  const pins: Dict[] = []
  for (const item of src.pins) {
    if (!isRecord(item)) return null
    const pin: Dict = {}
    if (!reqString(pin, item, "name")) return null
    if (!reqString(pin, item, "pin_number")) return null
    if (!reqNumber(pin, item, "x")) return null
    if (!reqNumber(pin, item, "y")) return null
    if (!optNumber(pin, item, "rotate")) return null
    pins.push(pin)
  }
  out.pins = pins
  if (src.keepouts !== undefined) {
    if (!Array.isArray(src.keepouts)) return null
    const keepouts: Keepout[] = []
    for (const item of src.keepouts) {
      const keepout = normalizeKeepout(item)
      if (!keepout) return null
      keepouts.push(keepout)
    }
    out.keepouts = keepouts
  }
  if (!optEnum(out, src, "side", ["front", "back"])) return null
  return out as Image
}

function normalizePadstack(src: unknown): Padstack | null {
  if (!isRecord(src)) return null
  const out: Dict = {}
  if (!reqString(out, src, "name")) return null
  if (!Array.isArray(src.shapes)) return null
  const shapes: Shape[] = []
  for (const item of src.shapes) {
    const shape = normalizeShape(item)
    if (!shape) return null
    shapes.push(shape)
  }
  out.shapes = shapes
  if (!optString(out, src, "attach")) return null
  return out as Padstack
}

function normalizeLibrary(src: unknown): Library | null {
  if (!Array.isArray(src)) return null
  const out: Library = []
  for (const item of src) {
    if (!isRecord(item)) return null
    if (item.image !== undefined) {
      const image = normalizeImage(item.image)
      if (!image) return null
      out.push({ image })
      continue
    }
    if (item.padstack !== undefined) {
      const padstack = normalizePadstack(item.padstack)
      if (!padstack) return null
      out.push({ padstack })
      continue
    }
    return null
  }
  return out
}

function normalizeNet(src: unknown): Net | null {
  if (!isRecord(src)) return null
  const out: Dict = {}
  if (!reqString(out, src, "name")) return null
  if (!optString(out, src, "net_number")) return null
  if (isString(src.pins)) {
    out.pins = src.pins
  } else if (Array.isArray(src.pins)) {
    const pins: string[] = []
    for (const pin of src.pins) {
      if (!isString(pin)) return null
      pins.push(pin)
    }
    out.pins = pins
  } else {
    return null
  }
  return out as Net
}

function normalizeViaRule(src: unknown): ViaRule | null {
  if (!isRecord(src)) return null
  const out: Dict = {}
  if (!reqString(out, src, "name")) return null
  if (!reqString(out, src, "via")) return null
  return out as ViaRule
}

function normalizeClass(src: unknown): Class | null {
  if (!isRecord(src)) return null
  const out: Dict = {}
  if (!reqString(out, src, "name")) return null
  if (!Array.isArray(src.nets)) return null
  for (const net of src.nets) if (!isString(net)) return null
  out.nets = src.nets.slice()
  if (src.circuit !== undefined) {
    if (!isRecord(src.circuit)) return null
    const circuit: Record<string, string | string[]> = {}
    for (const key of Object.keys(src.circuit)) {
      const value = src.circuit[key]
      if (isString(value)) {
        circuit[key] = value
      } else if (Array.isArray(value)) {
        for (const item of value) if (!isString(item)) return null
        circuit[key] = value.slice()
      } else return null
    }
    out.circuit = circuit
  }
  if (src.rule !== undefined) {
    const rule = normalizeRule(src.rule)
    if (!rule) return null
    out.rule = rule
  }
  if (!optString(out, src, "clearance_class")) return null
  if (!optString(out, src, "via_rule")) return null
  return out as Class
}

function normalizeNetwork(src: unknown): Network | null {
  if (!isRecord(src)) return null
  const out: Dict = {}
  if (src.nets !== undefined) {
    if (!Array.isArray(src.nets)) return null
    const nets: Net[] = []
    for (const item of src.nets) {
      const net = normalizeNet(item)
      if (!net) return null
      nets.push(net)
    }
    out.nets = nets
  }
  if (src.vias !== undefined) {
    if (!Array.isArray(src.vias)) return null
    const vias: Via[] = []
    for (const item of src.vias) {
      const via = normalizeVia(item)
      if (!via) return null
      vias.push(via)
    }
    out.vias = vias
  }
  if (src.via_rules !== undefined) {
    if (!Array.isArray(src.via_rules)) return null
    const viaRules: ViaRule[] = []
    for (const item of src.via_rules) {
      const viaRule = normalizeViaRule(item)
      if (!viaRule) return null
      viaRules.push(viaRule)
    }
    out.via_rules = viaRules
  }
  if (src.classes !== undefined) {
    if (!Array.isArray(src.classes)) return null
    const classes: Class[] = []
    for (const item of src.classes) {
      const klass = normalizeClass(item)
      if (!klass) return null
      classes.push(klass)
    }
    out.classes = classes
  }
  return out as Network
}

function normalizeWire(src: unknown): Wire | null {
  if (!isRecord(src)) return null
  const out: Dict = {}
  const shape = normalizeShape(src.shape)
  if (!shape) return null
  out.shape = shape
  if (!reqString(out, src, "net")) return null
  if (!optString(out, src, "type")) return null
  if (!optString(out, src, "clearance_class")) return null
  return out as Wire
}

function normalizeWiring(src: unknown): Wiring | null {
  if (!isRecord(src)) return null
  const out: Dict = {}
  if (!Array.isArray(src.wires)) return null
  const wires: Wire[] = []
  for (const item of src.wires) {
    const wire = normalizeWire(item)
    if (!wire) return null
    wires.push(wire)
  }
  out.wires = wires
  if (!Array.isArray(src.vias)) return null
  const vias: Via[] = []
  for (const item of src.vias) {
    const via = normalizeVia(item)
    if (!via) return null
    vias.push(via)
  }
  out.vias = vias
  return out as Wiring
}

function normalizePcbDesign(src: unknown): DsnPcbDesign | null {
  if (!isRecord(src)) return null
  const out: Dict = {}
  if (!reqString(out, src, "pcb_id")) return null
  const parser = normalizeParser(src.parser)
  if (!parser) return null
  out.parser = parser
  const resolution = normalizeResolution(src.resolution)
  if (!resolution) return null
  out.resolution = resolution
  if (!reqString(out, src, "unit")) return null
  const structure = normalizeStructure(src.structure)
  if (!structure) return null
  out.structure = structure
  const placement = normalizePlacement(src.placement)
  if (!placement) return null
  out.placement = placement
  const library = normalizeLibrary(src.library)
  if (!library) return null
  out.library = library
  const network = normalizeNetwork(src.network)
  if (!network) return null
  out.network = network
  const wiring = normalizeWiring(src.wiring)
  if (!wiring) return null
  out.wiring = wiring
  return out as DsnPcbDesign
}

export {
  normalizeParser,
  normalizeResolution,
  normalizeLayer,
  normalizeShape,
  normalizeKeepout,
  normalizeVia,
  normalizeRule,
  normalizeControl,
  normalizeAutorouteSettings,
  normalizeStructure,
  normalizePlace,
  normalizePlacement,
  normalizeImage,
  normalizePadstack,
  normalizeLibrary,
  normalizeNet,
  normalizeViaRule,
  normalizeClass,
  normalizeNetwork,
  normalizeWire,
  normalizeWiring,
  normalizePcbDesign,
}
