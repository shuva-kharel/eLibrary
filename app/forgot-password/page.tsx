'use client'

import Link from 'next/link'
import { FormEvent, useState } from 'react'
import { createClient } from '@/lib/supabase/client'

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const [error, setError] = useState('')
  const submit = async (event: FormEvent) => {
    event.preventDefault(); setError('')
    const { error: authError } = await createClient().auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/reset-password` })
    if (authError) setError('We could not send that reset email. Please check the address and try again.')
    else setSent(true)
  }
  return <main className="grid min-h-screen place-items-center bg-background px-6 text-foreground"><section className="w-full max-w-md rounded-2xl border border-border bg-card p-8"><p className="text-xs font-semibold uppercase tracking-[.2em] text-muted-foreground">Folio account</p><h1 className="mt-3 font-serif text-4xl tracking-[-.05em]">Reset your password</h1>{sent ? <p className="mt-6 text-sm leading-6 text-muted-foreground">If an account exists for that email, a reset link is on its way.</p> : <form onSubmit={submit} className="mt-8 grid gap-5"><label className="grid gap-2 text-sm">Email<input required type="email" value={email} onChange={(event) => setEmail(event.target.value)} className="rounded-xl border border-border bg-background px-4 py-3 outline-none focus:border-foreground" /></label>{error ? <p className="text-sm text-destructive">{error}</p> : null}<button className="rounded-xl bg-foreground px-4 py-3 text-sm font-medium text-background">Send reset link</button></form>}<Link href="/login" className="mt-6 inline-block text-sm text-muted-foreground underline underline-offset-4">Back to sign in</Link></section></main>
}
