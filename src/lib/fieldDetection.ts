import type { DocFile, FieldChoiceOption, LineObject, PdfFormRegion, PdfTextSpan, TextObject } from '../types'
import { FIELD_HEIGHT } from './layout'

export type DetectedFieldType = 'text' | 'email' | 'date' | 'signature' | 'choice'

export interface FieldSuggestion {
  id: string
  pageId: string
  label: string
  type: DetectedFieldType
  x: number
  y: number
  width: number
  height: number
  choiceOptions?: FieldChoiceOption[]
  /** Fitted to the writing space of a drawn form cell; already sized, so it is not capped or grown. */
  snapped?: boolean
}

interface PdfLabelRule {
  token: string
  label: string
  type: DetectedFieldType
}

const PDF_LABEL_RULES: PdfLabelRule[] = [
  { token: 'primarypolicyholdername', label: 'Primary policyholder name', type: 'text' },
  { token: 'secondarypolicyholdername', label: 'Secondary policyholder name', type: 'text' },
  { token: 'primaryinsurancecompany', label: 'Primary insurance company', type: 'text' },
  { token: 'secondaryinsurancecompany', label: 'Secondary insurance company', type: 'text' },
  { token: 'primarygroupnumber', label: 'Primary group number', type: 'text' },
  { token: 'secondarygroupnumber', label: 'Secondary group number', type: 'text' },
  { token: 'primaryidnumber', label: 'Primary ID number', type: 'text' },
  { token: 'secondaryidnumber', label: 'Secondary ID number', type: 'text' },
  { token: 'pharmacyphonenumber', label: 'Pharmacy phone number', type: 'text' },
  { token: 'spousephonenumber', label: 'Spouse phone number', type: 'text' },
  { token: 'dateofbirth', label: 'Date of birth', type: 'date' },
  { token: 'socialsecurity', label: 'Social security number', type: 'text' },
  { token: 'emergencycontact', label: 'Emergency contact', type: 'text' },
  { token: 'primarycardholder', label: 'Primary cardholder', type: 'text' },
  { token: 'secondarycardholder', label: 'Secondary cardholder', type: 'text' },
  { token: 'pharmacyname', label: 'Pharmacy name', type: 'text' },
  { token: 'spousesname', label: "Spouse's name", type: 'text' },
  { token: 'firstname', label: 'First name', type: 'text' },
  { token: 'lastname', label: 'Last name', type: 'text' },
  { token: 'signature', label: 'Patient signature', type: 'signature' },
  { token: 'emailaddress', label: 'Email address', type: 'email' },
  { token: 'email', label: 'Email address', type: 'email' },
  { token: 'phonenumber', label: 'Phone number', type: 'text' },
  { token: 'relationship', label: 'Relationship', type: 'text' },
  { token: 'address', label: 'Address', type: 'text' },
  { token: 'zipcode', label: 'ZIP code', type: 'text' },
  { token: 'postalcode', label: 'Postal code', type: 'text' },
  { token: 'city', label: 'City', type: 'text' },
  { token: 'state', label: 'State', type: 'text' },
  { token: 'birthday', label: 'Date of birth', type: 'date' },
  { token: 'dob', label: 'Date of birth', type: 'date' },
  { token: 'date', label: 'Date', type: 'date' },
  { token: 'name', label: 'Name', type: 'text' },
]

const PDF_CHOICE_RULES = [
  { token: 'doyouhavesecondaryinsurance', label: 'Do you have secondary insurance?' },
  { token: 'doyouhaveinsurance', label: 'Do you have insurance?' },
  { token: 'primarycardholder', label: 'Primary cardholder' },
  { token: 'secondarycardholder', label: 'Secondary cardholder' },
  { token: 'maritalstatus', label: 'Marital status' },
  { token: 'sex', label: 'Sex' },
]

const MAX_DETECTED_FIELD_WIDTH = 180
const MAX_DETECTED_FIELD_HEIGHT = 18
const PDF_FIELDS_BELOW_LABELS = new Set([
  'First name',
  'Last name',
  'Address',
  'City',
  'Relationship',
  "Spouse's name",
  'State',
  'ZIP code',
  'Spouse phone number',
  'Primary insurance company',
  'Primary ID number',
  'Secondary policyholder name',
  'Secondary ID number',
  'Secondary group number',
])

