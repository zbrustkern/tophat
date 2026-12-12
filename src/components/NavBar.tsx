'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { Menu, X, LayoutDashboard, FolderOpen, DollarSign, PiggyBank, GraduationCap, Target, CreditCard, Plane, Calculator, Settings, Home, ShieldCheck } from 'lucide-react'
import SignInButton from './SignInButton'
import { useDemoMode } from '@/contexts/DemoModeContext'
import { useSettings } from '@/contexts/SettingsContext'
import { useAuth } from '@/contexts/AuthContext'
import { RedeemCodeModal } from './RedeemCodeModal'

interface NavItem {
  href: string
  label: string
  question?: string
  icon: React.ReactNode
}

const focusStyle = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background'

export function NavBar() {
  const pathname = usePathname()
  const { isDemoMode } = useDemoMode()
  const { settings } = useSettings()
  const { user, role } = useAuth()
  const [openPanel, setOpenPanel] = useState<'navigation' | 'account' | null>(null)
  const [isRedeemModalOpen, setIsRedeemModalOpen] = useState(false)
  const mobileHeader = useRef<HTMLDivElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const panelTrigger = useRef<HTMLElement | null>(null)
  const isHolistic = settings?.holisticModeEnabled !== false
  const showPromotion = !isDemoMode && role !== 'paid' && role !== 'admin'

  function closePanel(restoreFocus = false) {
    setOpenPanel(null)
    if (restoreFocus) panelTrigger.current?.focus()
  }

  function togglePanel(next: 'navigation' | 'account', trigger: HTMLElement) {
    panelTrigger.current = trigger
    setOpenPanel(current => current === next ? null : next)
  }

  useEffect(() => { setOpenPanel(null) }, [pathname])

  useEffect(() => {
    if (!openPanel) return
    panel.current?.querySelector<HTMLElement>('a, button')?.focus()
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        setOpenPanel(null)
        panelTrigger.current?.focus()
      }
    }
    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !mobileHeader.current?.contains(event.target)) {
        setOpenPanel(null)
        if (panel.current?.contains(document.activeElement)) panelTrigger.current?.focus()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    document.addEventListener('pointerdown', onPointerDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.removeEventListener('pointerdown', onPointerDown)
    }
  }, [openPanel])

  const navSections: { title: string; utility?: boolean; items: NavItem[] }[] = [
    { title: 'Overview', items: [
      ...(isHolistic ? [{ href: '/dashboard', label: 'Master Dashboard', icon: <LayoutDashboard /> }] : []),
      { href: '/', label: 'My Plans', icon: <FolderOpen /> },
    ] },
    { title: 'Foundation', items: [
      { href: '/income', label: 'Income Planner', question: 'What could my current savings provide?', icon: <DollarSign /> },
      { href: '/budget', label: 'Budget Planner', icon: <Calculator /> },
    ] },
    { title: 'Life milestones', items: [
      { href: '/savings', label: 'Savings Planner', question: 'How much do I need to save?', icon: <PiggyBank /> },
      { href: '/college', label: 'College (529)', icon: <GraduationCap /> },
      { href: '/house', label: 'Real Estate', icon: <Home /> },
    ] },
    { title: 'Other tools', items: [
      { href: '/tactical-allocation', label: 'Portfolio', icon: <Target /> },
      { href: '/wallet', label: 'My Wallet', icon: <CreditCard /> },
      { href: '/airline-status', label: 'Airline Status Optimizer', icon: <Plane /> },
    ] },
    { title: 'Settings', utility: true, items: [
      { href: '/settings', label: 'Global Settings', icon: <Settings /> },
      ...(role === 'admin' ? [{ href: '/admin', label: 'Admin Console', icon: <ShieldCheck /> }] : []),
    ] },
  ]

  function navigation(mobile = false) {
    return (
      <nav aria-label={mobile ? 'Mobile navigation' : 'Main navigation'} className={mobile ? "space-y-3 p-3" : "shrink-0 space-y-2 px-3 py-2"}>
        {navSections.map(section => (
          <div key={section.title} className={!mobile && section.utility ? 'border-t pt-1' : undefined}>
            {(mobile || !section.utility) && (
              <p className={`px-3 text-xs font-medium uppercase tracking-wider text-muted-foreground ${mobile ? 'py-1' : '[@media(max-height:47rem)]:sr-only'}`}>{section.title}</p>
            )}
            {section.items.map(route => (
              <Link key={route.href} href={route.href} aria-current={pathname === route.href ? 'page' : undefined}
                onClick={() => { if (mobile) closePanel(true) }}
                className={`flex min-h-11 items-center gap-3 rounded-sm border-l-2 px-3 py-2 text-sm ${focusStyle} ${pathname === route.href ? 'border-primary bg-accent text-foreground font-semibold' : 'border-transparent text-muted-foreground hover:bg-accent hover:text-accent-foreground'}`}>
                <span aria-hidden="true" className="shrink-0 [&>svg]:h-4 [&>svg]:w-4">{route.icon}</span>
                <span className="min-w-0 break-words">
                  {route.label}
                  {route.question && <span className={`block font-normal text-muted-foreground ${mobile ? '' : '[@media(max-height:52rem)]:sr-only'}`}>
                    {route.question}
                  </span>}
                </span>
              </Link>
            ))}
          </div>
        ))}
      </nav>
    )
  }

  function promotion() {
    return showPromotion && (
      <button type="button" onClick={() => setIsRedeemModalOpen(true)}
        className={`min-h-11 rounded-sm px-2 py-2 text-sm text-muted-foreground hover:text-foreground ${focusStyle}`}>
        Tophat Pro · Redeem code
      </button>
    )
  }

  return (
    <>
      <aside className="fixed left-0 top-0 z-30 hidden h-dvh w-64 flex-col overflow-y-auto border-r bg-background lg:flex">
        <Link href={isHolistic ? '/dashboard' : '/'} className={`flex shrink-0 items-center gap-3 border-b p-4 ${focusStyle}`}>
          <img src="/tophat_logo.png" width={40} height={40} alt="Tophat logo" />
          <span className="font-display text-sm font-semibold uppercase tracking-widest text-primary">Tophat Financial</span>
        </Link>
        {navigation()}
        <div className="mt-auto shrink-0 border-t px-3 py-2">
          {promotion()}
          <SignInButton />
        </div>
      </aside>

      <div ref={mobileHeader} className="fixed inset-x-0 top-0 z-30 h-14 border-b bg-background lg:hidden"
        onBlur={event => {
          if (event.relatedTarget instanceof Node && !event.currentTarget.contains(event.relatedTarget)) closePanel()
        }}>
        <div className="mobile-brand flex h-full items-center justify-between gap-2 px-3">
          <div className="flex min-w-0 items-center gap-2">
            <button type="button" aria-label="Main menu" aria-expanded={openPanel === 'navigation'} aria-controls="mobile-navigation"
              onClick={event => togglePanel('navigation', event.currentTarget)}
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-sm text-foreground hover:bg-accent ${focusStyle}`}>
              {openPanel === 'navigation' ? <X aria-hidden="true" className="h-5 w-5" /> : <Menu aria-hidden="true" className="h-5 w-5" />}
            </button>
            <Link href={isHolistic ? '/dashboard' : '/'} className={`flex min-h-11 items-center gap-2 rounded-sm ${focusStyle}`}>
              <img src="/tophat_logo.png" width={28} height={28} alt="Tophat logo" />
              <span className="font-display text-sm font-semibold uppercase tracking-widest text-primary">Tophat</span>
            </Link>
          </div>
          <SignInButton variant="compact" onAvatarClick={event => togglePanel('account', event.currentTarget)}
            accountExpanded={openPanel === 'account'} accountControls="mobile-account" />
        </div>

        <div id="mobile-navigation" hidden={openPanel !== 'navigation'} ref={openPanel === 'navigation' ? panel : undefined}
          className="absolute inset-x-0 top-full max-h-[calc(100dvh-3.5rem)] overflow-y-auto border-b bg-popover text-popover-foreground shadow-lg">
          {navigation(true)}
          {showPromotion && <div className="border-t px-4 pb-2">{promotion()}</div>}
        </div>
        <div id="mobile-account" hidden={openPanel !== 'account'} ref={openPanel === 'account' ? panel : undefined}
          role="region" aria-label="User account"
          className="absolute right-4 top-full max-h-[calc(100dvh-3.5rem)] w-72 max-w-[calc(100vw-2rem)] space-y-3 overflow-y-auto rounded-sm border bg-popover p-4 text-popover-foreground shadow-lg">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 text-sm"><p className="break-words">{user?.email}</p><p className="text-muted-foreground">{role} Tier</p></div>
            <button type="button" aria-label="Close account menu" onClick={() => closePanel(true)} className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-sm ${focusStyle}`}><X aria-hidden="true" className="h-4 w-4" /></button>
          </div>
          <Link href="/settings" onClick={() => closePanel(true)} className={`flex min-h-11 items-center gap-2 rounded-sm text-sm ${focusStyle}`}><Settings aria-hidden="true" className="h-4 w-4" />Global Settings</Link>
          {promotion()}
          <SignInButton />
        </div>
      </div>
      <RedeemCodeModal isOpen={!isDemoMode && isRedeemModalOpen} onClose={() => setIsRedeemModalOpen(false)} />
    </>
  )
}
