'use client'

import dynamic from 'next/dynamic'
import Link from 'next/link'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ChevronLeft, ChevronRight, FileText, Maximize2, Minimize2, PanelRight, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react'
import 'react-pdf/dist/Page/TextLayer.css'
import 'react-pdf/dist/Page/AnnotationLayer.css'

const PdfDocument = dynamic(() => import('react-pdf').then((module) => module.Document), { ssr: false })
const PdfPage = dynamic(() => import('react-pdf').then((module) => module.Page), { ssr: false })

type ReaderTheme = 'normal' | 'sepia' | 'dim' | 'dark'
type ReaderLayout = 'single' | 'double' | 'continuous'
type PdfReaderProps = { bookId: string; title: string; fileUrl: string; theme: string; onThemeChange: () => void; initialPage: number; onPageChange: (page: number, total: number) => void }

const MIN_ZOOM = 0.5
const MAX_ZOOM = 4
const clamp = (value: number, min = MIN_ZOOM, max = MAX_ZOOM) => Math.min(max, Math.max(min, value))

export function PdfReader({ bookId, title, fileUrl, theme, onThemeChange, initialPage, onPageChange }: PdfReaderProps) {
  const readerRef = useRef<HTMLElement>(null)
  const viewportRef = useRef<HTMLDivElement>(null)
  const pageRefs = useRef(new Map<number, HTMLDivElement>())
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const pinchStart = useRef<{ distance: number; zoom: number } | null>(null)
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [pdfReady, setPdfReady] = useState(false)
  const [numPages, setNumPages] = useState(0)
  const [page, setPage] = useState(initialPage)
  const [restored, setRestored] = useState(false)
  const restorationTarget = useRef(Math.max(1, initialPage))
  const restorationFrame = useRef<number | null>(null)
  const [zoom, setZoom] = useState(1)
  const [fitMode, setFitMode] = useState<'page' | 'width' | 'custom'>('page')
  const [readerTheme, setReaderTheme] = useState<ReaderTheme>((theme as ReaderTheme) || 'normal')
  const [layout, setLayout] = useState<ReaderLayout>('continuous')
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [reducedMotion, setReducedMotion] = useState(false)
  const [viewportSize, setViewportSize] = useState({ width: 0, height: 0 })
  const [chrome, setChrome] = useState(true)
  const [contentsOpen, setContentsOpen] = useState(false)
  const [fullscreen, setFullscreen] = useState(false)
  const [pageInput, setPageInput] = useState(String(initialPage))
  const [outline, setOutline] = useState<Array<{ title: string; page?: number }>>([])
  const [error, setError] = useState('')

  useEffect(() => {
    const stored = window.localStorage.getItem(`folio-reader:${bookId}`)
    if (stored) {
      try {
        const preferences = JSON.parse(stored) as Partial<{ theme: ReaderTheme; layout: ReaderLayout; zoom: number; fitMode: 'page' | 'width' | 'custom' }>
        if (preferences.theme) setReaderTheme(preferences.theme)
        if (preferences.layout) setLayout(preferences.layout)
        if (typeof preferences.zoom === 'number') setZoom(clamp(preferences.zoom))
        if (preferences.fitMode) setFitMode(preferences.fitMode)
      } catch { /* ignore stale reader preferences */ }
    }
    setReducedMotion(window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  }, [bookId])

  useEffect(() => {
    window.localStorage.setItem(`folio-reader:${bookId}`, JSON.stringify({ theme: readerTheme, layout, zoom, fitMode }))
  }, [bookId, readerTheme, layout, zoom, fitMode])

  useEffect(() => {
    const html = document.documentElement
    const body = document.body
    const previous = { html: html.style.overflow, body: body.style.overflow }
    html.style.overflow = 'hidden'
    body.style.overflow = 'hidden'
    return () => { html.style.overflow = previous.html; body.style.overflow = previous.body }
  }, [])

  useEffect(() => {
    import('react-pdf').then(({ pdfjs }) => { pdfjs.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`; setPdfReady(true) }).catch(() => setError('PDF support could not be loaded.'))
  }, [])

  useEffect(() => {
    const update = () => setViewportSize({ width: viewportRef.current?.clientWidth ?? window.innerWidth, height: viewportRef.current?.clientHeight ?? window.innerHeight })
    update()
    const observer = new ResizeObserver(update)
    if (viewportRef.current) observer.observe(viewportRef.current)
    window.addEventListener('fullscreenchange', update)
    return () => { observer.disconnect(); window.removeEventListener('fullscreenchange', update) }
  }, [])

  const fitPageZoom = useMemo(() => {
    const pageRatio = 0.707
    const availableWidth = Math.max(240, viewportSize.width - 48)
    const availableHeight = Math.max(240, viewportSize.height - 48)
    return fitMode === 'width' ? availableWidth / 612 : Math.min(availableWidth / 612, availableHeight / (612 / pageRatio))
  }, [fitMode, viewportSize])
  const displayZoom = fitMode === 'page' || fitMode === 'width' ? fitPageZoom : zoom
  const isMobile = viewportSize.width > 0 && viewportSize.width < 760
  const effectiveLayout: ReaderLayout = layout === 'double' && isMobile ? 'single' : layout
  const pageWidth = Math.max(220, Math.round(612 * displayZoom))
  const spreadWidth = effectiveLayout === 'double' ? pageWidth * 2 + 16 : pageWidth
  const visiblePages = useMemo(() => {
    const current = Math.max(1, Math.min(numPages || 1, restored ? page : restorationTarget.current))
    const radius = effectiveLayout === 'double' ? 3 : 2
    return Array.from({ length: numPages || 1 }, (_, index) => index + 1).filter((value) => Math.abs(value - current) <= radius)
  }, [effectiveLayout, numPages, page, restored])

  const revealChrome = useCallback(() => {
    setChrome(true)
    if (hideTimer.current) clearTimeout(hideTimer.current)
    hideTimer.current = setTimeout(() => setChrome(false), 3200)
  }, [])
  useEffect(() => () => { if (hideTimer.current) clearTimeout(hideTimer.current) }, [])

  const jumpTo = useCallback((next: number) => {
    const safe = Math.max(1, Math.min(numPages || 1, Math.round(next)))
    setPage(safe); setPageInput(String(safe)); revealChrome()
    const node = pageRefs.current.get(safe)
    if (node) node.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'center' })
    onPageChange(safe, numPages)
  }, [numPages, onPageChange, revealChrome])

  useEffect(() => {
    if (!viewportRef.current || !numPages || !restored) return
    const observer = new IntersectionObserver((entries) => {
      const best = entries.filter((entry) => entry.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0]
      if (!best) return
      const next = Number((best.target as HTMLElement).dataset.page)
      if (process.env.NODE_ENV === 'development') console.debug('[PDF PAGE OBSERVER]', { detectedPage: next, restoring: !restored, previousPage: page })
      if (next && next !== page) { setPage(next); setPageInput(String(next)); onPageChange(next, numPages) }
    }, { root: viewportRef.current, threshold: [0.5, 0.75] })
    pageRefs.current.forEach((node) => observer.observe(node))
    return () => observer.disconnect()
  }, [numPages, onPageChange, page, visiblePages])

  useEffect(() => {
    if (!numPages || restored) return
    const target = Math.max(1, Math.min(numPages, restorationTarget.current))
    setPage(target)
    setPageInput(String(target))
    const restore = () => {
      const node = pageRefs.current.get(target)
      const viewport = viewportRef.current
      if (!node || !viewport) {
        restorationFrame.current = requestAnimationFrame(restore)
        return
      }
      const scrollTop = Math.max(0, node.offsetTop - (viewport.clientHeight - node.offsetHeight) / 2)
      viewport.scrollTo({ top: scrollTop, behavior: 'auto' })
      if (process.env.NODE_ENV === 'development') console.debug('[PDF PROGRESS RESTORE]', { targetPage: target, targetElementFound: true, scrollTop, restorationComplete: true })
      setRestored(true)
      onPageChange(target, numPages)
    }
    restorationFrame.current = requestAnimationFrame(restore)
    return () => { if (restorationFrame.current) cancelAnimationFrame(restorationFrame.current) }
  }, [numPages, onPageChange, restored])

  useEffect(() => {
    const keydown = (event: KeyboardEvent) => {
      if ((event.target as HTMLElement).matches('input,textarea,select')) return
      if (event.key === 'ArrowRight' || event.key === 'PageDown') { event.preventDefault(); jumpTo(page + 1) }
      if (event.key === 'ArrowLeft' || event.key === 'PageUp') { event.preventDefault(); jumpTo(page - 1) }
      if (event.key === '+' || event.key === '=') { event.preventDefault(); setFitMode('custom'); setZoom((value) => clamp(value + 0.1, MIN_ZOOM, MAX_ZOOM)); revealChrome() }
      if (event.key === '-') { event.preventDefault(); setFitMode('custom'); setZoom((value) => clamp(value - 0.1, MIN_ZOOM, MAX_ZOOM)); revealChrome() }
      if (event.key === 'Escape' && document.fullscreenElement) document.exitFullscreen()
    }
    window.addEventListener('keydown', keydown)
    return () => window.removeEventListener('keydown', keydown)
  }, [jumpTo, page, revealChrome])

  useEffect(() => {
    const viewport = viewportRef.current
    if (!viewport) return
    const wheel = (event: WheelEvent) => {
      if (!event.ctrlKey) return
      event.preventDefault()
      const rect = viewport.getBoundingClientRect()
      const originX = event.clientX - rect.left + viewport.scrollLeft
      const originY = event.clientY - rect.top + viewport.scrollTop
      const next = clamp(displayZoom * Math.exp(-event.deltaY * 0.01))
      const ratio = next / displayZoom
      setFitMode('custom'); setZoom(next)
      requestAnimationFrame(() => { viewport.scrollLeft = originX * ratio - (event.clientX - rect.left); viewport.scrollTop = originY * ratio - (event.clientY - rect.top) })
      revealChrome()
    }
    viewport.addEventListener('wheel', wheel, { passive: false })
    return () => viewport.removeEventListener('wheel', wheel)
  }, [displayZoom, revealChrome])

  const distance = () => { const values = Array.from(pointers.current.values()); if (values.length < 2) return 0; return Math.hypot(values[0].x - values[1].x, values[0].y - values[1].y) }
  const pointerDown = (event: React.PointerEvent<HTMLDivElement>) => { pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY }); if (pointers.current.size === 2) pinchStart.current = { distance: distance(), zoom: displayZoom }; revealChrome() }
  const pointerMove = (event: React.PointerEvent<HTMLDivElement>) => { if (!pointers.current.has(event.pointerId)) return; pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY }); if (pointers.current.size === 2 && pinchStart.current) { event.preventDefault(); setFitMode('custom'); setZoom(clamp(pinchStart.current.zoom * (distance() / pinchStart.current.distance))); } }
  const pointerUp = (event: React.PointerEvent<HTMLDivElement>) => { pointers.current.delete(event.pointerId); if (pointers.current.size < 2) pinchStart.current = null }

  const toggleFullscreen = async () => { if (document.fullscreenElement) await document.exitFullscreen(); else await readerRef.current?.requestFullscreen?.(); setFullscreen(Boolean(document.fullscreenElement)); revealChrome() }
  const resetFit = (mode: 'page' | 'width') => { setFitMode(mode); setZoom(1); viewportRef.current?.scrollTo({ top: 0, left: 0 }); revealChrome() }

  return <main ref={readerRef} className={`reader-app reader-theme-${readerTheme} ${reducedMotion ? 'reader-reduced-motion' : ''}`} onPointerMove={revealChrome} onPointerDown={revealChrome}>
    <header className={`reader-topbar ${chrome ? 'reader-chrome-visible' : ''}`}>
      <div className="flex min-w-0 items-center gap-2"><Link href="/library" aria-label="Back to library" className="reader-icon-button"><ArrowLeft className="size-5" /></Link><div className="min-w-0"><p className="truncate text-sm font-medium">{title}</p><p className="text-xs opacity-55">Page {page} / {numPages || '—'}</p></div></div>
      <div className="flex items-center gap-1"><form className="hidden items-center gap-1 sm:flex" onSubmit={(event) => { event.preventDefault(); jumpTo(Number(pageInput) || page) }}><input aria-label="Jump to page" value={pageInput} onChange={(event) => setPageInput(event.target.value)} className="reader-page-input" inputMode="numeric" /><span className="text-xs opacity-55">/ {numPages || '—'}</span></form><button className="reader-toolbar-button" onClick={() => setContentsOpen((value) => !value)}><PanelRight className="size-4" /><span className="hidden lg:inline">Contents</span></button><button className="reader-toolbar-button" aria-label="Zoom out" onClick={() => { setFitMode('custom'); setZoom((value) => clamp(value - 0.1)); revealChrome() }}><ZoomOut className="size-4" /></button><span className="min-w-12 text-center text-xs">{Math.round(displayZoom * 100)}%</span><button className="reader-toolbar-button" aria-label="Zoom in" onClick={() => { setFitMode('custom'); setZoom((value) => clamp(value + 0.1)); revealChrome() }}><ZoomIn className="size-4" /></button><button className="reader-toolbar-button reader-desktop-only" onClick={() => resetFit('page')}>Fit page</button><button className="reader-toolbar-button reader-desktop-only" onClick={() => resetFit('width')}>Fit width</button><button className="reader-toolbar-button" aria-label="Reader settings" onClick={() => setSettingsOpen((value) => !value)}>Settings</button><button className="reader-icon-button reader-desktop-only" aria-label="Toggle theme" onClick={onThemeChange}><RotateCcw className="size-4" /></button><button className="reader-icon-button" aria-label="Fullscreen" onClick={toggleFullscreen}>{fullscreen ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}</button></div>
    </header>
    {settingsOpen && <aside className="reader-settings" aria-label="Reader settings"><div className="flex items-center justify-between"><p className="text-xs font-semibold uppercase tracking-[0.16em] opacity-60">Reader settings</p><button className="reader-icon-button" onClick={() => setSettingsOpen(false)} aria-label="Close settings">×</button></div><div className="mt-4 grid gap-3 text-sm"><div><p className="mb-2 text-xs opacity-55">Theme</p><div className="flex flex-wrap gap-2">{(['normal', 'sepia', 'dim', 'dark'] as ReaderTheme[]).map((value) => <button key={value} className={`reader-toolbar-button ${readerTheme === value ? 'reader-setting-active' : ''}`} onClick={() => setReaderTheme(value)}>{value}</button>)}</div></div><div><p className="mb-2 text-xs opacity-55">Layout</p><div className="flex flex-wrap gap-2">{(['single', 'double', 'continuous'] as ReaderLayout[]).map((value) => <button key={value} className={`reader-toolbar-button ${layout === value ? 'reader-setting-active' : ''}`} onClick={() => setLayout(value)}>{value}</button>)}</div></div><label className="flex items-center justify-between gap-3"><span>Reduced motion</span><input type="checkbox" checked={reducedMotion} onChange={(event) => setReducedMotion(event.target.checked)} /></label></div></aside>}
    {contentsOpen && <aside className="reader-contents"><div className="flex items-center justify-between"><p className="text-xs font-semibold uppercase tracking-[0.16em] opacity-60">Contents</p><button className="reader-icon-button" onClick={() => setContentsOpen(false)} aria-label="Close contents">×</button></div>{outline.length ? outline.map((item, index) => <button key={`${item.title}-${index}`} className="mt-4 block w-full text-left text-sm opacity-75 hover:opacity-100" onClick={() => item.page && jumpTo(item.page)}>{item.title}{item.page ? <span className="float-right opacity-50">{item.page}</span> : null}</button>) : <p className="mt-5 text-sm opacity-55">No table of contents available for this document.</p>}</aside>}
    <div ref={viewportRef} className="reader-pdf-viewport" onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={pointerUp} onPointerCancel={pointerUp}>
      <div className={`reader-pdf-stack reader-layout-${effectiveLayout}`} style={{ width: effectiveLayout === 'double' ? spreadWidth + 48 : pageWidth + 48 }}>
        {!pdfReady ? <p className="py-24 text-sm opacity-55">Opening PDF engine…</p> : <PdfDocument file={fileUrl} loading={<p className="py-24 text-sm opacity-55">Loading document…</p>} error={<p className="py-24 text-sm opacity-55">{error || 'PDF rendering failed.'}</p>} onLoadSuccess={async ({ numPages: total, getOutline }) => { restorationTarget.current = Math.max(1, Math.min(total, initialPage)); setRestored(false); setNumPages(total); try { const items = await getOutline?.(); setOutline((items ?? []).map((item: { title?: string; dest?: unknown }) => ({ title: item.title ?? 'Untitled', page: typeof item.dest === 'number' ? item.dest + 1 : undefined }))) } catch { setOutline([]) } }} onLoadError={() => setError('The PDF file is missing, expired, or corrupted.')}>
          {Array.from({ length: numPages || 1 }, (_, index) => index + 1).map((pageNumber) => <div key={pageNumber} ref={(node) => { if (node) pageRefs.current.set(pageNumber, node); else pageRefs.current.delete(pageNumber) }} data-page={pageNumber} className={`reader-pdf-page-shell ${effectiveLayout === 'double' ? 'reader-spread-shell' : ''}`} style={{ width: pageWidth + 48, minHeight: Math.round(pageWidth * 1.414) + 48 }}>{visiblePages.includes(pageNumber) ? <div className="reader-page-paper"><PdfPage pageNumber={pageNumber} width={pageWidth} renderTextLayer renderAnnotationLayer className="reader-pdf-page" /></div> : <div className="reader-page-placeholder"><FileText className="size-5 opacity-20" /></div>}</div>)}
        </PdfDocument>}
      </div>
    </div>
    <footer className={`reader-bottombar ${chrome ? 'reader-chrome-visible' : ''}`}><button className="reader-icon-button" aria-label="Previous page" disabled={page <= 1} onClick={() => jumpTo(page - 1)}><ChevronLeft className="size-5" /></button><span className="text-xs tabular-nums">{page} / {numPages || '—'}</span><button className="reader-icon-button" aria-label="Next page" disabled={!numPages || page >= numPages} onClick={() => jumpTo(page + 1)}><ChevronRight className="size-5" /></button></footer>
  </main>
}