function plainText(html: string): string {
  const template = document.createElement('template')
  template.innerHTML = html
  return (template.content.textContent ?? '').replace(/\s+/g, ' ').trim().replace(/[:*]+$/, '')
}

function fieldType(label: string): DetectedFieldType | null {
  const value = label.toLowerCase()
  if (/\b(signature|sign here|signed by)\b/.test(value)) return 'signature'
  if (/\b(e-?mail)\b/.test(value)) return 'email'
  if (/\b(date|dob|birthday)\b/.test(value)) return 'date'
  if (
    /\b(name|first name|last name|title|address|street|city|state|province|zip|postal|country|phone|telephone|mobile|company|organization|department|initials)\b/.test(
      value,
    )
  ) {
    return 'text'
  }
  return null
}

function lineForLabel(
  label: TextObject,
  text: string,
  lines: LineObject[],
  occupiedLineIds: Set<string>,
): LineObject | undefined {
  const centerY = (line: LineObject) => line.y + line.height / 2
  const visibleTextWidth = Math.min(label.width, Math.max(12, text.length * 6))
  const options = lines
    .filter((line) => {
      if (occupiedLineIds.has(line.id)) return false
      const horizontalOverlap = label.x < line.x + line.width && label.x + label.width > line.x
      const caption = horizontalOverlap && label.y >= centerY(line) - 4 && label.y - centerY(line) <= 24
      const inlineGap = line.x - (label.x + visibleTextWidth)
      const inline =
        Math.abs(label.y + label.height / 2 - centerY(line)) <= 10 && inlineGap >= -8 && inlineGap <= 32
      return caption || inline
    })
    .map((line) => {
      const verticalDistance = Math.abs(label.y - centerY(line))
      const inlineDistance = Math.abs(label.y + label.height / 2 - centerY(line))
      return { line, score: Math.min(verticalDistance, inlineDistance + 4) }
    })
    .sort((a, b) => a.score - b.score)
  return options[0]?.line
}

function isOccupied(line: LineObject, fields: DocFile['objects']): boolean {
  return fields.some((object) => {
    if (object.type !== 'field' || object.pageId !== line.pageId) return false
    const horizontalOverlap = object.x < line.x + line.width && object.x + object.width > line.x
    const verticalDistance = Math.abs(object.y + object.height - (line.y + line.height / 2))
    return horizontalOverlap && verticalDistance < 18
  })
}

