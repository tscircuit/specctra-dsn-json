import parseSExpression from "s-expression"
import { replaceStringClassesDeep } from "./replaceStringClassesDeep"
import { parseOnOffValue } from "./sexp-to-json-interpreters"
import { parseSexprKeepout } from "./sexp-to-json-interpreters/keepout"
import { parseSexprPadstack } from "./sexp-to-json-interpreters/library"
import { parseSexprClass } from "./sexp-to-json-interpreters/network"
import { parseSexprRule } from "./sexp-to-json-interpreters/rule"
import { parseSexprControl } from "./sexp-to-json-interpreters/structure"
import type {
  DsnRules,
  RulesAutorouteSettings,
  RulesLayerRule,
  RulesVia,
  RulesViaRule,
} from "./types"
import {
  rulesAutorouteSettingsSchema,
  rulesDesignSchema,
  rulesLayerRuleSchema,
  rulesViaRuleSchema,
  rulesViaSchema,
} from "./zod-schema"

function parseRulesAutorouteSettings(value: any[]): RulesAutorouteSettings {
  const settings: Partial<RulesAutorouteSettings> = {}
  const layerRules: RulesLayerRule[] = []

  for (const item of value) {
    if (!Array.isArray(item) || item.length === 0) continue
    const [key, ...rest] = item
    if (key === "layer_rule") {
      const [name, ...layerSettings] = rest
      const layerRule: Record<string, any> = { name }
      for (const setting of layerSettings) {
        if (!Array.isArray(setting) || setting.length === 0) continue
        const [settingKey, ...settingRest] = setting
        if (settingKey === "rule") {
          layerRule.rule = parseSexprRule(settingRest)
        } else {
          const rawVal = settingRest[0]
          const numVal = Number(rawVal)
          layerRule[settingKey] =
            rawVal !== "" && !Number.isNaN(numVal)
              ? numVal
              : parseOnOffValue(rawVal)
        }
      }
      layerRules.push(rulesLayerRuleSchema.parse(layerRule))
    } else {
      const rawVal = rest[0]
      const numVal = Number(rawVal)
      ;(settings as Record<string, any>)[key] =
        rawVal !== "" && !Number.isNaN(numVal)
          ? numVal
          : parseOnOffValue(rawVal)
    }
  }

  if (layerRules.length > 0) {
    settings.layer_rule = layerRules
  }

  return rulesAutorouteSettingsSchema.parse(settings)
}

function parseRulesVia(data: any[]): RulesVia {
  const strings = data.filter((v): v is string => typeof v === "string")
  if (strings.length === 0) {
    throw new Error("Rules via entry must specify a via name")
  }
  const name = strings[0]!
  const padstack = strings[1] ?? name
  const clearance_class = strings[2]
  return rulesViaSchema.parse({
    name,
    padstack,
    ...(clearance_class !== undefined ? { clearance_class } : {}),
  })
}

function parseRulesViaRule(data: any[]): RulesViaRule {
  const strings = data.filter((v): v is string => typeof v === "string")
  if (strings.length < 2) {
    throw new Error(
      "Rules via_rule entry must specify a name and at least one via",
    )
  }
  const [name, ...vias] = strings
  return rulesViaRuleSchema.parse({ name, vias })
}

export function parseRulesSexpElements(sexp: any[]): DsnRules {
  if (!Array.isArray(sexp) || sexp[0] !== "rules") {
    throw new Error(
      `Expected top-level "rules" s-expression (got "${String(sexp?.[0])}")`,
    )
  }

  let designType: string | undefined
  let pcbId: string
  let bodyStart: number

  if (
    typeof sexp[1] === "string" &&
    typeof sexp[2] === "string" &&
    !Array.isArray(sexp[2])
  ) {
    designType = sexp[1]
    pcbId = sexp[2]
    bodyStart = 3
  } else if (typeof sexp[1] === "string") {
    pcbId = sexp[1]
    bodyStart = 2
  } else {
    throw new Error("Specctra rules header must specify a PCB identifier")
  }

  const parsed: DsnRules = {
    ...(designType !== undefined ? { design_type: designType } : {}),
    pcb_id: pcbId,
    rules: [],
    padstacks: [],
    vias: [],
    via_rules: [],
    classes: [],
  }

  for (const element of sexp.slice(bodyStart)) {
    if (!Array.isArray(element) || element.length === 0) continue
    const [key, ...data] = element
    switch (key) {
      case "resolution":
        parsed.resolution = {
          unit: data[0],
          value: Number.parseFloat(data[1]),
        }
        break
      case "unit":
        parsed.unit = data[0]
        break
      case "snap_angle":
        parsed.snap_angle = data[0]
        break
      case "autoroute_settings":
        parsed.autoroute_settings = parseRulesAutorouteSettings(data)
        break
      case "control":
        parsed.control = parseSexprControl(data)
        break
      case "rule":
        parsed.rules.push(parseSexprRule(data))
        break
      case "padstack":
        parsed.padstacks.push(parseSexprPadstack(data))
        break
      case "via":
        parsed.vias.push(parseRulesVia(data))
        break
      case "via_rule":
        parsed.via_rules.push(parseRulesViaRule(data))
        break
      case "class":
        parsed.classes.push(parseSexprClass(data))
        break
      case "clearance_class": {
        const [className, ...items] = data
        if (typeof className === "string") {
          parsed.clearance_classes ??= {}
          parsed.clearance_classes[className] = items.filter(
            (v): v is string => typeof v === "string",
          )
        }
        break
      }
      case "keepout":
        parsed.keepouts ??= []
        parsed.keepouts.push(parseSexprKeepout(data))
        break
      default:
        break
    }
  }

  return rulesDesignSchema.parse(parsed)
}

export const parseRulesToJson = (rulesRaw: string): DsnRules => {
  const sanitized = rulesRaw.replace(`(string_quote ")`, "")
  const sexpr = parseSExpression(sanitized)
  if (sexpr instanceof Error) {
    throw sexpr
  }
  replaceStringClassesDeep(sexpr)
  return parseRulesSexpElements(sexpr)
}
