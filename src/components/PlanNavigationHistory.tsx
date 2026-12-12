'use client';

import { useEffect } from 'react';
import { installPlanNavigationHistory } from '@/hooks/usePlanEditorNavigation';

export function PlanNavigationHistory() {
  useEffect(installPlanNavigationHistory, []);
  return null;
}
