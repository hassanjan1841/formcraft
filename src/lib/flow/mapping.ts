import type { TemplateInfo } from '@/types/flow'

/** Links the obvious ones on upload: a file field named like an interview key gets that answer. */
export function suggestMapping(fields: TemplateInfo['fields'], keys: string[]): Record<string, string> {
  const normal = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '')
  const known = new Map(keys.map(key => [normal(key), key]))
  return Object.fromEntries(fields.flatMap(field => {
    const key = known.get(normal(field.name))
    return key ? [[field.name, field.type === 'checkbox' ? `{${key}=Yes}` : `{${key}}`]] : []
  }))
}
