// Draws the document templates of the "Waiver of service" starter and writes them to src/starters.
// The wording is the text appended to Rule 4 of the Federal Rules of Civil Procedure.
// Run: node scripts/build-templates.mjs
import { mkdir, writeFile } from 'node:fs/promises'
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'
import PizZip from 'pizzip'

const WIDTH = 612, HEIGHT = 792, LEFT = 72, RIGHT = 540
const INK = rgb(0, 0, 0)

async function newDocument(title) {
  const pdf = await PDFDocument.create()
  pdf.setTitle(title)
  const fonts = {
    regular: await pdf.embedFont(StandardFonts.TimesRoman),
    bold: await pdf.embedFont(StandardFonts.TimesRomanBold)
  }
  return { pdf, form: pdf.getForm(), ...fonts }
}

function writer(doc) {
  const page = doc.pdf.addPage([WIDTH, HEIGHT])
  const state = { y: HEIGHT - 60 }
  const center = (text, size, font = doc.bold) => {
    page.drawText(text, { x: (WIDTH - font.widthOfTextAtSize(text, size)) / 2, y: state.y, size, font, color: INK })
    state.y -= size * 1.35
  }
  const wrap = (text, size, font, width) => {
    const lines = []
    let line = ''
    for (const word of text.split(' ')) {
      const next = line ? `${line} ${word}` : word
      if (font.widthOfTextAtSize(next, size) > width) { lines.push(line); line = word } else line = next
    }
    return [...lines, line]
  }
  const paragraph = (text, { size = 11, font = doc.regular, gap = 7 } = {}) => {
    const lines = wrap(text, size, font, RIGHT - LEFT)
    for (const line of lines) { page.drawText(line, { x: LEFT, y: state.y, size, font, color: INK }); state.y -= size * 1.28 }
    state.y -= gap
  }
  const label = (text, x, y, size = 9) => page.drawText(text, { x, y, size, font: doc.regular, color: INK })
  const rule = (x1, x2, y) => page.drawLine({ start: { x: x1, y }, end: { x: x2, y }, thickness: 0.6, color: INK })
  const field = (name, x, y, width, height = 16, { size = 11, multiline = false, center: middle = false } = {}) => {
    const input = doc.form.createTextField(name)
    if (multiline) input.enableMultiline()
    input.addToPage(page, { x, y, width, height, borderWidth: 0, font: doc.regular, textColor: INK })
    input.setFontSize(size)
    if (middle) input.setAlignment(1)
    if (!multiline) rule(x, x + width, y - 1)
  }
  return { page, state, center, paragraph, label, rule, field }
}

function caption(w, prefix) {
  w.center('UNITED STATES DISTRICT COURT', 15)
  w.center('for the', 10)
  w.state.y -= 8
  w.field(`${prefix}court_district`, 156, w.state.y, 300, 16, { center: true })
  w.state.y -= 26
  const top = w.state.y
  w.field(`${prefix}plaintiff_name`, LEFT, top - 14, 216); w.label('Plaintiff', 160, top - 25)
  w.label('v.', 172, top - 40, 11)
  w.field(`${prefix}defendant_name`, LEFT, top - 60, 216); w.label('Defendant', 158, top - 71)
  for (let y = top - 2; y > top - 72; y -= 11) w.label(')', 297, y - 6, 11)
  w.label('Civil Action No.', 316, top - 38, 11)
  w.field(`${prefix}case_number`, 396, top - 40, 144)
  w.state.y = top - 96
}

function signature(w, prefix, { dated }) {
  const y = w.state.y - 12
  w.label('Date:', LEFT, y + 3, 11)
  if (dated) w.field(`${prefix}notice_date`, 102, y, 140)
  else w.rule(102, 242, y)
  w.rule(306, RIGHT, y); w.label('Signature of the attorney or unrepresented party', 330, y - 10, 8)
}