export function detectFormFields(file: DocFile): FieldSuggestion[] {
  const lines = file.objects.filter((object): object is LineObject => object.type === 'line')
  const textObjects = file.objects.filter((object): object is TextObject => object.type === 'text')
  const occupiedLineIds = new Set(lines.filter((line) => isOccupied(line, file.objects)).map((line) => line.id))
  const usedLineIds = new Set(occupiedLineIds)

  const editableSuggestions = textObjects.flatMap((object) => {
    const label = plainText(object.html)
    if (!label || label.length > 48 || label.split(/\s+/).length > 6) return []
    const type = fieldType(label)
    if (!type) return []
    const line = lineForLabel(object, label, lines.filter((item) => item.pageId === object.pageId), usedLineIds)
    if (!line) return []
    const area = capFieldArea({
      x: line.x,
      y: line.y + line.height / 2 - FIELD_HEIGHT,
      width: line.width,
      height: FIELD_HEIGHT,
    })
    usedLineIds.add(line.id)
    return [
      {
        id: line.id,
        pageId: line.pageId,
        label,
        type,
        ...area,
      },
    ]
  })

  const pdfSuggestions = file.pages.flatMap((page) => {
    if (!page.pdfText?.length || !page.pdfFormRegions?.length) return []
    const candidates = page.pdfFormRegions.flatMap((region, index) => {
      const spans = textInRegion(page.pdfText ?? [], region)
      const lines = pdfTextLines(spans)
      const matches = pdfLabelMatches(lines.map((line) => line.text).join(''))
      if (matches.length !== 1) return []
      const hasChoiceLabel = PDF_CHOICE_RULES.some((rule) =>
        lines.some((line) => line.text.toLowerCase().replace(/[^a-z0-9]/g, '').includes(rule.token)),
      )
      if (hasChoiceLabel && extractChoiceOptions(lines).length >= 2) return []
      const labelSpans = lines
        .filter((line) => pdfLabelMatches(line.text).some((match) => match.token === matches[0].token))
        .flatMap((line) => line.spans)
      const placeholders = spans.filter((span) => span.text.includes('_'))
      const preferRowBelow = /^(Emergency contact|Phone number|Email address|Primary policyholder name|Pharmacy name|Pharmacy phone number)$/i.test(
        matches[0].label,
      )
      const placeBelowLabel = PDF_FIELDS_BELOW_LABELS.has(matches[0].label)
      const cell = cellWritingArea(
        labelSpans.filter((span) => !span.text.includes('_') && !/[❑□☐]/u.test(span.text)),
        page.pdfRules ?? [],
        page.pdfText ?? [],
      )
      if (cell) {
        if (isOccupiedRegion(page.id, cell, file.objects)) return []
        return [
          {
            id: `pdf-${page.id}-${index}`,
            pageId: page.id,
            label: matches[0].label,
            type: matches[0].type,
            ...cell,
            region,
            snapped: true,
          },
        ]
      }
      const area = fieldArea(
        region,
        placeBelowLabel
          ? labelSpans.filter((span) => !span.text.includes('_'))
          : [...labelSpans, ...placeholders],
        page.pdfFormRegions ?? [],
        preferRowBelow,
        placeBelowLabel,
        page.pdfText ?? [],
      )
      if (!area || isOccupiedRegion(page.id, area, file.objects)) return []
      return [
        {
          id: `pdf-${page.id}-${index}`,
          pageId: page.id,
          label: matches[0].label,
          type: matches[0].type,
          ...area,
          region,
        },
      ]
    })

    return candidates
      .filter(
        (candidate) =>
          candidates.filter(
            (child) =>
              child !== candidate &&
              regionContains(candidate.region, child.region) &&
              child.region.width * child.region.height < candidate.region.width * candidate.region.height * 0.75,
          ).length < 2,
      )
      .map(({ region: _region, ...suggestion }) => suggestion)
  })

  const pdfChoiceSuggestions = file.pages.flatMap((page) => {
    if (!page.pdfText?.length || !page.pdfFormRegions?.length) return []
    return page.pdfFormRegions.flatMap((region, index) => {
      const spans = textInRegion(page.pdfText ?? [], region)
      const lines = pdfTextLines(spans)
      const labels = PDF_CHOICE_RULES.filter((rule) =>
        lines.some((line) => line.text.toLowerCase().replace(/[^a-z0-9]/g, '').includes(rule.token)),
      )
      if (labels.length !== 1) return []
      const options = extractChoiceOptions(lines)
      if (options.length < 2) return []
      const left = Math.min(...options.map((option) => option.x))
      const top = Math.min(...options.map((option) => option.y))
      const right = Math.max(...options.map((option) => option.x + option.width))
      const bottom = Math.max(...options.map((option) => option.y + option.height))
      const width = right - left
      const height = bottom - top
      const choiceOptions = options.map((option) => ({
        ...option,
        x: (option.x - left) / width,
        y: (option.y - top) / height,
        width: option.width / width,
        height: option.height / height,
      }))
      const area = { x: left, y: top, width, height }
      if (isOccupiedRegion(page.id, area, file.objects)) return []
      return [
        {
          id: `pdf-${page.id}-choice-${index}`,
          pageId: page.id,
          label: labels[0].label,
          type: 'choice' as const,
          ...area,
          choiceOptions,
        },
      ]
    })
  })

  const unboundedPdfFields: FieldSuggestion[] = [...pdfSuggestions, ...pdfChoiceSuggestions]
  const pdfFields = unboundedPdfFields
    .map((field): FieldSuggestion => {
      if (field.snapped) return field
      const boundedArea = capFieldArea(field, PDF_FIELDS_BELOW_LABELS.has(field.label))
      return {
        ...field,
        ...boundedArea,
        choiceOptions: field.choiceOptions?.map((option) => ({
          ...option,
          x: (field.x + option.x * field.width - boundedArea.x) / boundedArea.width,
          y: (field.y + option.y * field.height - boundedArea.y) / boundedArea.height,
          width: (option.width * field.width) / boundedArea.width,
          height: (option.height * field.height) / boundedArea.height,
        })),
      }
    })
    .sort((a, b) => a.y - b.y || a.x - b.x)
  const expandedPdfFields: FieldSuggestion[] = []
  for (const field of pdfFields) {
    const page = file.pages.find((item) => item.id === field.pageId)
    if (!page) {
      expandedPdfFields.push(field)
      continue
    }
    const expandedArea = field.snapped || PDF_FIELDS_BELOW_LABELS.has(field.label)
      ? field
      : expandFieldArea(
          field,
          page.height,
          page.pdfText ?? [],
          [
            ...pdfFields.filter((sibling) => sibling.id !== field.id),
            ...expandedPdfFields,
          ],
        )
    const expandedField =
      field.type !== 'choice' || !field.choiceOptions
        ? { ...field, ...expandedArea }
        : {
            ...field,
            ...expandedArea,
            choiceOptions: field.choiceOptions.map((option) => ({
              ...option,
              x: (field.x + option.x * field.width - expandedArea.x) / expandedArea.width,
              y: (field.y + option.y * field.height - expandedArea.y) / expandedArea.height,
              width: (option.width * field.width) / expandedArea.width,
              height: (option.height * field.height) / expandedArea.height,
            })),
          }
    expandedPdfFields.push(expandedField)
  }

  // Two labels can resolve to the same cell (e.g. "Phone number" inside "Spouse phone number").
  const distinctPdfFields = expandedPdfFields.filter(
    (field, index) =>
      !expandedPdfFields.some(
        (other, otherIndex) =>
          otherIndex < index &&
          other.pageId === field.pageId &&
          overlapRatio(field, other) > 0.5,
      ),
  )

  return ([...editableSuggestions, ...distinctPdfFields] as FieldSuggestion[]).map(({ snapped: _snapped, ...field }) => field)
}

