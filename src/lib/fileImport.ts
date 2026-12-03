import { PAGE_WIDTH } from './layout'
import type { ImportedDocument, PdfFormRegion, PdfTextSpan } from '../types'

const RASTER_MAX_DIMENSION = PAGE_WIDTH * 3

interface PdfViewport {
  width: number
  convertToViewportRectangle(rect: [number, number, number, number]): number[]
}

/** Reads a local PDF or image into page backgrounds for the editor. */
export async function importLocalFile(file: File): Promise<ImportedDocument> {
  const extension = file.name.split('.').pop()?.toLowerCase()
  const name = file.name.replace(/\.[^.]+$/, '').trim() || 'Imported document'

  if (!file.size) throw new Error('The file is empty.')
  if (extension === 'pdf') return { name, pages: await importPdf(file) }
  if (['png', 'jpg', 'jpeg', 'webp'].includes(extension ?? '')) {
    return { name, pages: [await importImage(file)] }
  }
  throw new Error('Choose a PDF, PNG, JPG, or WebP file.')
}

async function importPdf(file: File): Promise<ImportedDocument['pages']> {
  const [pdfjs, worker] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ])
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default
  const loadingTask = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) })
  const pdfDocument = await loadingTask.promise
  const pages: ImportedDocument['pages'] = []

  try {
    if (pdfDocument.numPages === 0) throw new Error('The PDF has no pages.')
    for (let pageNumber = 1; pageNumber <= pdfDocument.numPages; pageNumber += 1) {
      const pdfPage = await pdfDocument.getPage(pageNumber)
      const viewport = pdfPage.getViewport({ scale: 1.5 })
      const [textContent, operatorList] = await Promise.all([
        pdfPage.getTextContent(),
        pdfPage.getOperatorList(),
      ])
      const canvas = document.createElement('canvas')
      canvas.width = Math.ceil(viewport.width)
      canvas.height = Math.ceil(viewport.height)
      const context = canvas.getContext('2d', { alpha: false })
      if (!context) throw new Error(`Could not prepare PDF page ${pageNumber}.`)

      await pdfPage.render({ canvasContext: context, viewport, background: '#fff' }).promise
      const height = (PAGE_WIDTH * viewport.height) / viewport.width
      pages.push({
        height,
        rotation: 0,
        backgroundHeight: height,
        background: canvas.toDataURL('image/png'),
        pdfText: extractPdfText(textContent.items, viewport),
        pdfFormRegions: extractPdfFormRegions(operatorList, pdfjs.OPS, viewport),
        pdfRules: extractPdfRules(operatorList, pdfjs.OPS, viewport, height),
      })
      pdfPage.cleanup()
    }
  } finally {
    await pdfDocument.destroy()
  }

  return pages
}

function viewportRectToPage(
  rect: [number, number, number, number],
  viewport: PdfViewport,
) {
  const [x1, y1, x2, y2] = viewport.convertToViewportRectangle(rect)
  const scale = PAGE_WIDTH / viewport.width
  const x = Math.min(x1, x2) * scale
  const y = Math.min(y1, y2) * scale
  return {
    x,
    y,
    width: Math.abs(x2 - x1) * scale,
    height: Math.abs(y2 - y1) * scale,
  }
}

function extractPdfText(
  items: unknown[],
  viewport: PdfViewport,
): PdfTextSpan[] {
  return items.flatMap((item) => {
    if (
      typeof item !== 'object' ||
      item === null ||
      !('str' in item) ||
      !('transform' in item) ||
      !('width' in item) ||
      !('height' in item)
    ) {
      return []
    }
    if (
      typeof item.str !== 'string' ||
      !item.str.trim() ||
      !Array.isArray(item.transform) ||
      typeof item.transform[4] !== 'number' ||
      typeof item.transform[5] !== 'number' ||
      typeof item.width !== 'number' ||
      typeof item.height !== 'number'
    ) {
      return []
    }

    const text = viewportRectToPage(
      [
        item.transform[4],
        item.transform[5],
        item.transform[4] + item.width,
        item.transform[5] + item.height,
      ],
      viewport,
    )
    if (!Number.isFinite(text.x + text.y + text.width + text.height)) return []
    return [{ ...text, text: item.str }]
  })
}

