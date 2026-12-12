import { Inter, Outfit } from "next/font/google"
import { cn } from "@/lib/utils"
import { PlanNavigationHistory } from "@/components/PlanNavigationHistory"
import { Providers } from "@/components/providers"
import { NavBar } from "@/components/NavBar"
import { DemoBanner } from "@/components/DemoBanner"
import { Toaster } from "@/components/ui/toaster"
import "./globals.css"

const inter = Inter({ subsets: ["latin"], variable: '--font-inter' })
const outfit = Outfit({ subsets: ["latin"], variable: '--font-outfit' })

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={cn(
        "min-h-screen bg-background font-sans antialiased dark",
        inter.variable,
        outfit.variable
      )}>
        <PlanNavigationHistory />
        <Providers>
          <div className="flex min-h-screen">
            <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-2 focus:z-50 focus:rounded-sm focus:bg-background focus:p-3 focus:text-foreground focus:outline focus:outline-2 focus:outline-ring">Skip to content</a>
            <NavBar />
            {/* Main content wrapper with proper offset and padding */}
            <div className="min-w-0 flex-1 lg:ml-64">
              {/* Keep the banner below the compact mobile header. */}
              <div className="h-14 lg:h-0" />
              <DemoBanner />
              {/* Content container */}
              <div id="main-content" tabIndex={-1} className="max-w-6xl mx-auto p-[min(1rem,4vw)] md:py-6 md:px-8 scroll-mt-16">
                {children}
              </div>
            </div>
          </div>
        </Providers>
        <Toaster />
      </body>
    </html>
  )
}