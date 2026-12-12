import type { GlobalSettings } from '@/types/chart';

export const defaultSettings: GlobalSettings = {
  taxRate: 0.24,
  returnRate: 0.07,
  withdrawalRate: 0.04,
  inflationRate: 0.03,
  currentAge: 35,
  retirementAge: 65,
  payors: ['Person 1', 'Person 2', 'Joint'],
  incomes: [
    { payorId: 'Person 1', amount: 0 },
    { payorId: 'Person 2', amount: 0 },
  ],
  filingStatus: 'Single',
  stateOfResidence: 'TX',
  dependents: 0,
  activePlans: {},
};