/** Padding between a field and the cell lines around it, in page units. */
const CELL_INSET = 2
const LINE_CLEARANCE = 1.5
const SNAPPED_FIELD_HEIGHT = 16
const MIN_SNAPPED_HEIGHT = 5.5

/**
 * The writing space of the drawn cell a label sits in: below the label, between the
 * cell's side borders, resting just above its bottom border (or above a ____ writing
 * line inside it). Fields placed this way never cover the form's own lines, and fields in
 * one row share a baseline. Null when the label is not inside a clear cell.
 */
function cellWritingArea(labelSpans: PdfTextSpan[], rules: PdfFormRegion[], pageText: PdfTextSpan[]) {
  const label = bounds(labelSpans)
  if (!label || rules.length === 0) return null
  const centerX = label.x + label.width / 2
  const centerY = label.y + label.height / 2

  const verticals = rules.filter((rule) => rule.width <= 3 && rule.height > rule.width)
  const horizontals = rules.filter((rule) => rule.width > 3 && rule.width >= rule.height)
  const coversY = (rule: PdfFormRegion, y: number) => rule.y - 1 <= y && rule.y + rule.height + 1 >= y
  const coversX = (rule: PdfFormRegion, x: number) => rule.x - 1 <= x && rule.x + rule.width + 1 >= x

  const left = Math.max(
    ...verticals.filter((rule) => rule.x + rule.width <= label.x + 1 && coversY(rule, centerY)).map((rule) => rule.x + rule.width),
  )
  const right = Math.min(
    ...verticals.filter((rule) => rule.x >= label.x + label.width - 1 && coversY(rule, centerY)).map((rule) => rule.x),
  )
  if (!Number.isFinite(left) || !Number.isFinite(right) || right - left < 20) return null
  const cellCenterX = (left + right) / 2
  const spansCell = (rule: PdfFormRegion) => coversX(rule, centerX) && coversX(rule, cellCenterX)
  const top = Math.max(
    ...horizontals.filter((rule) => rule.y + rule.height <= label.y + 1 && spansCell(rule)).map((rule) => rule.y + rule.height),
  )
  let bottom = Math.min(
    ...horizontals.filter((rule) => rule.y >= label.y + label.height - 1 && spansCell(rule)).map((rule) => rule.y),
  )
  if (!Number.isFinite(top) || !Number.isFinite(bottom) || bottom - top > 70) return null

  // Anything else printed in the cell below the label decides what the space is for.
  const below = pageText.filter((span) => {
    if (labelSpans.includes(span)) return false
    const spanCenterX = span.x + span.width / 2
    const spanCenterY = span.y + span.height / 2
    return spanCenterX > left && spanCenterX < right && spanCenterY > label.y + label.height && spanCenterY < bottom
  })
  // Checkboxes: a choice question, handled elsewhere.
  if (below.some((span) => /[❑□☐]/u.test(span.text))) return null
  // Some PDFs set each character as its own span, so a ____ line can arrive one _ at a time.
  const writingLine = below.filter((span) => /^_+$/.test(span.text.trim()))
  let x = left + CELL_INSET
  let width = right - left - CELL_INSET * 2
  if (writingLine.reduce((count, span) => count + span.text.trim().length, 0) >= 3) {
    // A printed ____ line: write on it, across its length.
    const line = bounds(writingLine)!
    bottom = line.y + line.height - 1
    x = Math.max(x, line.x)
    width = Math.min(right - CELL_INSET, line.x + line.width) - x
  } else if (below.length > 0) {
    bottom = Math.min(bottom, ...below.map((span) => span.y))
  }

  const spaceTop = label.y + label.height + LINE_CLEARANCE
  const spaceBottom = bottom - LINE_CLEARANCE
  if (spaceBottom - spaceTop >= MIN_SNAPPED_HEIGHT) {
    const height = Math.min(SNAPPED_FIELD_HEIGHT, spaceBottom - spaceTop)
    return width >= 20 ? { x, y: spaceBottom - height, width, height } : null
  }

  // No room under the label: write beside it, on the same row.
  const besideX = label.x + label.width + CELL_INSET * 2
  const besideWidth = right - CELL_INSET - besideX
  const rowTop = top + LINE_CLEARANCE
  const rowBottom = bottom - LINE_CLEARANCE
  const height = Math.min(SNAPPED_FIELD_HEIGHT, rowBottom - rowTop, label.height * 2.4)
  if (besideWidth < 30 || height < MIN_SNAPPED_HEIGHT) return null
  // Centered on the label's line, kept inside the cell.
  const y = Math.min(rowBottom - height, Math.max(rowTop, centerY - height / 2))
  return { x: besideX, y, width: besideWidth, height }
}

