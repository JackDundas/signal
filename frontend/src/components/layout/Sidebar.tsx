"use client"

import { useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { cn } from "@/lib/utils"
import {
  LayoutDashboard, Newspaper, BarChart2, Activity,
  Bell, Settings, Globe, BookMarked,
  ChevronLeft, ChevronRight, Zap, TrendingUp, Sigma, FlaskConical, ShieldAlert,
} from "lucide-react"

const nav = [
  { label: "Dashboard",    href: "/",             icon: LayoutDashboard },
  { label: "News Feed",    href: "/news",          icon: Newspaper },
  { label: "Analysis",     href: "/analysis",      icon: BarChart2 },
  { label: "Greeks",       href: "/greeks",        icon: Activity },
  { label: "Markets",      href: "/markets",       icon: Globe },
  { label: "Watchlist",    href: "/watchlist",     icon: BookMarked },
  { label: "Alerts",       href: "/alerts",        icon: Bell },
]

const riskNav = [
  { label: "Yield Curve",  href: "/yield-curve",   icon: TrendingUp },
  { label: "Greeks Calc",  href: "/greeks-calc",   icon: Sigma },
  { label: "Simulation",   href: "/simulation",    icon: FlaskConical },
  { label: "Stress Test",  href: "/stress-test",   icon: ShieldAlert },
]

export function Sidebar() {
  const pathname = usePathname()
  const [collapsed, setCollapsed] = useState(false)

  return (
    <aside className={cn(
      "flex flex-col h-screen bg-white border-r border-border transition-all duration-200 sticky top-0",
      collapsed ? "w-16" : "w-56"
    )}>
      {/* Logo */}
      <div className="flex items-center gap-3 px-4 py-5 border-b border-border">
        <div className="flex-shrink-0 w-8 h-8 bg-primary rounded-lg flex items-center justify-center">
          <Zap className="w-4 h-4 text-white" />
        </div>
        {!collapsed && (
          <div>
            <span className="font-bold text-foreground tracking-tight">Signal</span>
            <p className="text-xs text-muted-foreground">Investment Intelligence</p>
          </div>
        )}
      </div>

      {/* Nav */}
      <nav className="flex-1 py-4 px-2 space-y-0.5 overflow-y-auto">
        {nav.map(({ label, href, icon: Icon }) => {
          const active = pathname === href || (href !== "/" && pathname.startsWith(href))
          return (
            <Link key={href} href={href} className={cn(
              "flex items-center gap-3 px-3 py-2 rounded-md text-sm transition-colors group relative",
              active
                ? "bg-primary/10 text-primary font-medium"
                : "text-muted-foreground hover:text-foreground hover:bg-secondary"
            )}>
              <Icon className={cn("w-4 h-4 flex-shrink-0", active && "text-primary")} />
              {!collapsed && <span className="flex-1">{label}</span>}
              {collapsed && (
                <div className="absolute left-full ml-2 px-2 py-1 bg-white border border-border rounded shadow-md text-xs text-foreground whitespace-nowrap opacity-0 group-hover:opacity-100 pointer-events-none z-50">
                  {label}
                </div>
              )}
            </Link>
          )
        })}

        {/* Risk section */}
        {!collapsed && (
          <p className="px-3 pt-4 pb-1 text-xs font-semibold text-muted-foreground/60 uppercase tracking-widest">
            Risk
          </p>
        )}
        {collapsed && <div className="my-2 border-t border-border mx-2" />}
        {riskNav.map(({ label, href, icon: Icon }) => {
          const active = pathname === href || (href !== "/" && pathname.startsWith(href))
          return (
            <Link key={href} href={href} className={cn(
              "flex items-center gap-3 px-3 py-2 rounded-md text-sm transition-colors group relative",
              active
                ? "bg-primary/10 text-primary font-medium"
                : "text-muted-foreground hover:text-foreground hover:bg-secondary"
            )}>
              <Icon className={cn("w-4 h-4 flex-shrink-0", active && "text-primary")} />
              {!collapsed && <span className="flex-1">{label}</span>}
              {collapsed && (
                <div className="absolute left-full ml-2 px-2 py-1 bg-white border border-border rounded shadow-md text-xs text-foreground whitespace-nowrap opacity-0 group-hover:opacity-100 pointer-events-none z-50">
                  {label}
                </div>
              )}
            </Link>
          )
        })}
      </nav>

      {/* Bottom */}
      <div className="border-t border-border px-2 py-3 space-y-0.5">
        <Link href="/settings" className={cn(
          "flex items-center gap-3 px-3 py-2 rounded-md text-sm transition-colors",
          pathname === "/settings"
            ? "bg-primary/10 text-primary font-medium"
            : "text-muted-foreground hover:text-foreground hover:bg-secondary"
        )}>
          <Settings className="w-4 h-4 flex-shrink-0" />
          {!collapsed && <span>Settings</span>}
        </Link>
        <button
          onClick={() => setCollapsed(!collapsed)}
          className="w-full flex items-center gap-3 px-3 py-2 rounded-md text-sm text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
        >
          {collapsed
            ? <ChevronRight className="w-4 h-4" />
            : <><ChevronLeft className="w-4 h-4" /><span>Collapse</span></>
          }
        </button>
      </div>
    </aside>
  )
}
