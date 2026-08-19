import { NextResponse } from 'next/server'
import { createClient as createSupabaseClient } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'

export async function DELETE() {
  const userClient = await createClient()
  const { data: { user } } = await userClient.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Sign in required.' }, { status: 401 })
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!serviceKey) return NextResponse.json({ error: 'Account deletion is unavailable.' }, { status: 503 })
  const admin = createSupabaseClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } })
  const { data: files } = await admin.storage.from('books').list(`private/${user.id}`, { limit: 1000 })
  if (files?.length) await admin.storage.from('books').remove(files.map((file) => `private/${user.id}/${file.name}`))
  const { error } = await admin.auth.admin.deleteUser(user.id)
  if (error) return NextResponse.json({ error: 'Unable to delete account.' }, { status: 500 })
  return NextResponse.json({ ok: true })
}