function overlapRatio(
  first: { x: number; y: number; width: number; height: number },
  second: { x: number; y: number; width: number; height: number },
) {
  const overlapWidth = Math.max(0, Math.min(first.x + first.width, second.x + second.width) - Math.max(first.x, second.x))
  const overlapHeight = Math.max(0, Math.min(first.y + first.height, second.y + second.height) - Math.max(first.y, second.y))
  const smaller = Math.min(first.width * first.height, second.width * second.height)
  return smaller > 0 ? (overlapWidth * overlapHeight) / smaller : 0
}

function pdfLabelMatches(text: string): PdfLabelRule[] {
  const normalized = text.toLowerCase().replace(/[^a-z0-9]/g, '')
  const matches = PDF_LABEL_RULES.filter((rule) => normalized.includes(rule.token))
  return matches.filter(
    (match) => !matches.some((other) => other !== match && other.token.length > match.token.length && other.token.includes(match.token)),
  )
}

function textInRegion(spans: PdfTextSpan[], region: PdfFormRegion): PdfTextSpan[] {
  return spans
    .filter((span) => {
      const centerX = span.x + span.width / 2
      const centerY = span.y + span.height / 2
      return (
        centerX >= region.x - 2.5 &&
        centerX <= region.x + region.width + 2.5 &&
        centerY >= region.y - 2.5 &&
        centerY <= region.y + region.height + 2.5
      )
    })
    .sort((a, b) => a.y - b.y || a.x - b.x)
}

function pdfTextLines(spans: PdfTextSpan[]) {
  const lines: Array<{ y: number; spans: PdfTextSpan[]; text: string }> = []
  for (const span of spans) {
    const centerY = span.y + span.height / 2
    let line = lines.find((candidate) => Math.abs(candidate.y - centerY) < 1.5)
    if (!line) {
      line = { y: centerY, spans: [], text: '' }
      lines.push(line)
    }
    line.spans.push(span)
  }
  return lines
    .map((line) => ({
      ...line,
      spans: line.spans.sort((a, b) => a.x - b.x),
      text: line.spans.map((span) => span.text).join(''),
    }))
    .sort((a, b) => a.y - b.y)
}

