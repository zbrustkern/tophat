import { useRouter } from 'next/navigation';
import { usePlans } from '@/contexts/PlansContext';
import { planHref } from '@/hooks/usePlanNavigation';
import { confirmPlanNavigation } from '@/hooks/usePlanEditorNavigation';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Plus } from 'lucide-react';

interface PlanSelectorProps {
  planType: string;
  currentPlanId: string | null;
  basePath: string;
}

export function PlanSelector({ planType, currentPlanId, basePath }: PlanSelectorProps) {
  const router = useRouter();
  const { plans } = usePlans();
  const typePlans = plans.filter(p => p.planType === planType);

  function selectPlan(id: string) {
    if (!confirmPlanNavigation()) return;
    const { search, hash } = window.location;
    const restartDraft = id === 'new' && new URLSearchParams(search).get('plan') === 'new';
    router.push(`${planHref(basePath, search, id, restartDraft)}${hash}`);
  }

  return (
    <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6 bg-card/60 p-4 rounded-sm border border-deco-gold/20 backdrop-blur-md">
      <div className="flex w-full min-w-0 flex-col gap-2 sm:w-auto sm:flex-row sm:items-center sm:gap-3">
        <span className="text-xs font-display uppercase tracking-widest text-muted-foreground">Current Plan</span>
        <Select 
          value={currentPlanId ?? 'new'}
          onValueChange={selectPlan}
        >
          <SelectTrigger aria-label="Current plan" className="w-full min-w-0 sm:w-[260px] bg-slate-900 border-white/20 text-white font-sans text-xs focus:border-deco-gold">
            <SelectValue placeholder="Select a plan..." />
          </SelectTrigger>
          <SelectContent className="bg-slate-900 border-white/20 text-white">
            {typePlans.map(plan => (
              <SelectItem key={plan.id} value={plan.id}>
                {plan.planName}
              </SelectItem>
            ))}
            <SelectItem value="new" className="text-deco-gold font-medium">
              + Create New Plan...
            </SelectItem>
          </SelectContent>
        </Select>
      </div>
      
      <Button 
        variant="outline" 
        size="sm" 
        onClick={() => selectPlan('new')}
        className="text-xs border-deco-gold/40 text-deco-gold hover:bg-deco-gold/10 font-display uppercase tracking-wider"
      >
        <Plus className="h-4 w-4 mr-2" />
        New Plan
      </Button>
    </div>
  );
}
