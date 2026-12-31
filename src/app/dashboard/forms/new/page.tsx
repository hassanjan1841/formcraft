'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import toast from '@/lib/toast'
import { FieldPalette } from '@/components/builder/FieldPalette'
import { Canvas } from '@/components/builder/Canvas'
import { PropertiesPanel } from '@/components/builder/PropertiesPanel'
import { FormField, FieldType } from '@/types/form'
import { createField } from '@/lib/form-schema'

export default function NewFormPage() {
  const [title, setTitle] = useState('Untitled Form')
  const [fields, setFields] = useState<FormField[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const router = useRouter()

  const selectedField = fields.find(f => f.id === selectedId) || null

  function handleAddField(type: FieldType) {
    const newField = createField(type)
    setFields([...fields, newField])
    setSelectedId(newField.id)
  }

  function handleAddFields(newFields: FormField[]) {
    setFields([...fields, ...newFields])
    if (newFields.length > 0) {
      setSelectedId(newFields[newFields.length - 1].id)
    }
  }

  function handleReplaceFields(newFields: FormField[]) {
    setFields(newFields)
    if (newFields.length > 0) {
      setSelectedId(newFields[newFields.length - 1].id)
    }
  }

  function handleUpdateField(updated: FormField) {
    setFields(fields.map(f => (f.id === updated.id ? updated : f)))
  }

  function handleDeleteField(id: string) {
    setFields(fields.filter(f => f.id !== id))
    if (selectedId === id) setSelectedId(null)
  }

  async function handleSave(publish = false) {
    setSaving(true)
    const res = await fetch('/api/forms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'create', title, schema: { fields }, published: publish })
    })
    if (!res.ok) {
      toast.error('Failed to save form')
      setSaving(false)
      return
    }
    const form: { id: string } = await res.json()
    toast.success(publish ? 'Form published!' : 'Form saved!')
    router.push(`/dashboard/forms/${form.id}`)
    setSaving(false)
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white border-b border-slate-200 px-6 py-4 flex justify-between items-center sticky top-0 z-10">
        <Link href="/dashboard" className="text-slate-600 hover:text-slate-900 font-medium flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-slate-100 transition-all">
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
          Back
        </Link>
        <div className="flex items-center gap-4">
          <input
            type="text"
            value={title}
            onChange={e => setTitle(e.target.value)}
            placeholder="Form title..."
            className="text-xl font-semibold bg-transparent border-b-2 border-transparent focus:border-blue-500 outline-none px-3 py-1.5 min-w-[200px] transition-all placeholder:text-slate-400"
          />
          <button
            onClick={() => handleSave(false)}
            disabled={saving}
            className="bg-slate-100 text-slate-700 px-5 py-2.5 rounded-xl hover:bg-slate-200 disabled:opacity-50 font-medium transition-all"
          >
            {saving ? (
              <span className="flex items-center gap-2">
                <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
                Saving...
              </span>
            ) : 'Save Draft'}
          </button>
          <button
            onClick={() => handleSave(true)}
            disabled={saving}
            className="bg-gradient-to-r from-green-500 to-emerald-500 text-white px-5 py-2.5 rounded-xl hover:from-green-600 hover:to-emerald-600 disabled:opacity-50 font-medium hover:shadow-lg hover:shadow-green-500/25 hover:-translate-y-0.5 transition-all"
          >
            Publish
          </button>
        </div>
      </header>

      <main className="p-6 flex gap-6">
        <FieldPalette onAdd={handleAddField} onAddFields={handleAddFields} onReplaceFields={handleReplaceFields} />
        <Canvas
          fields={fields}
          onSelect={setSelectedId}
          selectedId={selectedId}
          onReorder={setFields}
        />
        <div className="space-y-4">
          <PropertiesPanel field={selectedField} onUpdate={handleUpdateField} />
          {selectedId && (
            <button
              onClick={() => handleDeleteField(selectedId)}
              className="w-72 flex items-center justify-center gap-2 bg-red-50 text-red-600 p-3 rounded-xl border border-red-200 hover:bg-red-100 transition-all font-medium"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
              </svg>
              Delete Field
            </button>
          )}
        </div>
      </main>
    </div>
  )
}