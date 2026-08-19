'use client'

import Link from 'next/link'
import { useParams } from 'next/navigation'
import { useCallback, useEffect, useRef, useState } from 'react'
import { getBookFileUrl } from '@/lib/books/supabase'
import { getCatalogBook } from '@/lib/books/catalog'
import { getReadingProgress, saveReadingProgress } from '@/lib/books/reading'
import { PdfReader } from '@/components/pdf-reader'

type ReaderTheme = 'normal' | 'sepia' | 'dim' | 'dark'
type Book = { title: string; author: string; format: string; file_path?: string | null; public_file?: string | null }
const fallback: Book = { title: 'Your book', author: 'Folio reader', format: 'PDF' }

function EpubReader({ fileUrl, bookId, initialLocation, onProgress }: { fileUrl: string; bookId: string; initialLocation?: string; onProgress: (location: string, percentage: number) => void }) {
  const rootRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let disposed = false
    import('epubjs').then(({ default: ePub }) => {
      if (disposed || !rootRef.current) return
      const epub = ePub(fileUrl)
      const rendition = epub.renderTo(rootRef.current, { width: '100%', height: '100%', spread: 'none' })
      rendition.display(initialLocation).catch(() => undefined)
      rendition.on('relocated', (location: { start?: { cfi?: string; percentage?: number } }) => { const cfi = location.start?.cfi; if (cfi) onProgress(cfi, location.start?.percentage ?? 0) })
      return () => rendition.destroy()
    }).catch(() => undefined)
    return () => { disposed = true }
  }, [bookId, fileUrl, initialLocation, onProgress])
  return <main className="reader-app reader-theme-dim"><header className="reader-topbar reader-chrome-visible"><Link href="/library" aria-label="Back to library" className="reader-icon-button">←</Link><div className="min-w-0"><p className="truncate text-sm font-medium">EPUB reader</p><p className="text-xs opacity-55">Paginated document</p></div></header><div ref={rootRef} className="reader-epub-viewport" /></main>
}

export default function ReaderPage() {
  const { bookId } = useParams<{ bookId: string }>()
  const [book, setBook] = useState<Book>(fallback)
  const [fileUrl, setFileUrl] = useState('')
  const [initialPage, setInitialPage] = useState(1)
  const [initialLocation, setInitialLocation] = useState<string>()
  const [theme, setTheme] = useState<ReaderTheme>('dim')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    async function load() {
      try {
        const { createClient } = await import('@/lib/supabase/client')
        const supabase = createClient()
        const [{ data }, catalogBook, saved] = await Promise.all([
          supabase.from('books').select('title,author,format,file_path').eq('id', bookId).maybeSingle(),
          getCatalogBook(bookId),
          getReadingProgress(bookId),
        ])
        if (!active) return
        const resolved = (data ?? catalogBook) as Book | null
        if (!resolved) throw new Error('This book could not be found.')
        setBook(resolved)
        if (resolved.file_path) setFileUrl(await getBookFileUrl(resolved.file_path))
        else if (resolved.public_file) setFileUrl(resolved.public_file)
        const location = saved?.current_location ?? ''
        setInitialLocation(location.startsWith('page-') ? undefined : location || undefined)
        const savedPage = location.startsWith('page-') ? Number(location.slice(5)) : 1
        setInitialPage(Number.isFinite(savedPage) ? Math.max(1, Math.floor(savedPage)) : 1)
        setTheme((window.localStorage.getItem(`folio-theme:${bookId}`) as ReaderTheme) || 'dim')
      } catch (loadError) { if (active) setError(loadError instanceof Error ? loadError.message : 'Unable to open this book.') }
      finally { if (active) setLoading(false) }
    }
    load()
    return () => { active = false }
  }, [bookId])

  const pdfSaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const pendingPdfProgress = useRef<{ page: number; total: number } | null>(null)
  const flushPdfProgress = useCallback(() => {
    const pending = pendingPdfProgress.current
    if (!pending) return
    pendingPdfProgress.current = null
    const { page, total } = pending
    saveReadingProgress(bookId, total > 1 ? (page - 1) / (total - 1) : 0, `page-${page}`).catch((error) => { if (process.env.NODE_ENV === 'development') console.debug('[PDF PROGRESS SAVE] failed', { bookId, page, error: error instanceof Error ? error.message : error }) })
  }, [bookId])
  const handlePdfPage = useCallback((page: number, total: number) => {
    pendingPdfProgress.current = { page, total }
    if (pdfSaveTimer.current) clearTimeout(pdfSaveTimer.current)
    pdfSaveTimer.current = setTimeout(flushPdfProgress, 350)
  }, [flushPdfProgress])
  useEffect(() => () => { if (pdfSaveTimer.current) clearTimeout(pdfSaveTimer.current); flushPdfProgress() }, [flushPdfProgress])
  const handleEpubProgress = useCallback((location: string, percentage: number) => { saveReadingProgress(bookId, percentage, location).catch(() => undefined) }, [bookId])
  const changeTheme = () => { const next: ReaderTheme = theme === 'dim' ? 'dark' : theme === 'dark' ? 'sepia' : theme === 'sepia' ? 'normal' : 'dim'; setTheme(next); window.localStorage.setItem(`folio-theme:${bookId}`, next) }

  if (loading) return <main className="reader-app reader-theme-dim grid place-items-center text-sm opacity-60">Opening your book…</main>
  if (error || !fileUrl) return <main className="reader-app reader-theme-dim grid place-items-center p-6 text-center"><div><p className="font-medium">This book could not be opened</p><p className="mt-2 max-w-md text-sm opacity-60">{error || 'The book file is unavailable.'}</p><Link href="/library" className="mt-6 inline-flex rounded-lg bg-current px-4 py-2 text-sm text-background">Back to library</Link></div></main>
  if (book.format.toLowerCase() === 'epub') return <EpubReader fileUrl={fileUrl} bookId={bookId} initialLocation={initialLocation} onProgress={handleEpubProgress} />
  return <PdfReader bookId={bookId} title={book.title} fileUrl={fileUrl} theme={theme} onThemeChange={changeTheme} initialPage={initialPage} onPageChange={handlePdfPage} />
}
