'use client'

import { useState, useEffect, useCallback } from 'react'

type DraftProduct = {
  id: number
  productName: string
  genericName: string | null
  category: string | null
  subCategory: string | null
  description: string | null
  draftDescription: string | null
  previousDescription: string | null
  image: { url: string } | null
  company: { companyName: string } | null
}

export default function DraftReviewsPage() {
  const [products, setProducts] = useState<DraftProduct[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [filter, setFilter] = useState<'pending' | 'all' | 'undoable'>('all')
  const [selected, setSelected] = useState<Set<number>>(new Set())
  const [expandedId, setExpandedId] = useState<number | null>(null)
  const [editId, setEditId] = useState<number | null>(null)
  const [editHtml, setEditHtml] = useState('')
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const limit = 50

  const fetchDrafts = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch(`/api/admin/draft-reviews?page=${page}&limit=${limit}&filter=${filter}`)
      if (res.ok) {
        const data = await res.json()
        setProducts(data.products)
        setTotal(data.total)
      }
    } catch {} finally {
      setLoading(false)
    }
  }, [page, filter])

  useEffect(() => {
    fetchDrafts()
  }, [fetchDrafts])

  function toggleSelect(id: number) {
    setSelected(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function toggleSelectAll() {
    if (selected.size === products.length) {
      setSelected(new Set())
    } else {
      setSelected(new Set(products.map(p => p.id)))
    }
  }

  async function bulkAction(action: 'approve' | 'reject') {
    if (selected.size === 0) return
    const label = action === 'approve' ? 'approve' : 'reject'
    if (!confirm(`${label} ${selected.size} draft(s)?`)) return

    setLoading(true)
    setMessage('')
    try {
      const res = await fetch('/api/admin/draft-reviews', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, ids: [...selected] }),
      })
      const data = await res.json()
      if (res.ok) {
        setMessage(action === 'approve'
          ? `Approved ${data.approved} drafts`
          : `Rejected ${data.rejected} drafts`)
        setSelected(new Set())
        fetchDrafts()
      } else {
        setMessage(`Error: ${data.error}`)
      }
    } catch (e: any) {
      setMessage(`Error: ${e.message}`)
    } finally {
      setLoading(false)
    }
  }

  async function undoAction(ids: number[]) {
    if (ids.length === 0) return
    if (!confirm(`Undo ${ids.length} approval(s)? This restores the previous description.`)) return
    setLoading(true)
    setMessage('')
    try {
      const res = await fetch('/api/admin/draft-reviews', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'undo', ids }),
      })
      const data = await res.json()
      if (res.ok) {
        setMessage(`Undone ${data.undone} approval(s)`)
        setSelected(new Set())
        fetchDrafts()
      } else {
        setMessage(`Error: ${data.error}`)
      }
    } catch (e: any) {
      setMessage(`Error: ${e.message}`)
    } finally {
      setLoading(false)
    }
  }

  async function singleAction(id: number, action: 'approve' | 'reject') {
    setLoading(true)
    setMessage('')
    try {
      const res = await fetch('/api/admin/draft-reviews', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, ids: [id] }),
      })
      const data = await res.json()
      if (res.ok) {
        setMessage(action === 'approve' ? 'Draft approved' : 'Draft rejected')
        fetchDrafts()
      } else {
        setMessage(`Error: ${data.error}`)
      }
    } catch (e: any) {
      setMessage(`Error: ${e.message}`)
    } finally {
      setLoading(false)
    }
  }

  function startEdit(p: DraftProduct) {
    setEditId(p.id)
    setEditHtml(p.draftDescription || '')
  }

  async function saveEdit(id: number) {
    setLoading(true)
    try {
      const res = await fetch('/api/admin/draft-reviews', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'approve', ids: [id], editedHtml: editHtml }),
      })
      if (res.ok) {
        setMessage('Draft saved and approved')
        setEditId(null)
        fetchDrafts()
      }
    } catch {} finally {
      setLoading(false)
    }
  }

  const totalPages = Math.ceil(total / limit)

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <h1 className="text-2xl font-bold mb-4">Draft Description Reviews</h1>

      {message && (
        <div className={`mb-4 p-3 rounded text-sm ${message.startsWith('Error') ? 'bg-red-100 text-red-800' : 'bg-green-100 text-green-800'}`}>
          {message}
        </div>
      )}

      <div className="flex items-center gap-4 mb-4">
        <select
          value={filter}
          onChange={e => { setFilter(e.target.value as 'pending' | 'all'); setPage(1) }}
          className="border rounded px-3 py-1.5 text-sm"
        >
          <option value="all">All pending drafts</option>
          <option value="pending">New products only (no live description)</option>
          <option value="undoable">Recently approved (undoable)</option>
        </select>

        <span className="text-sm text-gray-600">{total} product{total !== 1 ? 's' : ''}</span>

        {selected.size > 0 && (
          <div className="flex gap-2 ml-auto">
            {filter === 'undoable' ? (
              <button
                onClick={() => undoAction([...selected])}
                disabled={loading}
                className="px-4 py-1.5 bg-amber-600 text-white text-sm rounded hover:bg-amber-700 disabled:opacity-50"
              >
                Undo selected ({selected.size})
              </button>
            ) : (
              <>
                <button
                  onClick={() => bulkAction('approve')}
                  disabled={loading}
                  className="px-4 py-1.5 bg-green-600 text-white text-sm rounded hover:bg-green-700 disabled:opacity-50"
                >
                  Approve selected ({selected.size})
                </button>
                <button
                  onClick={() => bulkAction('reject')}
                  disabled={loading}
                  className="px-4 py-1.5 bg-red-600 text-white text-sm rounded hover:bg-red-700 disabled:opacity-50"
                >
                  Reject selected ({selected.size})
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {loading && products.length === 0 && <p className="text-gray-500">Loading…</p>}

      <div className="border rounded-lg overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50">
            <tr>
              <th className="p-3 text-left w-10">
                <input
                  type="checkbox"
                  checked={products.length > 0 && selected.size === products.length}
                  onChange={toggleSelectAll}
                />
              </th>
              <th className="p-3 text-left">Product</th>
              <th className="p-3 text-left">Category</th>
              <th className="p-3 text-left">Company</th>
              <th className="p-3 text-left w-48">Actions</th>
            </tr>
          </thead>
          <tbody>
            {products.map(p => (
              <tr key={p.id} className="border-t hover:bg-gray-50">
                <td className="p-3">
                  <input
                    type="checkbox"
                    checked={selected.has(p.id)}
                    onChange={() => toggleSelect(p.id)}
                  />
                </td>
                <td className="p-3">
                  <button
                    onClick={() => setExpandedId(expandedId === p.id ? null : p.id)}
                    className="text-left hover:text-blue-600"
                  >
                    <div className="font-medium">#{p.id} {p.productName}</div>
                    <div className="text-xs text-gray-500 truncate max-w-md">
                      {p.genericName || '—'}
                    </div>
                  </button>
                </td>
                <td className="p-3 text-gray-600">
                  {p.category}{p.subCategory ? ` > ${p.subCategory}` : ''}
                </td>
                <td className="p-3 text-gray-600">{p.company?.companyName || '—'}</td>
                <td className="p-3">
                  <div className="flex gap-1.5">
                    {filter === 'undoable' ? (
                      <button
                        onClick={() => undoAction([p.id])}
                        disabled={loading}
                        className="px-2.5 py-1 bg-amber-100 text-amber-800 text-xs rounded hover:bg-amber-200"
                      >
                        Undo
                      </button>
                    ) : (
                      <>
                        <button
                          onClick={() => singleAction(p.id, 'approve')}
                          disabled={loading}
                          className="px-2.5 py-1 bg-green-100 text-green-800 text-xs rounded hover:bg-green-200"
                        >
                          Approve
                        </button>
                        <button
                          onClick={() => startEdit(p)}
                          className="px-2.5 py-1 bg-blue-100 text-blue-800 text-xs rounded hover:bg-blue-200"
                        >
                          Edit
                        </button>
                        <button
                          onClick={() => singleAction(p.id, 'reject')}
                          disabled={loading}
                          className="px-2.5 py-1 bg-red-100 text-red-800 text-xs rounded hover:bg-red-200"
                        >
                          Reject
                        </button>
                      </>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {products.length === 0 && !loading && (
              <tr>
                <td colSpan={5} className="p-6 text-center text-gray-500">
                  No drafts to review
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center gap-4 mt-4 justify-center">
          <button
            disabled={page <= 1}
            onClick={() => setPage(p => p - 1)}
            className="px-3 py-1 border rounded disabled:opacity-30"
          >
            ← Prev
          </button>
          <span className="text-sm text-gray-600">Page {page} of {totalPages}</span>
          <button
            disabled={page >= totalPages}
            onClick={() => setPage(p => p + 1)}
            className="px-3 py-1 border rounded disabled:opacity-30"
          >
            Next →
          </button>
        </div>
      )}

      {/* Expanded draft preview */}
      {expandedId && (() => {
        const p = products.find(x => x.id === expandedId)
        if (!p) return null
        return (
          <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4" onClick={() => setExpandedId(null)}>
            <div className="bg-white rounded-lg max-w-3xl w-full max-h-[90vh] overflow-y-auto p-6" onClick={e => e.stopPropagation()}>
              <div className="flex justify-between items-start mb-4">
                <h2 className="text-lg font-bold">#{p.id} {p.productName}</h2>
                <button onClick={() => setExpandedId(null)} className="text-gray-400 hover:text-gray-600 text-xl">×</button>
              </div>

              {p.description && (
                <div className="mb-4">
                  <h3 className="font-semibold text-sm text-gray-500 mb-1">Current live description</h3>
                  <div className="border rounded p-3 text-sm bg-gray-50 max-h-40 overflow-y-auto" dangerouslySetInnerHTML={{ __html: p.description }} />
                </div>
              )}

              <div>
                <h3 className="font-semibold text-sm text-green-700 mb-1">Draft description (proposed)</h3>
                <div className="border-2 border-green-200 rounded p-3 text-sm bg-green-50" dangerouslySetInnerHTML={{ __html: p.draftDescription || '' }} />
              </div>

              <div className="flex gap-2 mt-4 justify-end">
                <button onClick={() => { singleAction(p.id, 'approve'); setExpandedId(null) }} className="px-4 py-2 bg-green-600 text-white rounded hover:bg-green-700 text-sm">Approve</button>
                <button onClick={() => { startEdit(p); setExpandedId(null) }} className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 text-sm">Edit</button>
                <button onClick={() => { singleAction(p.id, 'reject'); setExpandedId(null) }} className="px-4 py-2 bg-red-600 text-white rounded hover:bg-red-700 text-sm">Reject</button>
              </div>
            </div>
          </div>
        )
      })()}

      {/* Edit modal */}
      {editId && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg max-w-4xl w-full max-h-[90vh] overflow-y-auto p-6">
            <div className="flex justify-between items-start mb-4">
              <h2 className="text-lg font-bold">Edit draft #{editId}</h2>
              <button onClick={() => setEditId(null)} className="text-gray-400 hover:text-gray-600 text-xl">×</button>
            </div>
            <textarea
              value={editHtml}
              onChange={e => setEditHtml(e.target.value)}
              rows={20}
              className="w-full border rounded p-3 font-mono text-sm"
            />
            <div className="mt-3">
              <h3 className="text-sm font-semibold mb-1 text-gray-500">Preview</h3>
              <div className="border rounded p-3 text-sm bg-gray-50 max-h-60 overflow-y-auto" dangerouslySetInnerHTML={{ __html: editHtml }} />
            </div>
            <div className="flex gap-2 mt-4 justify-end">
              <button onClick={() => setEditId(null)} className="px-4 py-2 border rounded text-sm">Cancel</button>
              <button onClick={() => saveEdit(editId)} className="px-4 py-2 bg-green-600 text-white rounded hover:bg-green-700 text-sm">Save & Approve</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
