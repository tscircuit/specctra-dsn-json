/**
 * Fast scanner for the s-expression format used by Specctra DSN files.
 * Produces the same array/string tree as the `s-expression` package (quoted
 * strings are returned as plain strings, which is what `parseDsnToJson` uses
 * after `replaceStringClassesDeep`). Syntax errors throw so the caller can
 * fall back to the reference parser for identical error behavior.
 */
class FastSexpSyntaxError extends Error {}

const isAsciiWhitespace = (code: number) =>
  code === 32 || code === 9 || code === 10 || code === 13 || code === 12 || code === 11

function isWhitespaceAt(input: string, index: number): boolean {
  const code = input.charCodeAt(index)
  if (code < 128) return isAsciiWhitespace(code)
  return /\s/.test(input[index]!)
}

function isAtomTerminatorAt(input: string, index: number): boolean {
  const code = input.charCodeAt(index)
  if (code < 128) {
    // whitespace, backslash, double quote, single quote, backtick, comma, parens
    return (
      isAsciiWhitespace(code) ||
      code === 92 ||
      code === 34 ||
      code === 39 ||
      code === 96 ||
      code === 44 ||
      code === 40 ||
      code === 41
    )
  }
  return /\s/.test(input[index]!)
}

function parseSExpressionFast(input: string): any {
  const length = input.length
  let pos = 0

  const skipWhitespace = () => {
    while (pos < length && isWhitespaceAt(input, pos)) pos++
  }

  const parseString = (): string => {
    pos++ // opening quote
    let out = ""
    let start = pos
    while (pos < length) {
      const code = input.charCodeAt(pos)
      if (code === 34) {
        out += input.slice(start, pos)
        pos++
        return out
      }
      if (code === 92) {
        out += input.slice(start, pos)
        pos++
        if (pos >= length)
          throw new FastSexpSyntaxError("Unterminated string literal")
        const escaped = input[pos]!
        if (escaped === "r") out += "\r"
        else if (escaped === "t") out += "\t"
        else if (escaped === "n") out += "\n"
        else if (escaped === "f") out += "\f"
        else if (escaped === "b") out += "\b"
        else out += escaped
        pos++
        start = pos
      } else {
        pos++
      }
    }
    throw new FastSexpSyntaxError("Unterminated string literal")
  }

  const parseAtom = (): any => {
    if (pos < length && input.charCodeAt(pos) === 34) return parseString()
    let out = ""
    let start = pos
    while (true) {
      while (pos < length && !isAtomTerminatorAt(input, pos)) pos++
      if (pos > start) out += input.slice(start, pos)
      if (pos < length && input.charCodeAt(pos) === 92) {
        pos++
        if (pos < length) {
          out += input[pos]
          pos++
        }
        start = pos
        continue
      }
      break
    }
    // An empty atom means there is no expression at this position (')' or EOF).
    return out === "" ? undefined : out
  }

  const parseQuoted = (): any[] => {
    const quoteChar = input[pos]!
    pos++
    let quote: string
    if (quoteChar === "'") quote = "quote"
    else if (quoteChar === "`") quote = "quasiquote"
    else quote = "unquote"
    if (quote === "unquote" && pos < length && input[pos] === "@") {
      pos++
      quote = "unquote-splicing"
    }
    skipWhitespace()
    const quotedExpr = parseExpr()
    if (quotedExpr === undefined)
      throw new FastSexpSyntaxError("Unexpected token after quote")
    return [quote, quotedExpr]
  }

  const parseList = (): any[] => {
    pos++ // opening paren
    const list: any[] = []
    let value = parseExpr()
    if (value !== undefined) {
      list.push(value)
      while ((value = parseExpr()) !== undefined) list.push(value)
    }
    if (pos >= length || input.charCodeAt(pos) !== 41)
      throw new FastSexpSyntaxError("Expected closing paren")
    pos++
    return list
  }

  const parseExpr = (): any => {
    skipWhitespace()
    if (pos >= length) return undefined
    const code = input.charCodeAt(pos)
    if (code === 39 || code === 96 || code === 44) return parseQuoted()
    const expr = code === 40 ? parseList() : parseAtom()
    skipWhitespace()
    return expr
  }

  const expression = parseExpr()
  if (pos < length)
    throw new FastSexpSyntaxError("Superfluous characters after expression")
  return expression === undefined ? "" : expression
}

export { parseSExpressionFast, FastSexpSyntaxError }
