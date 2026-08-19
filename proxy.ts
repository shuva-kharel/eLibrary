import { NextResponse, type NextRequest } from 'next/server'
import { updateSession } from '@/lib/supabase/proxy'

export async function proxy(request: NextRequest) {
  const response = await updateSession(request)
  if (['/library', '/collections', '/highlights', '/settings'].some((path) => request.nextUrl.pathname.startsWith(path))) {
    const { createClient } = await import('@/lib/supabase/server')
    const { data: { user } } = await (await createClient()).auth.getUser()
    if (!user) return NextResponse.redirect(new URL('/login', request.url))
  }
  return response
}

export const config = { matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'] }
