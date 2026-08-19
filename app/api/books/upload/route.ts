import { NextResponse } from 'next/server'
import { createHash } from 'node:crypto'
import { createClient } from '@/lib/supabase/server'

const MAX_BOOK_BYTES = 200 * 1024 * 1024
const QUOTA_BYTES = 5 * 1024 * 1024 * 1024

function isPdf(bytes: Uint8Array) { return new TextDecoder().decode(bytes.slice(0, 5)) === '%PDF-' }
function isZip(bytes: Uint8Array) { return bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04 }

function fail(message: string, status: number, code: string) {
  return NextResponse.json({ error: message, code }, { status })
}

export async function POST(request: Request) {
  const requestId = crypto.randomUUID()
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return fail('Sign in required.', 401, 'AUTH_REQUIRED')
    const form = await request.formData()
  const file = form.get('file')
  const title = String(form.get('title') ?? '').trim().slice(0, 240)
  if (!(file instanceof File)) return NextResponse.json({ error: 'Choose an ebook file.' }, { status: 400 })
  const name = file.name.toLowerCase()
  const format = name.endsWith('.pdf') ? 'pdf' : name.endsWith('.epub') ? 'epub' : null
  if (!format) return NextResponse.json({ error: 'Only PDF and EPUB books are supported.' }, { status: 415 })
  if (!title) return NextResponse.json({ error: 'A book title is required.' }, { status: 400 })
  if (file.size <= 0 || file.size > MAX_BOOK_BYTES) return NextResponse.json({ error: 'This book is too large. Maximum allowed size: 200 MB.' }, { status: 413 })
  const bytes = new Uint8Array(await file.arrayBuffer())
  if ((format === 'pdf' && !isPdf(bytes)) || (format === 'epub' && !isZip(bytes))) return NextResponse.json({ error: 'The file signature does not match a valid PDF or EPUB.' }, { status: 415 })
  const hash = createHash('sha256').update(bytes).digest('hex')
  const { data: duplicate } = await supabase.from('books').select('id').eq('user_id', user.id).eq('file_hash', hash).maybeSingle()
  if (duplicate) return NextResponse.json({ error: 'This book is already in your library.', bookId: duplicate.id }, { status: 409 })
  const { data: usage } = await supabase.from('storage_usage').select('bytes_used').eq('user_id', user.id).maybeSingle()
  if (Number(usage?.bytes_used ?? 0) + file.size > QUOTA_BYTES) return NextResponse.json({ error: 'You have reached your 5 GB book storage limit.' }, { status: 413 })
  const bookId = crypto.randomUUID()
  const path = `private/${user.id}/${bookId}/${crypto.randomUUID()}.${format}`
  const { error: uploadError } = await supabase.storage.from('books').upload(path, file, { contentType: format === 'pdf' ? 'application/pdf' : 'application/epub+zip', upsert: false })
  if (uploadError) return NextResponse.json({ error: 'Upload failed. Please try again.' }, { status: 502 })
  const { data: book, error: bookError } = await supabase.from('books').insert({ id: bookId, user_id: user.id, title, author: 'Uploaded book', format, file_path: path, file_size: file.size, file_hash: hash }).select().single()
  if (bookError) { await supabase.storage.from('books').remove([path]); return NextResponse.json({ error: 'Book metadata could not be saved.' }, { status: 500 }) }
  const { error: usageError } = await supabase.from('storage_usage').upsert({ user_id: user.id, bytes_used: Number(usage?.bytes_used ?? 0) + file.size, updated_at: new Date().toISOString() })
  if (usageError) {
    await supabase.from('books').delete().eq('id', bookId).eq('user_id', user.id)
    await supabase.storage.from('books').remove([path])
    console.error('[v0] upload storage usage update failed', { requestId, userId: user.id, code: usageError.code })
    return fail('Book metadata could not be finalized. Nothing was added to your library.', 500, 'USAGE_UPDATE_FAILED')
  }
  return NextResponse.json({ book })
  } catch (error) {
    console.error('[v0] upload request failed', { requestId, error: error instanceof Error ? error.message : 'unknown' })
    return fail('The upload could not be completed. Please try again.', 500, 'UPLOAD_FAILED')
  }
}
