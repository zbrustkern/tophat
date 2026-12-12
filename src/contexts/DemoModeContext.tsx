'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';

const STORAGE_KEY = 'tophat_demo_mode';
type DemoState = { enabled: boolean } | null;

interface DemoModeContextValue {
  isDemoMode: boolean;
  demoModeReady: boolean;
  toggleDemoMode: (enabled?: boolean) => void;
  isDemoStateCurrent: () => boolean;
}

const DemoModeContext = createContext<DemoModeContextValue>({
  isDemoMode: false,
  demoModeReady: true,
  toggleDemoMode: () => {},
  isDemoStateCurrent: () => true,
});

export function DemoModeProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<DemoState>(null);
  const currentState = useRef<DemoState>(null);

  useEffect(() => {
    if (currentState.current) return;
    let enabled = false;
    try {
      enabled = localStorage.getItem(STORAGE_KEY) === 'true';
    } catch {
      // The in-memory switch still works when browser storage is unavailable.
    }
    const initialState = { enabled };
    currentState.current = initialState;
    setState(initialState);
  }, []);

  const toggleDemoMode = useCallback((enabled?: boolean) => {
    const next = enabled ?? !currentState.current?.enabled;
    if (next === currentState.current?.enabled) return;
    const nextState = { enabled: next };
    currentState.current = nextState;
    setState(nextState);
    try {
      localStorage.setItem(STORAGE_KEY, String(next));
    } catch {
      // A storage failure only prevents remembering the mode on reload.
    }
  }, []);

  const isDemoStateCurrent = useCallback(() => currentState.current === state, [state]);

  return (
    <DemoModeContext.Provider value={{
      isDemoMode: state?.enabled === true,
      demoModeReady: state !== null,
      toggleDemoMode,
      isDemoStateCurrent,
    }}>
      {children}
    </DemoModeContext.Provider>
  );
}

export function useDemoMode() {
  return useContext(DemoModeContext);
}
