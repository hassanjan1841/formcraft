import Docxtemplater from 'docxtemplater'
import PizZip from 'pizzip'
import {
  PDFCheckBox, PDFDocument, PDFDropdown, PDFFont, PDFOptionList, PDFPage, PDFRadioGroup, PDFTextField, StandardFonts, rgb
} from 'pdf-lib'
import type { InterviewValues, TemplateInfo } from '@/types/flow'
import { fillExpression } from './expressions'

type DetectedField = TemplateInfo['fields'][number]

/** The built-in PDF fonts only cover Latin text, so anything else is swapped or dropped, never thrown on. */
function safeText(font: PDFFont, text: string): string {
  const plain = text
    .replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"')
    .replace(/[\u2013\u2014]/g, '-').replace(/\t/g, ' ').replace(/\r/g, '')
  return [...plain].filter(char => {
    if (char === '\n') return true
    try { font.encodeText(char); return true } catch { return false }
  }).join('')
}

export async function readPdfFields(bytes: Uint8Array): Promise<DetectedField[]> {
  const pdf = await PDFDocument.load(bytes)
  return pdf.getForm().getFields().flatMap((field): DetectedField[] => {
    const name = field.getName()
    if (field instanceof PDFTextField) return [{ name, type: 'text' }]
    if (field instanceof PDFCheckBox) return [{ name, type: 'checkbox' }]
    if (field instanceof PDFDropdown || field instanceof PDFOptionList || field instanceof PDFRadioGroup) {
      return [{ name, type: 'choice' }]
    }
    return []
  })
}

export function readDocxFields(bytes: Uint8Array): DetectedField[] {
  const text = openDocx(bytes).getFullText()
  const names = [...text.matchAll(/\{([a-z0-9_]+(?:[|=][^{}]*)?)\}/gi)].map(match => match[1])
  return [...new Set(names)].map(name => ({ name, type: 'text' }))
}

export async function fillPdf(bytes: Uint8Array, mapping: Record<string, string>, values: InterviewValues) {
  const pdf = await PDFDocument.load(bytes)
  const form = pdf.getForm()
  const font = await pdf.embedFont(StandardFonts.TimesRoman)
  for (const field of form.getFields()) {
    const expression = mapping[field.getName()]
    if (!expression) continue
    const text = fillExpression(expression, values)
    if (field instanceof PDFTextField) {
      const clean = safeText(font, text)
      const limit = field.getMaxLength()
      field.setText(limit === undefined ? clean : clean.slice(0, limit))
    } else if (field instanceof PDFCheckBox) {
      if (text === 'Yes') field.check()
      else field.uncheck()
    } else if (field instanceof PDFDropdown || field instanceof PDFOptionList || field instanceof PDFRadioGroup) {
      if (field.getOptions().includes(text)) field.select(text)
    }
  }
  form.updateFieldAppearances(font)
  form.flatten()
  dropDeadAnnotations(pdf)
  return pdf.save()
}

/** Flattening deletes the fields but leaves each page pointing at them, which strict PDF readers complain about. */
function dropDeadAnnotations(pdf: PDFDocument) {
  for (const page of pdf.getPages()) {
    const annotations = page.node.Annots()
    if (!annotations) continue
    for (let index = annotations.size() - 1; index >= 0; index--) {
      if (!pdf.context.lookup(annotations.get(index))) annotations.remove(index)
    }
  }
}

function openDocx(bytes: Uint8Array, mapping: Record<string, string> = {}) {
  return new Docxtemplater(new PizZip(bytes), {
    paragraphLoop: false,
    linebreaks: true,
    nullGetter: () => '',
    parser: tag => ({ get: (scope: InterviewValues) => fillExpression(mapping[tag] ?? `{${tag}}`, scope) })
  })
}

export function fillDocx(bytes: Uint8Array, mapping: Record<string, string>, values: InterviewValues): Uint8Array {
  const doc = openDocx(bytes, mapping)
  doc.render(values)
  return doc.getZip().generate({ type: 'uint8array', compression: 'DEFLATE' })
}

export interface PacketInput {
  title: string
  instructions: string
  disclaimer: string
  values: InterviewValues
  pdfs: { name: string; bytes: Uint8Array; mapping: Record<string, string> }[]
}

/** One PDF to print: the filing instructions first, then every filled document. */
export async function buildPacket(input: PacketInput): Promise<Uint8Array> {
  const packet = await PDFDocument.create()
  packet.setTitle(input.title)
  await drawInstructions(packet, input)
  for (const item of input.pdfs) {
    const filled = await PDFDocument.load(await fillPdf(item.bytes, item.mapping, input.values))
    const pages = await packet.copyPages(filled, filled.getPageIndices())
    pages.forEach(page => packet.addPage(page))
  }
  return packet.save()
}

const PAGE = { width: 612, height: 792, margin: 72 }
const INK = rgb(0.06, 0.09, 0.16)
const MUTED = rgb(0.35, 0.39, 0.47)

async function drawInstructions(pdf: PDFDocument, input: PacketInput) {
  const regular = await pdf.embedFont(StandardFonts.Helvetica)
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold)
  const width = PAGE.width - PAGE.margin * 2
  let page: PDFPage = pdf.addPage([PAGE.width, PAGE.height])
  let y = PAGE.height - PAGE.margin

  const write = (text: string, options: { font: PDFFont; size: number; indent?: number; gap?: number; color?: typeof INK; marker?: string }) => {
    const { font, size, indent = 0, gap = 6, color = INK, marker } = options
    const lines = wrap(safeText(font, text), font, size, width - indent)
    lines.forEach((line, index) => {
      if (y < PAGE.margin + size) {
        page = pdf.addPage([PAGE.width, PAGE.height])
        y = PAGE.height - PAGE.margin
      }
      if (marker && index === 0) page.drawText(marker, { x: PAGE.margin, y: y - size, size, font: bold, color })
      page.drawText(line, { x: PAGE.margin + indent, y: y - size, size, font, color })
      y -= size * 1.42
    })
    y -= gap
  }

  write(input.title, { font: bold, size: 20, gap: 4 })
  write('Filing instructions', { font: regular, size: 12, gap: 18, color: MUTED })
  let step = 0
  for (const raw of input.instructions.split('\n')) {
    const line = fillExpression(raw.trim(), input.values)
    if (!line) continue
    if (line.startsWith('#')) {
      y -= 8
      step = 0
      write(line.replace(/^#+\s*/, ''), { font: bold, size: 13, gap: 6 })
    } else {
      step += 1
      write(line, { font: regular, size: 11, indent: 24, marker: `${step}.` })
    }
  }
  if (input.disclaimer.trim()) {
    y -= 12
    write(input.disclaimer, { font: regular, size: 9, color: MUTED })
  }
}

function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
  const lines: string[] = []
  for (const paragraph of text.split('\n')) {
    let line = ''
    for (const word of paragraph.split(' ')) {
      const candidate = line ? `${line} ${word}` : word
      if (line && font.widthOfTextAtSize(candidate, size) > width) {
        lines.push(line)
        line = word
      } else {
        line = candidate
      }
    }
    lines.push(line)
  }
  return lines
}