function extractPdfFormRegions(
  operatorList: { fnArray: number[]; argsArray: unknown[] },
  ops: Record<string, number>,
  viewport: PdfViewport,
): PdfFormRegion[] {
  const regions: PdfFormRegion[] = []
  const addRectangle = (x: number, y: number, width: number, height: number) => {
    const rect = viewportRectToPage([x, y, x + width, y + height], viewport)
    if (
      rect.width < 8 ||
      rect.height < 3 ||
      rect.height > 50 ||
      rect.width > PAGE_WIDTH + 4
    ) {
      return
    }
    if (
      regions.some(
        (region) =>
          Math.abs(region.x - rect.x) < 1.5 &&
          Math.abs(region.y - rect.y) < 1.5 &&
          Math.abs(region.width - rect.width) < 2 &&
          Math.abs(region.height - rect.height) < 2,
      )
    ) {
      return
    }
    regions.push(rect)
  }

  operatorList.fnArray.forEach((operator, index) => {
    if (operator !== ops.constructPath) return
    const path = operatorList.argsArray[index]
    if (!Array.isArray(path) || path.length < 2) return
    const pathOps = path[0]
    const pathArgs = path[1]
    if (
      (!Array.isArray(pathOps) && !ArrayBuffer.isView(pathOps)) ||
      (!Array.isArray(pathArgs) && !ArrayBuffer.isView(pathArgs))
    ) {
      return
    }
    const commands = Array.from(pathOps as ArrayLike<number>)
    const values = Array.from(pathArgs as ArrayLike<number>)

    if (commands.length === 1 && commands[0] === ops.rectangle && values.length >= 4) {
      addRectangle(values[0], values[1], values[2], values[3])
      return
    }
    if (
      commands.length !== 5 ||
      commands[0] !== ops.moveTo ||
      commands[1] !== ops.lineTo ||
      commands[2] !== ops.lineTo ||
      commands[3] !== ops.lineTo ||
      commands[4] !== ops.closePath ||
      values.length < 8
    ) {
      return
    }

    const xs = [values[0], values[2], values[4], values[6]]
    const ys = [values[1], values[3], values[5], values[7]]
    const points = xs.map((x, pointIndex) => ({ x, y: ys[pointIndex] }))
    const axisAligned = points.every((point, pointIndex) => {
      const next = points[(pointIndex + 1) % points.length]
      return Math.abs(point.x - next.x) < 0.01 || Math.abs(point.y - next.y) < 0.01
    })
    if (!axisAligned) return
    addRectangle(
      Math.min(...xs),
      Math.min(...ys),
      Math.max(...xs) - Math.min(...xs),
      Math.max(...ys) - Math.min(...ys),
    )
  })

  return regions
}

/**
 * The ink of a form's grid: cell borders, underlines and dark header bands, in page units.
 * Forms draw borders either as thin filled rectangles or as stroked lines; both are kept.
 * White fills (cell backgrounds) and page-sized fills are left out, since they are not lines.
 */