async function notice() {
  const doc = await newDocument('Notice of a Lawsuit and Request to Waive Service of a Summons')
  const w = writer(doc)
  caption(w, '')
  w.center('NOTICE OF A LAWSUIT AND REQUEST TO WAIVE SERVICE OF A SUMMONS', 12)
  w.state.y -= 6
  w.label('To:', LEFT, w.state.y, 11)
  w.field('recipient_name', 94, w.state.y - 3, RIGHT - 94)
  w.label('Name of the defendant or, if the defendant is a corporation, partnership, or association, an officer or agent authorized to receive service', 94, w.state.y - 13, 7)
  w.state.y -= 30
  w.paragraph('Why are you getting this?', { font: doc.bold, gap: 3 })
  w.paragraph('A lawsuit has been filed against you, or the entity you represent, in this court under the number shown above. A copy of the complaint is attached.', { size: 10.5 })
  w.paragraph('This is not a summons, or an official notice from the court. It is a request that, to avoid expenses, you waive formal service of a summons by signing and returning the enclosed waiver.', { size: 10.5, gap: 5 })
  const y = w.state.y
  w.page.drawText('To avoid these expenses, you must return the signed waiver within', { x: LEFT, y, size: 10.5, font: doc.regular })
  w.field('return_days', 366, y - 3, 30, 15, { center: true })
  w.page.drawText('days from the date shown', { x: 400, y, size: 10.5, font: doc.regular })
  w.state.y -= 13.5
  w.paragraph('below, which is the date this notice was sent. Two copies of the waiver form are enclosed, along with a stamped, self-addressed envelope or other prepaid means for returning one copy. You may keep the other copy.', { size: 10.5 })
  w.paragraph('What happens next?', { font: doc.bold, gap: 3 })
  w.paragraph('If you return the signed waiver, I will file it with the court. The action will then proceed as if you had been served on the date the waiver is filed, but no summons will be served on you and you will have 60 days from the date this notice is sent (see the date below) to answer the complaint (or 90 days if this notice is sent to you outside any judicial district of the United States).', { size: 10.5 })
  w.paragraph('If you do not return the signed waiver within the time indicated, I will arrange to have the summons and complaint served on you. And I will ask the court to require you, or the entity you represent, to pay the expenses of making service.', { size: 10.5 })
  w.paragraph('Please read the enclosed statement about the duty to avoid unnecessary expenses.', { size: 10.5 })
  w.paragraph('I certify that this request is being sent to you on the date below.', { size: 10.5, gap: 4 })
  signature(w, '', { dated: true })
  let line = w.state.y - 48
  for (const [name, text] of [['signer_name', 'Printed name'], ['signer_address', 'Address'], ['signer_email', 'E-mail address'], ['signer_phone', 'Telephone number']]) {
    w.field(name, 306, line, RIGHT - 306, 14, { size: 10 }); w.label(text, 390, line - 9, 7.5); line -= 25
  }
  return doc.pdf.save()
}

async function waiver() {
  const doc = await newDocument('Waiver of the Service of Summons')
  const w = writer(doc)
  caption(w, '')
  w.center('WAIVER OF THE SERVICE OF SUMMONS', 13)
  w.state.y -= 10
  w.label('To:', LEFT, w.state.y, 11)
  w.field('signer_name', 94, w.state.y - 3, RIGHT - 94)
  w.label("Name of the plaintiff's attorney or unrepresented plaintiff", 94, w.state.y - 13, 8)
  w.state.y -= 36
  w.paragraph('I have received your request to waive service of a summons in this action along with a copy of the complaint, two copies of this waiver form, and a prepaid means of returning one signed copy of the form to you.')
  w.paragraph('I, or the entity I represent, agree to save the expense of serving a summons and complaint in this case.')
  w.paragraph("I understand that I, or the entity I represent, will keep all defenses or objections to the lawsuit, the court's jurisdiction, and the venue of the action, but that I waive any objections to the absence of a summons or of service.")
  w.paragraph('I also understand that I, or the entity I represent, must file and serve an answer or a motion under Rule 12', { gap: 0 })
  const y = w.state.y - 2
  w.page.drawText('within 60 days from', { x: LEFT, y, size: 11, font: doc.regular })
  w.field('notice_date', 166, y - 3, 130, 15, { center: true })
  w.page.drawText(', the date when this request was sent (or 90 days', { x: 298, y, size: 11, font: doc.regular })
  w.state.y -= 16
  w.paragraph('if it was sent outside the United States). If I fail to do so, a default judgment will be entered against me or the entity I represent.', { indent: 0, gap: 14 })
  signature(w, '', { dated: false })
  let line = w.state.y - 56
  for (const text of ['Printed name', 'Address', 'E-mail address', 'Telephone number']) {
    w.rule(306, RIGHT, line); w.label(text, 390, line - 10, 8); line -= 30
  }
  w.label('Printed name of party waiving service of summons', LEFT, w.state.y - 66, 8); w.rule(LEFT, 280, w.state.y - 56)

  const d = writer(doc)
  d.state.y -= 20
  d.center('Duty to Avoid Unnecessary Expenses of Serving a Summons', 13)
  d.state.y -= 12
  d.paragraph('Rule 4 of the Federal Rules of Civil Procedure requires certain defendants to cooperate in saving unnecessary expenses of serving a summons and complaint. A defendant who is located in the United States and who fails to return a signed waiver of service requested by a plaintiff located in the United States will be required to pay the expenses of service, unless the defendant shows good cause for the failure.')
  d.paragraph("\"Good cause\" does not include a belief that the lawsuit is groundless, or that it has been brought in an improper venue, or that the court has no jurisdiction over this matter or over the defendant or the defendant's property.")
  d.paragraph('If the waiver is signed and returned, you can still make these and all other defenses and objections, but you cannot object to the absence of a summons or of service.')
  d.paragraph('If you waive service, then you must, within the time specified on the waiver form, serve an answer or a motion under Rule 12 on the plaintiff and file a copy with the court. By signing and returning the waiver form, you are allowed more time to respond than if a summons had been served.')
  return doc.pdf.save()
}

