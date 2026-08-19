import { NextResponse } from 'next/server'
import { createClient as createSupabaseClient } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'

async function getAdminClient() {
  const client = await createClient()
  const { data: { user } } = await client.auth.getUser()
  if (!user) return { error: NextResponse.json({ error: 'Sign in required.' }, { status: 401 }) }
  const { data: profile } = await client.from('profiles').select('role').eq('id', user.id).maybeSingle()
  if (profile?.role !== 'admin') return { error: NextResponse.json({ error: 'Forbidden.' }, { status: 403 }) }
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!key) return { error: NextResponse.json({ error: 'Admin service unavailable.' }, { status: 503 }) }
  return { admin: createSupabaseClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, { auth: { autoRefreshToken: false, persistSession: false } }) }
}

export async function GET() {
  const result = await getAdminClient()
  if ('error' in result) return result.error
  const { data, error } = await result.admin.from('books').select('id,title,author,format,is_public,is_featured,created_at,file_size,user_id').order('created_at', { ascending: false })
  if (error) return NextResponse.json({ error: 'Unable to load books.' }, { status: 500 })
  return NextResponse.json({ books: data ?? [] })
}

export async function PATCH(request: Request) {
  const result = await getAdminClient()
  if ('error' in result) return result.error
  const body = await request.json() as { id?: string; isPublic?: boolean }
  if (!body.id || typeof body.isPublic !== 'boolean') return NextResponse.json({ error: 'Invalid request.' }, { status: 400 })
  const { data: { user } } = await (await createClient()).auth.getUser()
  const { error } = await result.admin.from('books').update({ is_public: body.isPublic, published_at: body.isPublic ? new Date().toISOString() : null }).eq('id', body.id)
  if (error) return NextResponse.json({ error: 'Unable to update book.' }, { status: 500 })
  await result.admin.from('admin_audit_log').insert({ admin_user_id: user!.id, action: body.isPublic ? 'publish_book' : 'unpublish_book', target_book_id: body.id })
  return NextResponse.json({ ok: true })
}
