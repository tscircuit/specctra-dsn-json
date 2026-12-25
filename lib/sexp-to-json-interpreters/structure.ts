import { parseOnOffValue } from "."
import type { AutorouteSettings, Control, Layer, Structure } from "../types"
import {
  autorouteSettingsSchema,
  controlSchema,
  layerSchema,
  structureSchema,
} from "../zod-schema"
import { parseSexprKeepout } from "./keepout"
import { parseSexprRule } from "./rule"
import { parseSexprShape } from "./shape"
import { parseSexprVia } from "./via"

export function parseSexprStructure(elements: any[]): Structure {
  const parsed: Partial<Structure> = {
    layers: [],
    boundaries: [],
    rules: [],
  }

  elements.forEach((element) => {
    const [key, ...value] = element

    switch (key) {
      case "layer":
        parsed.layers = parsed.layers || []
        parsed.layers.push(parseSexprLayer(value))
        break
      case "boundary":
        parsed.boundaries = parsed.boundaries || []
        parsed.boundaries.push(parseSexprShape(value[0]))
        break
      case "keepout":
        parsed.keepouts = parsed.keepouts || []
        parsed.keepouts.push(parseSexprKeepout(value))
        break
      case "via":
        parsed.via = parseSexprVia(value)
        break
      case "rule":
        parsed.rules = parsed.rules || []
        parsed.rules.push(parseSexprRule(value))
        break
      case "control":
        parsed.control = parseSexprControl(value)
        break
      case "autoroute_settings":
        parsed.autoroute_settings = parseSexprAutorouteSettings(value)
        break
      case "snap_angle":
        parsed.snap_angle = value[0] as "fortyfive_degree" | "ninety_degree"
        break
      default:
        if (Array.isArray(value[0])) {
          ;(parsed as any)[key] = (parsed as any)[key] || []
          ;(parsed as any)[key].push(parseSexprStructure(value))
        } else {
          ;(parsed as any)[key] = value.length === 1 ? value[0] : value
        }
    }
  })

  return structureSchema.parse(parsed)
}

function parseSexprLayer(value: any[]): Layer {
  const [name, ...properties] = value
  const layerObj: Partial<Layer> = { name }

  properties.forEach((prop) => {
    if (!Array.isArray(prop)) return
    const [key, val] = prop
    if (key === "type") {
      layerObj.type = val
    } else if (key === "direction") {
      layerObj.direction = val
    } else if (key === "cost") {
      layerObj.cost = parseFloat(val)
    } else if (key === "property" && Array.isArray(val)) {
      layerObj.properties = layerObj.properties || {}
      layerObj.properties[val[0]] = val[1]
    }
  })

  return layerSchema.parse(layerObj)
}

function parseSexprControl(value: any[]): Control {
  const controlObj: Partial<Control> = {}

  value.forEach((v: any) => {
    const [key, val] = v
    ;(controlObj as any)[key] = parseOnOffValue(val)
  })

  return controlSchema.parse(controlObj)
}

function parseSexprAutorouteSettings(value: any[]): AutorouteSettings {
  const settings: Partial<AutorouteSettings> = {}
  const layerRules: any[] = []

  value.forEach((v: any) => {
    const [key, ...rest] = v
    if (key === "layer_rule") {
      const [name, ...layerSettings] = rest
      const layerRule: any = { name }
      layerSettings.forEach((setting: any) => {
        const [settingKey, settingValue] = setting
        layerRule[settingKey] = isNaN(settingValue)
          ? settingValue
          : parseFloat(settingValue)
      })
      layerRules.push(layerRule)
    } else {
      ;(settings as any)[key] = isNaN(rest[0])
        ? parseOnOffValue(rest[0])
        : parseFloat(rest[0])
    }
  })

  if (layerRules.length > 0) {
    settings.layer_rule = layerRules
  }

  return autorouteSettingsSchema.parse(settings)
}
