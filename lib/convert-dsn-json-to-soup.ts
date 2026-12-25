import type { AnySoupElement } from "@tscircuit/soup"
import type { DsnPcbDesign, Image, Padstack, Shape } from "./types"

type SoupLayer =
  | "top"
  | "bottom"
  | "inner1"
  | "inner2"
  | "inner3"
  | "inner4"
  | "inner5"
  | "inner6"

const UNIT_TO_MM: Record<string, number> = {
  um: 0.001,
  mm: 1,
  cm: 10,
  mil: 0.0254,
  inch: 25.4,
  in: 25.4,
}

function getUnitScaleToMm(dsnJson: DsnPcbDesign): number {
  const unit = (dsnJson.unit || dsnJson.resolution?.unit || "um").toLowerCase()
  return UNIT_TO_MM[unit] ?? 0.001
}

function mapDsnLayer(
  dsnLayer: string | undefined,
  layerNames: string[],
  fallback: SoupLayer = "top",
): SoupLayer {
  if (!dsnLayer) return fallback
  const lower = dsnLayer.toLowerCase()
  if (lower === "f.cu" || lower === "top" || lower === "front") return "top"
  if (lower === "b.cu" || lower === "bottom" || lower === "back")
    return "bottom"
  const innerMatch = lower.match(/^inner([1-6])$/)
  if (innerMatch?.[1]) return `inner${innerMatch[1]}` as SoupLayer

  const idx = layerNames.indexOf(dsnLayer)
  if (idx === 0) return "top"
  if (idx > 0 && idx === layerNames.length - 1) return "bottom"
  if (idx > 0 && idx <= 6) return `inner${idx}` as SoupLayer
  return fallback
}

function rotatePoint(x: number, y: number, deg: number): [number, number] {
  if (!deg) return [x, y]
  const rad = (deg * Math.PI) / 180
  const cos = Math.cos(rad)
  const sin = Math.sin(rad)
  return [x * cos - y * sin, x * sin + y * cos]
}

interface ShapeMetrics {
  minX: number
  maxX: number
  minY: number
  maxY: number
  width: number
  height: number
  centerX: number
  centerY: number
  isCircle: boolean
  diameter: number
}

function getShapeMetrics(shape: Shape): ShapeMetrics {
  if (shape.type === "circle") {
    const cx = shape.x ?? 0
    const cy = shape.y ?? 0
    // In Specctra DSN, `(circle layer diameter [x y])` stores diameter in `radius`
    const diameter = Math.abs(shape.radius)
    const r = diameter / 2
    return {
      minX: cx - r,
      maxX: cx + r,
      minY: cy - r,
      maxY: cy + r,
      width: diameter,
      height: diameter,
      centerX: cx,
      centerY: cy,
      isCircle: true,
      diameter,
    }
  }

  let minX = Number.POSITIVE_INFINITY
  let maxX = Number.NEGATIVE_INFINITY
  let minY = Number.POSITIVE_INFINITY
  let maxY = Number.NEGATIVE_INFINITY

  for (const [x, y] of shape.coordinates) {
    if (x < minX) minX = x
    if (x > maxX) maxX = x
    if (y < minY) minY = y
    if (y > maxY) maxY = y
  }

  if (!Number.isFinite(minX)) {
    return {
      minX: 0,
      maxX: 0,
      minY: 0,
      maxY: 0,
      width: 0,
      height: 0,
      centerX: 0,
      centerY: 0,
      isCircle: false,
      diameter: 0,
    }
  }

  const extra =
    shape.type === "path" || shape.type === "polyline_path"
      ? shape.width / 2
      : 0
  minX -= extra
  maxX += extra
  minY -= extra
  maxY += extra

  const width = maxX - minX
  const height = maxY - minY
  return {
    minX,
    maxX,
    minY,
    maxY,
    width,
    height,
    centerX: (minX + maxX) / 2,
    centerY: (minY + maxY) / 2,
    isCircle: false,
    diameter: Math.min(width, height),
  }
}

function getCombinedBounds(shapes: Shape[]) {
  let minX = Number.POSITIVE_INFINITY
  let maxX = Number.NEGATIVE_INFINITY
  let minY = Number.POSITIVE_INFINITY
  let maxY = Number.NEGATIVE_INFINITY

  for (const shape of shapes) {
    const m = getShapeMetrics(shape)
    if (m.width === 0 && m.height === 0 && m.minX === 0 && m.minY === 0) {
      continue
    }
    if (m.minX < minX) minX = m.minX
    if (m.maxX > maxX) maxX = m.maxX
    if (m.minY < minY) minY = m.minY
    if (m.maxY > maxY) maxY = m.maxY
  }

  if (!Number.isFinite(minX)) return null
  return {
    width: maxX - minX,
    height: maxY - minY,
    centerX: (minX + maxX) / 2,
    centerY: (minY + maxY) / 2,
  }
}