const escape = text => text.replace(/&/g, '&amp;').replace(/</g, '&lt;')

function letter() {
  const lines = [
    '{notice_date|long}', '',
    '{recipient_name}', '{defendant_address}', '',
    'Re: {plaintiff_name} v. {defendant_name}, No. {case_number}, {court_district}', '',
    'Dear {recipient_name}:', '',
    'A lawsuit naming {defendant_name} was filed in this court on {filed_on|long}. I am writing to ask you to waive formal service of the summons under Rule 4(d) of the Federal Rules of Civil Procedure.', '',
    'This envelope holds the request itself, a copy of the complaint, two copies of the waiver form, and a prepaid envelope. If you agree, please sign and date one waiver and return it within {defendant_abroad=Yes?60:30} days of the date of this letter. The second copy is yours to keep.', '',
    'Returning the waiver does not admit anything and does not give up any defense to the lawsuit itself. It gives you {defendant_abroad=Yes?90:60} days from the date of this letter to answer the complaint.', '',
    'Sincerely,', '', '', '',
    '{signer_name}', '{signer_role}', '{signer_address}', '{signer_email}', '{signer_phone}'
  ]
  const body = lines.map(line => `<w:p><w:pPr><w:spacing w:after="60"/></w:pPr>${line ? `<w:r><w:t xml:space="preserve">${escape(line)}</w:t></w:r>` : ''}</w:p>`).join('')
  const zip = new PizZip()
  const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
  zip.file('[Content_Types].xml', `${head}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>`)
  zip.file('_rels/.rels', `${head}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`)
  zip.file('word/_rels/document.xml.rels', `${head}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`)
  zip.file('word/styles.xml', `${head}<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/><w:sz w:val="24"/></w:rPr></w:rPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style></w:styles>`)
  zip.file('word/document.xml', `${head}<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr></w:body></w:document>`)
  return zip.generate({ type: 'uint8array', compression: 'DEFLATE' })
}

const files = {
  'notice.pdf': await notice(),
  'waiver.pdf': await waiver(),
  'cover-letter.docx': letter()
}
await mkdir('src/starters/files', { recursive: true })
for (const [name, bytes] of Object.entries(files)) await writeFile(`src/starters/files/${name}`, bytes)
await writeFile('src/starters/files.ts', `// Made by scripts/build-templates.mjs. Do not edit by hand.\n${Object.entries(files)
  .map(([name, bytes]) => `export const ${name.replace(/[-.](\w)/g, (_m, c) => c.toUpperCase())} =\n  '${Buffer.from(bytes).toString('base64')}'`).join('\n\n')}\n`)
console.log(Object.entries(files).map(([name, bytes]) => `${name} ${bytes.length}`).join('\n'))
