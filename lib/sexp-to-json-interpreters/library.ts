import {
  normalizeImage,
  normalizeLibrary,
  normalizePadstack,
} from "../fast-validate"
import { librarySchema, imageSchema, padstackSchema } from "../zod-schema"
import type { Library, Image, Padstack } from "../types"
import { parseSexprShape } from "./shape"
import { parseSexprKeepout } from "./keepout"

export function parseSexprLibrary(elements: any[]): Library {
  const parsed: Library = elements.reduce((acc: Library, element) => {
    const [key, ...value] = element
    switch (key) {
      case "image":
        acc.push({ image: parseSexprImage(value) })
        break
      case "padstack":
        acc.push({ padstack: parseSexprPadstack(value) })
        break
      default:
        console.warn(`Unexpected key in library: ${key}`)
    }
    return acc
  }, [])

  return normalizeLibrary(parsed) ?? librarySchema.parse(parsed)
}

function parseSexprImage(value: any[]): Image {
  const [name, ...elements] = value
  const image: Image = { name, outlines: [], pins: [] }

  elements.forEach((element) => {
    const [key, ...data] = element
    switch (key) {
      case "side":
        image.side = data[0]
        break
      case "outline":
        image.outlines.push(parseSexprShape(data[0]))
        break
      case "pin":
        image.pins.push(parseSexprPin(data))
        break
      case "keepout":
        if (!image.keepouts) image.keepouts = []
        image.keepouts.push(parseSexprKeepout(data))
        break
      default:
        console.warn(`Unexpected key in image: ${key}`)
    }
  })

  return normalizeImage(image) ?? imageSchema.parse(image)
}

function parseSexprPin(data: any[]): NonNullable<Image["pins"]>[number] {
  const pin: NonNullable<Image["pins"]>[number] = {
    name: data[0],
    pin_number: "",
    x: 0,
    y: 0,
  }

  if (Array.isArray(data[1]) && data[1][0] === "rotate") {
    pin.rotate = parseFloat(data[1][1])
    ;[, , pin.pin_number, pin.x, pin.y] = data
  } else {
    ;[, pin.pin_number, pin.x, pin.y] = data
  }

  pin.x = parseFloat(pin.x as any)
  pin.y = parseFloat(pin.y as any)

  return pin
}

function parseSexprPadstack(value: any[]): Padstack {
  const [name, ...elements] = value
  const padstack: Partial<Padstack> = { name, shapes: [] }

  elements.forEach((element) => {
    const [key, ...data] = element
    switch (key) {
      case "shape":
        padstack.shapes!.push(parseSexprShape(data[0]))
        break
      case "attach":
        padstack.attach = data[0]
        break
      default:
        console.warn(`Unexpected key in padstack: ${key}`)
    }
  })

  return normalizePadstack(padstack) ?? padstackSchema.parse(padstack)
}
