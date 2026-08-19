import { createClient } from '@/lib/supabase/client'

export type UserProfile = {
  id: string
  display_name: string | null
  avatar_url: string | null
  bio: string | null
  role: string
  preferences: Record<string, unknown>
}

export async function getProfile() {
  const supabase = createClient()
  const { data: auth } = await supabase.auth.getUser()
  if (!auth.user) return null
  const { data, error } = await supabase.from('profiles').select('id,display_name,avatar_url,bio,role,preferences').eq('id', auth.user.id).maybeSingle()
  if (error) throw error
  return data as UserProfile | null
}

export async function saveProfile(input: { display_name?: string | null; bio?: string | null; preferences?: Record<string, unknown> }) {
  const supabase = createClient()
  const { data: auth } = await supabase.auth.getUser()
  if (!auth.user) throw new Error('Sign in required')
  const { data, error } = await supabase.from('profiles').upsert({ id: auth.user.id, ...input, updated_at: new Date().toISOString() }, { onConflict: 'id' }).select('id,display_name,avatar_url,bio,role,preferences').single()
  if (error) throw error
  return data as UserProfile
}

export async function addBookToLibrary(bookId: string) {
  const supabase = createClient()
  const { data: auth } = await supabase.auth.getUser()
  if (!auth.user) throw new Error('Sign in required')
  const { error } = await supabase.from('library_books').upsert({ user_id: auth.user.id, book_id: bookId, status: 'saved', updated_at: new Date().toISOString() }, { onConflict: 'user_id,book_id' })
  if (error) throw error
}

export async function removeBookFromLibrary(bookId: string) {
  const supabase = createClient()
  const { data: auth } = await supabase.auth.getUser()
  if (!auth.user) throw new Error('Sign in required')
  const { error } = await supabase.from('library_books').delete().eq('user_id', auth.user.id).eq('book_id', bookId)
  if (error) throw error
}

export async function getLibraryBookIds() {
  const supabase = createClient()
  const { data: auth } = await supabase.auth.getUser()
  if (!auth.user) return []
  const { data, error } = await supabase.from('library_books').select('book_id').eq('user_id', auth.user.id)
  if (error) throw error
  return (data ?? []).map((row) => row.book_id)
}
