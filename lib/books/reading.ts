import { createClient } from '@/lib/supabase/client'

const progressLog = (message: string, values: Record<string, unknown>) => {
  if (process.env.NODE_ENV === 'development') console.debug(`[PDF PROGRESS] ${message}`, values)
}

export async function getReadingProgress(bookId: string) {
  const supabase = createClient()
  const { data: auth, error: authError } = await supabase.auth.getUser()
  if (authError) throw authError
  if (!auth.user) { progressLog('LOAD skipped: no authenticated user', { bookId }); return null }
  const { data, error } = await supabase.from('reading_progress').select('progress,current_location,updated_at').eq('user_id', auth.user.id).eq('book_id', bookId).maybeSingle()
  progressLog('LOAD', { bookId, userId: auth.user.id, savedPage: data?.current_location ?? null, result: error ? 'error' : data ? 'found' : 'empty', error: error?.message ?? null })
  if (error) throw error
  return data ?? null
}

export async function saveReadingProgress(bookId: string, progress: number, location: string) {
  const supabase = createClient()
  const { data: auth, error: authError } = await supabase.auth.getUser()
  if (authError) throw authError
  if (!auth.user) { progressLog('SAVE skipped: no authenticated user', { bookId, location }); return }
  const payload = { user_id: auth.user.id, book_id: bookId, progress, current_location: location, updated_at: new Date().toISOString() }
  const { error } = await supabase.from('reading_progress').upsert(payload, { onConflict: 'user_id,book_id' })
  progressLog('SAVE', { bookId, userId: auth.user.id, page: location, progress, result: error ? 'error' : 'success', error: error?.message ?? null })
  if (error) throw error
}

export async function toggleBookmark(bookId: string, location: string, active: boolean) {
  const supabase = createClient()
  const { data: auth } = await supabase.auth.getUser()
  if (!auth.user) return
  if (active) await supabase.from('bookmarks').insert({ user_id: auth.user.id, book_id: bookId, location })
  else await supabase.from('bookmarks').delete().eq('user_id', auth.user.id).eq('book_id', bookId).eq('location', location)
}

export async function hasBookmark(bookId: string, location: string) {
  const supabase = createClient()
  const { data: auth } = await supabase.auth.getUser()
  if (!auth.user) return false
  const { data } = await supabase.from('bookmarks').select('id').eq('user_id', auth.user.id).eq('book_id', bookId).eq('location', location).maybeSingle()
  return Boolean(data)
}
