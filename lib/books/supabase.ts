import { createClient } from '@/lib/supabase/client'

const MAX_BOOK_BYTES = 50 * 1024 * 1024

export async function uploadBookFile(userId: string, file: File) {
  const lowerName = file.name.toLowerCase()
  const format = lowerName.endsWith('.pdf') ? 'pdf' : lowerName.endsWith('.epub') ? 'epub' : null
  if (!format) throw new Error('Only PDF and EPUB files are supported.')
  if (file.size <= 0 || file.size > MAX_BOOK_BYTES) throw new Error('Books must be between 1 byte and 50 MB.')
  const supabase = createClient()
  const path = `${userId}/${crypto.randomUUID()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, '-').slice(-160)}`
  const { error: uploadError } = await supabase.storage.from('books').upload(path, file, { contentType: format === 'pdf' ? 'application/pdf' : 'application/epub+zip', upsert: false })
  if (uploadError) throw uploadError
  return path
}

export async function createBookRecord(userId: string, file: File, title: string, filePath: string) {
  const supabase = createClient()
  const format = file.name.toLowerCase().endsWith('.pdf') ? 'pdf' : file.name.toLowerCase().endsWith('.epub') ? 'epub' : null
  if (!format) throw new Error('Only PDF and EPUB files are supported.')
  const safeTitle = title.trim().slice(0, 240)
  if (!safeTitle) throw new Error('A book title is required.')
  const { data, error } = await supabase.from('books').insert({ user_id: userId, title: safeTitle, author: 'Uploaded book', format, file_path: filePath }).select().single()
  if (error) throw error
  return data
}

export async function listUserBooks() {
  const supabase = createClient()
  const { data: auth } = await supabase.auth.getUser()
  if (!auth.user) return []
  const [{ data: owned, error: ownedError }, { data: saved, error: savedError }] = await Promise.all([
    supabase.from('books').select('id,title,author,format,file_path').eq('user_id', auth.user.id).order('created_at', { ascending: false }),
    supabase.from('library_books').select('book_id').eq('user_id', auth.user.id),
  ])
  if (ownedError) throw ownedError
  if (savedError) throw savedError
  const savedIds = new Set((saved ?? []).map((row) => row.book_id))
  if (!savedIds.size) return (owned ?? []).map((book) => ({ ...book, source: 'user' as const }))
  const manifestResponse = await fetch('/books/manifest.json', { cache: 'no-store' })
  if (!manifestResponse.ok) throw new Error('Unable to load your saved catalogue books.')
  const manifest = await manifestResponse.json() as Array<{ id: string; title: string; author?: string; format: string; file: string; cover?: string; category?: string }>
  const savedBooks = manifest.filter((book) => savedIds.has(book.id)).map((book) => ({ id: book.id, title: book.title, author: book.author ?? 'Unknown author', format: book.format.toLowerCase(), file_path: null, public_file: book.file, cover: book.cover, category: book.category, source: 'public' as const }))
  return [...(owned ?? []).map((book) => ({ ...book, source: 'user' as const })), ...savedBooks]
}

export async function getBookFileUrl(path: string) {
  const { data, error } = await createClient().storage.from('books').createSignedUrl(path, 3600)
  if (error) throw error
  return data.signedUrl
}
