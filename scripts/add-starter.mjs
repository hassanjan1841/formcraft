// Gives an account a ready-made intake, already published, and writes the SQL for it.
// Run: node scripts/add-starter.mjs owner@example.com waiver-of-service > /tmp/starter.sql
//      npx wrangler d1 execute formcraft --remote --file /tmp/starter.sql
// Running it twice changes nothing. An account that does not exist yet is made without a password.
import { randomUUID } from 'node:crypto'
import { writeFileSync, rmSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { build } from 'esbuild'

const [email, name, formId = name] = process.argv.slice(2)
if (!email || !name) throw new Error('Give an email address and the name of a starter.')

const bundle = `.starter-${process.pid}.mjs`
const { outputFiles } = await build({
  stdin: { contents: `export { starters } from './src/starters'\nexport { readPdfFields, readDocxFields } from './src/lib/flow/documents'`, resolveDir: '.' },
  bundle: true, platform: 'node', format: 'esm', write: false, alias: { '@': './src' },
  banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" }
})
writeFileSync(bundle, outputFiles[0].contents)
const { starters, readPdfFields, readDocxFields } = await import(pathToFileURL(bundle).href).finally(() => rmSync(bundle))

const starter = starters[name]
if (!starter) throw new Error(`Choose one of: ${Object.keys(starters).join(', ')}`)
const text = value => `'${String(value).replaceAll("'", "''")}'`
const json = value => text(JSON.stringify(value))
const now = Date.now()
const ids = new Map(starter.templates.map(template => [template.ref, randomUUID()]))
const flow = {
  ...starter.flow,
  products: starter.flow.products.map(p => p.documentIds ? { ...p, documentIds: p.documentIds.map(ref => ids.get(ref)) } : p)
}
const form = `(select id from forms where id = ${text(formId)} and created_at = ${now})`

console.log(`insert or ignore into users (id, email, created_at, updated_at) values (${text(randomUUID())}, ${text(email.toLowerCase())}, ${now}, ${now});`)
console.log(`insert or ignore into forms (id, user_id, title, schema, published, created_at, updated_at) select ${text(formId)}, id, ${text(starter.title)}, ${json({ fields: [], flow })}, 1, ${now}, ${now} from users where email = ${text(email.toLowerCase())};`)
for (const [index, template] of starter.templates.entries()) {
  const bytes = Buffer.from(template.base64, 'base64')
  const fields = template.kind === 'pdf' ? await readPdfFields(bytes) : readDocxFields(bytes)
  const mapping = template.kind === 'pdf' ? template.mapping : Object.fromEntries(fields.map(f => [f.name, `{${f.name}}`]))
  console.log(`insert into templates (id, form_id, name, kind, file, fields, mapping, created_at) select ${text(ids.get(template.ref))}, id, ${text(template.name)}, ${text(template.kind)}, x'${bytes.toString('hex')}', ${json(fields)}, ${json(mapping)}, ${now + index} from (select ${form} as id) where id is not null;`)
}
