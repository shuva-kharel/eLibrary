'use client'

import Link from 'next/link'
import { useParams } from 'next/navigation'
import { useEffect, useState } from 'react'
import { ArrowLeft, BookOpen, Bookmark, Play } from 'lucide-react'
import { getCatalogBook } from '@/lib/books/catalog'
import { addBookToLibrary, getLibraryBookIds } from '@/lib/account/data'

export default function BookDetailPage() {
  const { bookId } = useParams<{ bookId: string }>()
  const [book, setBook] = useState<Awaited<ReturnType<typeof getCatalogBook>>>(null)
  const [loading, setLoading] = useState(true)
  const [inLibrary, setInLibrary] = useState(false)
  const [saving, setSaving] = useState(false)
  useEffect(() => {
    getCatalogBook(bookId).then(setBook).finally(() => setLoading(false))
    getLibraryBookIds().then((ids) => setInLibrary(ids.includes(bookId))).catch(() => undefined)
  }, [bookId])
  const saveToLibrary = async () => {
    setSaving(true)
    try { await addBookToLibrary(bookId); setInLibrary(true) } finally { setSaving(false) }
  }
  if (loading) return <main className="grid min-h-screen place-items-center bg-background text-muted-foreground">Loading book…</main>
  if (!book) return <main className="grid min-h-screen place-items-center bg-background"><div className="text-center"><h1 className="text-2xl font-semibold">Book not found</h1><Link href="/explore" className="mt-4 inline-block text-sm underline">Return to explore</Link></div></main>
  return <main className="min-h-screen bg-background text-foreground"><header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-6"><Link href="/explore" className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" />Back to explore</Link><Link href="/" className="flex items-center gap-2 font-semibold"><span className="grid size-8 place-items-center rounded-lg bg-primary text-primary-foreground"><BookOpen className="size-4" /></span>folio</Link></header><section className="mx-auto grid max-w-6xl gap-12 px-6 pb-24 pt-10 md:grid-cols-[280px_1fr] md:items-start md:pt-24"><div className="flex h-[390px] w-[260px] flex-col justify-between rounded-sm bg-primary p-7 text-primary-foreground shadow-[12px_14px_0_rgba(38,42,44,0.12)]"><span className="text-xs uppercase tracking-[0.2em]">{book.format}</span><span className="text-4xl font-semibold leading-tight tracking-[-0.06em]">{book.title}</span><span className="border-t border-current/25 pt-3 text-xs uppercase tracking-[0.16em]">{book.author}</span></div><div className="max-w-2xl"><p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">{book.format} · Folio catalogue</p><h1 className="mt-5 text-balance text-5xl font-semibold tracking-[-0.06em] sm:text-7xl">{book.title}</h1><p className="mt-3 text-xl text-muted-foreground">{book.author}</p><p className="mt-8 text-lg leading-8 text-muted-foreground">{book.description ?? 'A thoughtful book for a slower, more attentive reading practice.'}</p><div className="mt-10 flex flex-wrap gap-3"><Link href={`/read/${book.id}`} className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-3 font-medium text-primary-foreground"><Play className="size-4" />Read now</Link><button onClick={saveToLibrary} disabled={inLibrary || saving} className="inline-flex items-center gap-2 rounded-xl border border-border bg-card px-5 py-3 font-medium disabled:cursor-not-allowed disabled:opacity-60"><Bookmark className="size-4" />{inLibrary ? 'Saved to library' : saving ? 'Saving…' : 'Save to library'}</button></div></div></section></main>
}
