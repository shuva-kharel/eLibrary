'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { BookOpen, Bookmark, Moon, Search, Settings2, Sparkles, Sun } from 'lucide-react'
import AuthControls from '@/components/auth-controls'
import { createClient } from '@/lib/supabase/client'

const links = [
  { href: '/library', label: 'Library', icon: BookOpen },
  { href: '/explore', label: 'Explore', icon: Search },
  { href: '/collections', label: 'Collections', icon: Bookmark },
  { href: '/highlights', label: 'Highlights', icon: Sparkles },
  { href: '/settings', label: 'Settings', icon: Settings2 },
]

export default function WorkspaceShell({ children, active }: { children: React.ReactNode; active?: string }) {
  const [dark, setDark] = useState(false)
  const [initials, setInitials] = useState('F')
  useEffect(() => {
    const stored = localStorage.getItem('folio-theme')
    const next = stored === 'dark' || (!stored && window.matchMedia('(prefers-color-scheme: dark)').matches)
    setDark(next); document.documentElement.classList.toggle('dark', next)
    const supabase = createClient()
    supabase.auth.getUser().then(({ data }) => {
      const metadataName = data.user?.user_metadata?.display_name || (data.user?.user_metadata as { full_name?: string } | undefined)?.full_name
      const name = metadataName || data.user?.email?.split('@')[0] || 'Folio'
      setInitials(name.split(/[\s._-]+/).filter(Boolean).slice(0, 2).map((part: string) => part[0]?.toUpperCase()).join('') || 'F')
    }).catch(() => undefined)
  }, [])
  function toggleTheme() { const next = !dark; setDark(next); localStorage.setItem('folio-theme', next ? 'dark' : 'light'); document.documentElement.classList.toggle('dark', next) }
  return <div className="min-h-screen bg-background text-foreground"><div className="mx-auto flex min-h-screen max-w-[1440px]"><aside className="hidden w-60 shrink-0 flex-col border-r border-border px-6 py-8 lg:flex"><Link href="/library" className="mb-14 flex items-center gap-2 text-lg font-semibold"><span className="grid size-8 place-items-center rounded-lg bg-primary text-primary-foreground"><BookOpen className="size-4" /></span>folio</Link><nav className="flex flex-col gap-2 text-sm"><span className="mb-3 px-3 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">Workspace</span>{links.slice(0, 4).map(({ href, label, icon: Icon }) => <Link key={href} href={href} className={`flex items-center gap-3 rounded-lg px-3 py-2.5 ${active === href ? 'bg-secondary' : 'text-muted-foreground hover:bg-secondary'}`}><Icon className="size-4" />{label}</Link>)}<span className="mb-3 mt-10 px-3 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">Personal</span><Link href="/settings" className={`flex items-center gap-3 rounded-lg px-3 py-2.5 ${active === '/settings' ? 'bg-secondary' : 'text-muted-foreground hover:bg-secondary'}`}><Settings2 className="size-4" />Settings</Link></nav><div className="mt-auto flex items-center justify-between border-t border-border pt-5"><span className="grid size-9 place-items-center rounded-full bg-secondary text-xs font-semibold">{initials}</span><button onClick={toggleTheme} aria-label="Toggle color theme" className="rounded-lg p-2 text-muted-foreground hover:bg-secondary">{dark ? <Sun className="size-4" /> : <Moon className="size-4" />}</button><AuthControls /></div></aside><div className="min-w-0 flex-1"><div className="flex items-center justify-between border-b border-border px-5 py-4 lg:hidden"><Link href="/library" className="flex items-center gap-2 font-semibold"><span className="grid size-8 place-items-center rounded-lg bg-primary text-primary-foreground"><BookOpen className="size-4" /></span>folio</Link><div className="flex items-center gap-2"><button onClick={toggleTheme} aria-label="Toggle color theme" className="rounded-lg p-2 hover:bg-secondary">{dark ? <Sun className="size-4" /> : <Moon className="size-4" />}</button><AuthControls /></div></div>{children}</div></div></div>
}
