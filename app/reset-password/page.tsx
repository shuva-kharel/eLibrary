'use client'

import Link from 'next/link'
import { FormEvent, useState } from 'react'
import { createClient } from '@/lib/supabase/client'

export default function ResetPasswordPage() {
  const [password, setPassword] = useState('')
  const [done, setDone] = useState(false)
  const [error, setError] = useState('')
  const submit = async (event: FormEvent) => {
    event.preventDefault(); setError('')
    if (password.length < 8) { setError('Use at least 8 characters.'); return }
    const { error: authError } = await createClient().auth.updateUser({ password })
    if (authError) setError('This reset link is invalid or expired.')
    else setDone(true)
  }
  return <main className="grid min-h-screen place-items-center bg-background px-6 text-foreground"><section className="w-full max-w-md rounded-2xl border border-border bg-card p-8"><p className="text-xs font-semibold uppercase tracking-[.2em] text-muted-foreground">Folio account</p><h1 className="mt-3 font-serif text-4xl tracking-[-.05em]">Choose a new password</h1>{done ? <p className="mt-6 text-sm leading-6 text-muted-foreground">Your password is updated. <Link href="/library" className="underline">Open your library</Link>.</p> : <form onSubmit={submit} className="mt-8 grid gap-5"><label className="grid gap-2 text-sm">New password<input required minLength={8} type="password" value={password} onChange={(event) => setPassword(event.target.value)} className="rounded-xl border border-border bg-background px-4 py-3 outline-none focus:border-foreground" /></label>{error ? <p className="text-sm text-destructive">{error}</p> : null}<button className="rounded-xl bg-foreground px-4 py-3 text-sm font-medium text-background">Update password</button></form>}</section></main>
}