function parseHoleDiameterFromPadstackName(
  name: string,
  scaleToMm: number,
  fallbackMm: number,
): number {
  const viaMatch = name.match(/_(\d+(?:\.\d+)?):(\d+(?:\.\d+)?)_([a-zA-Z]+)/)
  if (viaMatch?.[2] && viaMatch[3]) {
    const unitScale = UNIT_TO_MM[viaMatch[3].toLowerCase()] ?? scaleToMm
    return parseFloat(viaMatch[2]) * unitScale
  }
  return fallbackMm
}

export function convertDsnJsonToTscircuitSoupJson(
  dsnJson: DsnPcbDesign,
): AnySoupElement[] {
  const soup: AnySoupElement[] = []
  const scale = getUnitScaleToMm(dsnJson)
  const layerNames = dsnJson.structure.layers.map((l) => l.name)

  // 1. Board outline -> pcb_board
  const boardBounds = getCombinedBounds(dsnJson.structure.boundaries)
  if (boardBounds) {
    soup.push({
      type: "pcb_board",
      width: boardBounds.width * scale,
      height: boardBounds.height * scale,
      center: {
        x: boardBounds.centerX * scale,
        y: boardBounds.centerY * scale,
      },
    })
  }

  // 2. Build library lookups
  const imageByName = new Map<string, Image>()
  const padstackByName = new Map<string, Padstack>()
  for (const entry of dsnJson.library) {
    if ("image" in entry) {
      imageByName.set(entry.image.name, entry.image)
    } else if ("padstack" in entry) {
      padstackByName.set(entry.padstack.name, entry.padstack)
    }
  }

  // 3. Network nets -> source_net
  const nets = dsnJson.network.nets ?? []
  nets.forEach((net, netIdx) => {
    soup.push({
      type: "source_net",
      source_net_id: `source_net_${netIdx + 1}`,
      name: net.name,
      member_source_group_ids: [],
    })
  })

  // 4. Placement -> source_component, pcb_component, ports, pads / plated holes
  let componentSeq = 0
  let smtPadSeq = 0
  for (const componentGroup of dsnJson.placement) {
    const image = imageByName.get(componentGroup.component)
    const outlineBounds = image ? getCombinedBounds(image.outlines) : null

    for (const place of componentGroup.places) {
      componentSeq += 1
      const sourceComponentId = `source_component_${componentSeq}`
      const pcbComponentId = `pcb_component_${componentSeq}`
      const componentLayer: SoupLayer = place.side === "back" ? "bottom" : "top"

      soup.push({
        type: "source_component",
        source_component_id: sourceComponentId,
        name: place.component_id,
        ftype: "simple_bug",
      })

      soup.push({
        type: "pcb_component",
        pcb_component_id: pcbComponentId,
        source_component_id: sourceComponentId,
        center: {
          x: place.x * scale,
          y: place.y * scale,
        },
        layer: componentLayer,
        rotation: place.rotation,
        width: (outlineBounds?.width ?? 0) * scale,
        height: (outlineBounds?.height ?? 0) * scale,
      })

      if (!image) continue

      image.pins.forEach((pin, pinIdx) => {
        const sourcePortId = `source_port_${componentSeq}_${pinIdx + 1}`
        const pcbPortId = `pcb_port_${componentSeq}_${pinIdx + 1}`
        const parsedPinNumber = Number(pin.pin_number)

        const [rotPinX, rotPinY] = rotatePoint(pin.x, pin.y, place.rotation)
        const absX = (place.x + rotPinX) * scale
        const absY = (place.y + rotPinY) * scale

        const padstack = padstackByName.get(pin.name)
        const shapes = padstack?.shapes ?? []
        const mappedLayers = Array.from(
          new Set(
            shapes.map((s) => mapDsnLayer(s.layer, layerNames, componentLayer)),
          ),
        )
        const portLayers: SoupLayer[] =
          mappedLayers.length > 0 ? mappedLayers : [componentLayer]

        soup.push({
          type: "source_port",
          source_port_id: sourcePortId,
          source_component_id: sourceComponentId,
          name: pin.pin_number || `pin_${pinIdx + 1}`,
          ...(Number.isInteger(parsedPinNumber)
            ? { pin_number: parsedPinNumber }
            : {}),
        })

        soup.push({
          type: "pcb_port",
          pcb_port_id: pcbPortId,
          source_port_id: sourcePortId,
          pcb_component_id: pcbComponentId,
          x: absX,
          y: absY,
          layers: portLayers,
        })

        const primaryShape = shapes[0]
        if (!primaryShape) return

        const metrics = getShapeMetrics(primaryShape)
        const totalRotation =
          (((place.rotation + (pin.rotate ?? 0)) % 360) + 360) % 360
        const swapAxes =
          Math.abs(totalRotation - 90) < 1e-3 ||
          Math.abs(totalRotation - 270) < 1e-3

        const [offX, offY] = rotatePoint(
          metrics.centerX,
          metrics.centerY,
          place.rotation + (pin.rotate ?? 0),
        )
        const padX = absX + offX * scale
        const padY = absY + offY * scale

        const isThroughHole = portLayers.length > 1
        if (isThroughHole) {
          if (metrics.isCircle) {
            const outerDiameter = metrics.diameter * scale
            const holeDiameter = parseHoleDiameterFromPadstackName(
              padstack?.name ?? "",
              scale,
              outerDiameter * 0.5,
            )
            soup.push({
              type: "pcb_plated_hole",
              shape: "circle",
              x: padX,
              y: padY,
              outer_diameter: outerDiameter,
              hole_diameter: holeDiameter,
              layers: portLayers,
              pcb_component_id: pcbComponentId,
              pcb_port_id: pcbPortId,
            })
          } else {
            const outerWidth =
              (swapAxes ? metrics.height : metrics.width) * scale
            const outerHeight =
              (swapAxes ? metrics.width : metrics.height) * scale
            soup.push({
              type: "pcb_plated_hole",
              shape: "oval",
              x: padX,
              y: padY,
              outer_width: outerWidth,
              outer_height: outerHeight,
              hole_width: outerWidth * 0.5,
              hole_height: outerHeight * 0.5,
              layers: portLayers,
              pcb_component_id: pcbComponentId,
              pcb_port_id: pcbPortId,
            })
          }
          return
        }

        smtPadSeq += 1
        const padLayer = portLayers[0] ?? componentLayer
        if (metrics.isCircle) {
          soup.push({
            type: "pcb_smtpad",
            pcb_smtpad_id: `pcb_smtpad_${smtPadSeq}`,
            pcb_component_id: pcbComponentId,
            pcb_port_id: pcbPortId,
            x: padX,
            y: padY,
            shape: "circle",
            radius: (metrics.diameter / 2) * scale,
            layer: padLayer,
          })
        } else {
          soup.push({
            type: "pcb_smtpad",
            pcb_smtpad_id: `pcb_smtpad_${smtPadSeq}`,
            pcb_component_id: pcbComponentId,
            pcb_port_id: pcbPortId,
            x: padX,
            y: padY,
            shape: "rect",
            width: (swapAxes ? metrics.height : metrics.width) * scale,
            height: (swapAxes ? metrics.width : metrics.height) * scale,
            layer: padLayer,
          })
        }
      })
    }
  }

  // 5. Wiring wires -> pcb_trace
  const wires = dsnJson.wiring?.wires ?? []
  wires.forEach((wire, wireIdx) => {
    const shape = wire.shape
    if (
      (shape.type === "path" || shape.type === "polyline_path") &&
      shape.coordinates.length >= 2
    ) {
      const layer = mapDsnLayer(shape.layer, layerNames, "top")
      const width = shape.width * scale
      soup.push({
        type: "pcb_trace",
        pcb_trace_id: `pcb_trace_${wireIdx + 1}`,
        route: shape.coordinates.map(([x, y]) => ({
          route_type: "wire" as const,
          x: x * scale,
          y: y * scale,
          width,
          layer,
        })),
      })
    }
  })

  // 6. Wiring vias -> pcb_via
  const vias = dsnJson.wiring?.vias ?? []
  for (const via of vias) {
    if (via.x === undefined || via.y === undefined) continue
    const padstack = padstackByName.get(via.primary_padstack)
    const shapes = padstack?.shapes ?? []
    const viaLayers = Array.from(
      new Set(shapes.map((s) => mapDsnLayer(s.layer, layerNames, "top"))),
    )
    const layers: SoupLayer[] =
      viaLayers.length > 0 ? viaLayers : ["top", "bottom"]

    const firstShape = shapes[0]
    const outerDiameter = firstShape
      ? getShapeMetrics(firstShape).diameter * scale
      : 0.6
    const holeDiameter = parseHoleDiameterFromPadstackName(
      via.primary_padstack,
      scale,
      outerDiameter * 0.5,
    )

    soup.push({
      type: "pcb_via",
      x: via.x * scale,
      y: via.y * scale,
      layers,
      outer_diameter: outerDiameter,
      hole_diameter: holeDiameter,
    })
  }

  return soup
}