function extractChoiceOptions(lines: Array<{ spans: PdfTextSpan[] }>): FieldChoiceOption[] {
  const options: FieldChoiceOption[] = []
  for (const line of lines) {
    const spans = [...line.spans].sort((a, b) => a.x - b.x)
    const markers = spans
      .map((span, index) => ({ span, index }))
      .filter(({ span }) => /[❑□☐]/u.test(span.text))
    markers.forEach(({ span, index }, markerIndex) => {
      const nextMarker = markers[markerIndex + 1]?.index ?? spans.length
      const label = spans
        .slice(index + 1, nextMarker)
        .map((item) => item.text)
        .join('')
        .replace(/[_\s.]+/g, '')
      if (!label) return
      options.push({
        label: `${label[0].toUpperCase()}${label.slice(1).toLowerCase()}`,
        x: span.x,
        y: span.y,
        width: span.width,
        height: span.height,
      })
    })
  }
  return options
}

function fieldArea(
  region: PdfFormRegion,
  spans: PdfTextSpan[],
  regions: PdfFormRegion[],
  preferRowBelow: boolean,
  placeBelowLabel: boolean,
  pageText: PdfTextSpan[],
) {
  if (region.width <= 0 || region.height <= 0) return null
  const placeholders = spans.filter((span) => span.text.includes('_'))
  if (placeholders.length > 0) {
    const area = bounds(placeholders)
    if (!area) return null
    return fitAreaToRegion(
      { x: area.x - 1, y: area.y - 1, width: area.width + 2, height: area.height + 2 },
      region,
    )
  }

  const labelBounds = bounds(spans.filter((span) => !/[❑□☐]/u.test(span.text)))
  if (!labelBounds) return null
  if (placeBelowLabel) {
    const x = region.x + 1
    const y = Math.max(region.y, labelBounds.y + labelBounds.height) + 1
    const width = region.width - 2
    const rowBottom = Math.max(
      region.y + region.height,
      ...regions
        .filter((candidate) => Math.abs(candidate.y - region.y) < 1.5)
        .map((candidate) => candidate.y + candidate.height),
    )
    const hasSharedRowBoundary = rowBottom > region.y + region.height + 3
    const nextTextTop = Math.min(
      ...pageText
        .filter(
          (span) =>
            span.y >= y &&
            span.x < x + width &&
            span.x + span.width > x,
        )
        .map((span) => span.y),
      Number.POSITIVE_INFINITY,
    )
    const bottom = Math.min(
      hasSharedRowBoundary ? rowBottom - 1 : Number.POSITIVE_INFINITY,
      Number.isFinite(nextTextTop) ? nextTextTop - 1 : Number.POSITIVE_INFINITY,
    )
    const height = bottom - y
    return width >= 8 && height >= 3 ? { x, y, width, height } : null
  }
  const inset = 1
  const left = region.x + inset
  const right = region.x + region.width - inset
  const top = region.y + inset
  const bottom = region.y + region.height - inset
  const rightArea = {
    x: labelBounds.x + labelBounds.width + inset,
    y: top,
    width: right - labelBounds.x - labelBounds.width - inset,
    height: bottom - top,
  }
  const belowArea = {
    x: left,
    y: labelBounds.y + labelBounds.height + inset,
    width: right - left,
    height: bottom - labelBounds.y - labelBounds.height - inset,
  }
  const rowBottom = Math.max(
    region.y + region.height,
    ...regions
      .filter((candidate) => {
        if (Math.abs(candidate.y - region.y) < 1.5) return true
        const overlapWidth = Math.max(
          0,
          Math.min(candidate.x + candidate.width, region.x + region.width) - Math.max(candidate.x, region.x),
        )
        return (
          candidate.y <= region.y + 1 &&
          candidate.y + candidate.height >= region.y + region.height - 1 &&
          overlapWidth >= region.width * 0.9
        )
      })
      .map((candidate) => candidate.y + candidate.height),
  )
  let parentBelowArea: { x: number; y: number; width: number; height: number } | null = null
  if (preferRowBelow && rowBottom > region.y + region.height + 4) {
    const y = labelBounds.y + labelBounds.height + inset
    const parentBottom = rowBottom - inset
    if (parentBottom - y >= 6) {
      parentBelowArea = {
        x: left,
        y,
        width: right - left,
        height: parentBottom - y,
      }
    }
  }
  const aboveArea = {
    x: left,
    y: top,
    width: right - left,
    height: labelBounds.y - top - inset,
  }
  const options = [
    belowArea,
    ...(parentBelowArea && rightArea.width < region.width * 0.75 ? [parentBelowArea] : []),
    aboveArea,
    rightArea,
  ].filter(
    (area) => area.width >= 8 && area.height >= 3,
  )
  if (options.length === 0) return null
  options.sort((a, b) => b.width * b.height - a.width * a.height)
  return options[0]
}

