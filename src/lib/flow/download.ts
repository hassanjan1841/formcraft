const TYPES = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
}

export function downloadResponse(bytes: Uint8Array, name: string, kind: keyof typeof TYPES): Response {
  const safe = name.replace(/\.(pdf|docx)$/i, '').replace(/[^\w .-]+/g, ' ').trim() || 'document'
  return new Response(new Uint8Array(bytes), {
    headers: {
      'Content-Type': TYPES[kind],
      'Content-Disposition': `attachment; filename="${safe}.${kind}"`,
      'Cache-Control': 'private, no-store'
    }
  })
}
