import { createClient } from '@/lib/supabase/client'

export type Collection = { id: string; name: string; book_count: number }

export async function listCollections(): Promise<Collection[]> {
  const supabase = createClient()
  const { data: auth } = await supabase.auth.getUser()
  if (!auth.user) return []
  const { data, error } = await supabase.from('collections').select('id,name,collection_books(book_id)').order('created_at', { ascending: true })
  if (error) throw error
  return (data ?? []).map((item) => ({ id: item.id, name: item.name, book_count: Array.isArray(item.collection_books) ? item.collection_books.length : 0 }))
}

export async function createCollection(name: string) {
  const supabase = createClient()
  const { data: auth } = await supabase.auth.getUser()
  if (!auth.user) throw new Error('Sign in to create collections.')
  const { data, error } = await supabase.from('collections').insert({ user_id: auth.user.id, name: name.trim() }).select('id,name').single()
  if (error) throw error
  return { ...data, book_count: 0 }
}

export async function deleteCollection(id: string) {
  const { error } = await createClient().from('collections').delete().eq('id', id)
  if (error) throw error
}