function bounds(spans: PdfTextSpan[]) {
  if (spans.length === 0) return null
  const left = Math.min(...spans.map((span) => span.x))
  const top = Math.min(...spans.map((span) => span.y))
  const right = Math.max(...spans.map((span) => span.x + span.width))
  const bottom = Math.max(...spans.map((span) => span.y + span.height))
  return { x: left, y: top, width: right - left, height: bottom - top }
}

function fitAreaToRegion(
  area: { x: number; y: number; width: number; height: number },
  region: PdfFormRegion,
) {
  const tolerance = 2
  const left = Math.max(area.x, region.x - tolerance)
  const top = Math.max(area.y, region.y - tolerance)
  const right = Math.min(area.x + area.width, region.x + region.width + tolerance)
  const bottom = Math.min(area.y + area.height, region.y + region.height + tolerance)
  const fitted = { x: left, y: top, width: right - left, height: bottom - top }
  return fitted.width >= 8 && fitted.height >= 3 ? fitted : null
}

function regionContains(parent: PdfFormRegion, child: PdfFormRegion) {
  return (
    child.x >= parent.x - 1 &&
    child.y >= parent.y - 1 &&
    child.x + child.width <= parent.x + parent.width + 1 &&
    child.y + child.height <= parent.y + parent.height + 1
  )
}

function capFieldArea(
  area: { x: number; y: number; width: number; height: number },
  alignLeft = false,
) {
  const width = Math.min(area.width, MAX_DETECTED_FIELD_WIDTH)
  const height = Math.min(area.height, MAX_DETECTED_FIELD_HEIGHT)
  return {
    x: alignLeft ? area.x : area.x + (area.width - width) / 2,
    y: area.y + (area.height - height) / 2,
    width,
    height,
  }
}

function expandFieldArea(
  area: { x: number; y: number; width: number; height: number },
  pageHeight: number,
  textSpans: PdfTextSpan[],
  siblingAreas: Array<{ x: number; y: number; width: number; height: number }>,
) {
  const targetHeight = Math.min(MAX_DETECTED_FIELD_HEIGHT, Math.max(16, area.height))

  let top = 0
  let bottom = pageHeight
  const blockers = [
    ...textSpans
      .filter((span) => !rectanglesOverlap(area, span))
      .map((span) => ({ x: span.x, y: span.y, width: span.width, height: span.height })),
    ...siblingAreas,
  ]
  for (const blocker of blockers) {
    const overlapsHorizontally = area.x < blocker.x + blocker.width && area.x + area.width > blocker.x
    if (!overlapsHorizontally) continue
    if (blocker.y + blocker.height <= area.y) {
      top = Math.max(top, blocker.y + blocker.height + 1)
    } else if (blocker.y >= area.y + area.height) {
      bottom = Math.min(bottom, blocker.y - 1)
    } else if (blocker.y >= area.y) {
      bottom = Math.min(bottom, blocker.y - 1)
    } else {
      top = Math.max(top, blocker.y + blocker.height + 1)
    }
  }

  const height = Math.min(targetHeight, bottom - top)
  if (height <= 0) return area
  const centeredY = area.y + area.height / 2 - height / 2
  const y = Math.max(top, Math.min(centeredY, bottom - height))
  return { ...area, y, height }
}

function rectanglesOverlap(
  first: { x: number; y: number; width: number; height: number },
  second: { x: number; y: number; width: number; height: number },
) {
  return (
    first.x < second.x + second.width &&
    first.x + first.width > second.x &&
    first.y < second.y + second.height &&
    first.y + first.height > second.y
  )
}

function isOccupiedRegion(
  pageId: string,
  area: { x: number; y: number; width: number; height: number },
  objects: DocFile['objects'],
) {
  return objects.some((object) => {
    if (object.type !== 'field' || object.pageId !== pageId) return false
    const overlapWidth = Math.max(0, Math.min(area.x + area.width, object.x + object.width) - Math.max(area.x, object.x))
    const overlapHeight = Math.max(0, Math.min(area.y + area.height, object.y + object.height) - Math.max(area.y, object.y))
    return overlapWidth * overlapHeight >= area.width * area.height * 0.5
  })
}
