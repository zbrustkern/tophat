'use client'

import { PlansProvider } from "@/contexts/PlansContext"
import { AuthProvider } from "@/contexts/AuthContext"
import { SettingsProvider } from "@/contexts/SettingsContext"
import { DemoModeProvider } from "@/contexts/DemoModeContext"
import { useFinanceScope } from "@/contexts/FinanceScope"
import { Fragment } from "react"

function FinanceContent({ children }: { children: React.ReactNode }) {
  const { scope } = useFinanceScope();
  return <Fragment key={scope.key}>{children}</Fragment>;
}

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <AuthProvider>
      <DemoModeProvider>
        <SettingsProvider>
          <PlansProvider>
            <FinanceContent>{children}</FinanceContent>
          </PlansProvider>
        </SettingsProvider>
      </DemoModeProvider>
    </AuthProvider>
  )
}
