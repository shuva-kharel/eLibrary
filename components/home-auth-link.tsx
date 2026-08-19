'use client'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
export default function HomeAuthLink({ className = '' }: { className?: string }) { const [href,setHref]=useState('/login'); useEffect(()=>{createClient().auth.getSession().then(({data})=>{if(data.session)setHref('/library')})},[]); return <Link href={href} className={className}>Sign in</Link> }