function extractPdfRules(
  operatorList: { fnArray: number[]; argsArray: unknown[] },
  ops: Record<string, number>,
  viewport: PdfViewport,
  pageHeight: number,
): PdfFormRegion[] {
  const rules: PdfFormRegion[] = []
  const paints = new Set([ops.fill, ops.eoFill, ops.fillStroke, ops.eoFillStroke, ops.stroke, ops.closeStroke])
  const strokes = new Set([ops.stroke, ops.closeStroke])
  const colorStack: Array<{ fill: boolean; stroke: boolean }> = []
  let fillIsWhite = false
  let strokeIsWhite = false
  const isWhite = (args: unknown) => {
    const values = Array.from((args ?? []) as ArrayLike<number>)
    return values.length > 0 && values.every((value) => value >= 240)
  }

  const addRule = (x1: number, y1: number, x2: number, y2: number, minThickness: number) => {
    const rect = viewportRectToPage([x1, y1, x2, y2], viewport)
    if (!Number.isFinite(rect.x + rect.y + rect.width + rect.height)) return
    if (rect.width > PAGE_WIDTH * 0.97 && rect.height > pageHeight * 0.5) return
    // A stroked line has no width of its own; give it a hairline so it can be tested against.
    const width = Math.max(rect.width, minThickness)
    const height = Math.max(rect.height, minThickness)
    if (width < 2 && height < 2) return
    if (Math.min(width, height) > 30) return
    rules.push({ x: rect.x, y: rect.y, width, height })
  }

  operatorList.fnArray.forEach((operator, index) => {
    const args = operatorList.argsArray[index]
    if (operator === ops.save) colorStack.push({ fill: fillIsWhite, stroke: strokeIsWhite })
    else if (operator === ops.restore) {
      const previous = colorStack.pop()
      if (previous) {
        fillIsWhite = previous.fill
        strokeIsWhite = previous.stroke
      }
    } else if (operator === ops.setFillRGBColor) fillIsWhite = isWhite(args)
    else if (operator === ops.setStrokeRGBColor) strokeIsWhite = isWhite(args)
    if (operator !== ops.constructPath) return

    const paint = operatorList.fnArray[index + 1]
    if (!paints.has(paint)) return
    const stroked = strokes.has(paint)
    if (stroked ? strokeIsWhite : fillIsWhite) return
    if (!Array.isArray(args) || args.length < 2) return
    const commands = Array.from(args[0] as ArrayLike<number>)
    const values = Array.from(args[1] as ArrayLike<number>)

    // Walk the path: rectangles and closed four-point boxes become rules; stroked
    // straight segments become hairlines.
    let cursor = 0
    let start: { x: number; y: number } | null = null
    let last: { x: number; y: number } | null = null
    const box: Array<{ x: number; y: number }> = []
    for (const command of commands) {
      if (command === ops.rectangle) {
        const [x, y, w, h] = values.slice(cursor, cursor + 4)
        cursor += 4
        if (stroked) {
          addRule(x, y, x + w, y, 0.5)
          addRule(x, y + h, x + w, y + h, 0.5)
          addRule(x, y, x, y + h, 0.5)
          addRule(x + w, y, x + w, y + h, 0.5)
        } else {
          addRule(x, y, x + w, y + h, 0.5)
        }
      } else if (command === ops.moveTo) {
        start = last = { x: values[cursor], y: values[cursor + 1] }
        box.length = 0
        box.push(start)
        cursor += 2
      } else if (command === ops.lineTo) {
        const point = { x: values[cursor], y: values[cursor + 1] }
        cursor += 2
        if (stroked && last && (Math.abs(point.x - last.x) < 0.01 || Math.abs(point.y - last.y) < 0.01)) {
          addRule(last.x, last.y, point.x, point.y, 0.5)
        }
        box.push(point)
        last = point
      } else if (command === ops.closePath) {
        if (stroked && last && start) addRule(last.x, last.y, start.x, start.y, 0.5)
        if (!stroked && box.length === 4) {
          const xs = box.map((point) => point.x)
          const ys = box.map((point) => point.y)
          const axisAligned = box.every((point, pointIndex) => {
            const next = box[(pointIndex + 1) % box.length]
            return Math.abs(point.x - next.x) < 0.01 || Math.abs(point.y - next.y) < 0.01
          })
          if (axisAligned) addRule(Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys), 0.5)
        }
        last = start
      } else {
        // Curves: not part of a grid. Skip their points.
        cursor += command === ops.curveTo ? 6 : command === ops.curveTo2 || command === ops.curveTo3 ? 4 : 0
      }
    }
  })

  return rules
}

async function importImage(file: File): Promise<ImportedDocument['pages'][number]> {
  const image = await createImageBitmap(file)
  try {
    const scale = Math.min(1, RASTER_MAX_DIMENSION / Math.max(image.width, image.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(image.width * scale))
    canvas.height = Math.max(1, Math.round(image.height * scale))
    const context = canvas.getContext('2d', { alpha: false })
    if (!context) throw new Error('Could not prepare the image.')

    context.fillStyle = '#fff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(image, 0, 0, canvas.width, canvas.height)

    const height = (PAGE_WIDTH * canvas.height) / canvas.width
    return {
      height,
      rotation: 0,
      backgroundHeight: height,
      background: canvas.toDataURL('image/png'),
    }
  } finally {
    image.close()
  }
}
