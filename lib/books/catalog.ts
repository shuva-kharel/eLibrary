import { createClient } from '@/lib/supabase/client'

type BookFormat = 'PDF' | 'EPUB'

export type CatalogBook = {
  id: string
  title: string
  author: string
  format: string
  description: string | null
  cover_url: string | null
  is_featured: boolean
  published_at: string | null
  file_path?: string | null
  public_file?: string
  category?: string
}

function normalizeFormat(value: unknown): BookFormat {
  const format = String(value ?? '').toUpperCase()
  if (format !== 'PDF' && format !== 'EPUB') throw new Error('Unsupported book format in public catalogue.')
  return format
}

function normalizePublicFile(value: unknown) {
  const raw = String(value ?? '')
  if (!raw.startsWith('/books/')) throw new Error('Public book paths must stay inside /books/.')
  return encodeURI(decodeURI(raw))
}

async function loadPublicManifest() {
  const response = await fetch('/books/manifest.json', { cache: 'no-store' })
  if (!response.ok) throw new Error(`Could not load public catalogue (${response.status}).`)
  const payload = await response.json()
  if (!Array.isArray(payload)) throw new Error('Public catalogue has an invalid shape.')
  return payload.filter((book) => book && typeof book.id === 'string' && typeof book.title === 'string' && typeof book.file === 'string').map((book) => ({
    id: book.id, title: book.title, author: book.author || 'Unknown author', format: normalizeFormat(book.format), description: null, cover_url: book.cover ?? null, is_featured: false, published_at: null, file_path: null, public_file: normalizePublicFile(book.file), category: book.category ?? 'Uncategorized',
  }))
}

export async function listCatalogBooks(query = '', category?: string) {
  const manifest = await loadPublicManifest()
  const normalized = query.trim().toLowerCase()
  return manifest.filter((book) => (!normalized || `${book.title} ${book.author}`.toLowerCase().includes(normalized)) && (!category || book.category === category)) as CatalogBook[]
}

export async function getCatalogBook(id: string) {
  const publicBook = (await loadPublicManifest()).find((book) => book.id === id)
  if (publicBook) return publicBook
  const { data, error } = await createClient().from('books').select('id,title,author,format,description,cover_url,is_featured,published_at,file_path').eq('id', id).eq('is_public', true).maybeSingle()
  if (error) throw error
  return data
}

export async function listCategories() {
  try {
    const { data, error } = await createClient().from('categories').select('id,name,slug').order('name')
    if (!error && data?.length) return data
  } catch {
    // Public catalogue remains available when the optional category table is unavailable.
  }
  const books = await loadPublicManifest()
  return Array.from(new Set(books.map((book) => book.category).filter(Boolean))).map((name) => ({ id: name!, name: name!, slug: name! }))
}

export async function searchCatalog(query: string) {
  return listCatalogBooks(query)
}
