'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'

export function AuthControls() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [userEmail, setUserEmail] = useState<string | null>(null)
  const [message, setMessage] = useState('')
  const [open, setOpen] = useState(false)
  useEffect(() => {
    const supabase = createClient()
    supabase.auth.getUser().then(({ data }) => setUserEmail(data.user?.email ?? null))
    const { data } = supabase.auth.onAuthStateChange((_event, session) => setUserEmail(session?.user?.email ?? null))
    return () => data.subscription.unsubscribe()
  }, [])
  async function submit() {
    const supabase = createClient()
    const { data, error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) { setMessage(error.message.toLowerCase().includes('confirm') ? 'Please confirm your email first.' : 'Invalid email or password.'); return }
    setUserEmail(data.user?.email ?? email); setOpen(false); setMessage('')
  }
  async function signOut() { await createClient().auth.signOut(); setUserEmail(null) }
  if (userEmail) return <button onClick={signOut} className="rounded-lg border border-border px-3 py-2 text-xs text-muted-foreground hover:bg-secondary">Sign out</button>
  return <><button onClick={() => setOpen(true)} className="rounded-lg border border-border px-3 py-2 text-xs font-medium hover:bg-secondary">Sign in</button>{open && <div role="dialog" aria-modal="true" className="fixed inset-0 z-30 grid place-items-center bg-foreground/30 p-5 backdrop-blur-sm"><div className="w-full max-w-sm rounded-2xl border border-border bg-card p-6 shadow-2xl"><div className="flex items-start justify-between"><div><p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">Your folio</p><h2 className="mt-2 text-xl font-semibold">Sign in to sync</h2></div><button onClick={() => setOpen(false)} aria-label="Close sign in" className="text-xl text-muted-foreground">×</button></div><div className="mt-6 flex flex-col gap-3"><input aria-label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" className="h-10 rounded-lg border border-border bg-background px-3 outline-none" /><input aria-label="Password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password" className="h-10 rounded-lg border border-border bg-background px-3 outline-none" /><button onClick={submit} className="rounded-lg bg-primary py-2.5 text-sm font-medium text-primary-foreground">Continue</button><div className="flex justify-between text-xs"><Link href="/forgot-password" onClick={() => setOpen(false)} className="text-muted-foreground underline underline-offset-4">Forgot password?</Link><Link href="/signup" onClick={() => setOpen(false)} className="text-muted-foreground underline underline-offset-4">Create account</Link></div>{message && <p role="status" className="text-sm text-destructive">{message}</p>}<p className="text-xs leading-5 text-muted-foreground">Your library, settings, progress, and collections sync wherever you sign in.</p></div></div></div>}</>
}
export default AuthControls
