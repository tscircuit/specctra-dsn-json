import parseSExpression from "s-expression"
import { z } from "zod"
import { parseSexpElements } from "./parse-sexp-element"
import { replaceStringClassesDeep } from "./replaceStringClassesDeep"
import type { DsnPcbDesign } from "./types"
import {
  librarySchema,
  networkSchema,
  parserSchema,
  pcbDesignSchema,
  placementSchema,
  resolutionSchema,
  structureSchema,
  wiringSchema,
} from "./zod-schema"

export { parseSexpElements } from "./parse-sexp-element"
export { pcbDesignSchema } from "./zod-schema"

export const parseDsnToJson = (dsnRaw: string): DsnPcbDesign => {
  // Many files feature a line that breaks the s-expression parser
  // that looks like this: `(string_quote ")`, the unterminated quote
  // confuses the parser. To avoid this we just remove it.

  const dsn = dsnRaw.replace(/\(\s*string_quote\s+"\s*\)/g, "")

  // NOTE: this does not throw- it will return an error if parsing fails
  const sexpr = parseSExpression(dsn)
  if (sexpr instanceof Error) {
    throw sexpr
  }
  if (!Array.isArray(sexpr)) {
    throw new Error("Invalid DSN s-expression")
  }

  // recursively replace String class instances with regular strings
  replaceStringClassesDeep(sexpr)

  return parseSexpElements(sexpr)
}
