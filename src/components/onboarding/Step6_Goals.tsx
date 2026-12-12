"use client"

import React, { useState } from 'react';
import { useWizard, type WizardGoal } from './WizardProvider';
import { Button } from '@/components/ui/button';
import { ArrowLeft, ArrowRight, Plus, Trash2, Sparkles } from 'lucide-react';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

export default function Step6Goals() {
  const { state, addGoal, removeGoal, nextStep, prevStep, updateState } = useWizard();
  
  const [name, setName] = useState('');
  const [type, setType] = useState<WizardGoal['type']>('house');
  const [links, setLinks] = useState<string[]>([]);
  const [target, setTarget] = useState('');
  const [timeline, setTimeline] = useState('');
  const [childAge, setChildAge] = useState('0');

  const handleAdd = () => {
    if (!name || !target) return;
    addGoal({
      name,
      type,
      targetAmount: Number(target),
      timelineYears: timeline === '' ? 10 : Number(timeline),
      ...(type === 'college' ? { childAge: Number(childAge) } : {}),
      linkedAssetIds: links.filter(id => state.assets.some(a => a.id === id))
    });
    setName('');
    setTarget('');
    setTimeline('');
    setLinks([]);
  };

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-right-4 duration-500 max-w-3xl mx-auto">
      {/* Header and Value Gate Badge */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-deco-gold/10 border border-deco-gold/30 text-deco-gold text-xs font-display uppercase tracking-wider">
          <Sparkles className="h-3.5 w-3.5" /> Value Gate: Pin exact milestone target dates and calculate monthly deficit gaps.
        </div>
        <Button
          variant="ghost"
          onClick={() => updateState({ currentStep: 7 })}
          className="text-xs text-deco-gold hover:text-deco-brass uppercase font-display tracking-wider"
        >
          Review plans →
        </Button>
      </div>

      <div className="text-center space-y-2">
        <h2 className="text-3xl sm:text-4xl font-display font-semibold uppercase tracking-widest text-deco-gold">Future Goals</h2>
        <p className="text-sm text-muted-foreground max-w-xl mx-auto font-light">What are you saving for? We&apos;ll create dedicated sub-plans for these.</p>
      </div>

      <Card className="bg-card/70 border-deco-gold/30 backdrop-blur-md shadow-xl overflow-hidden rounded-sm">
        <div className="p-6 space-y-6">
          
          <div className="space-y-4">
            {state.goals.length === 0 && (
              <div className="text-center p-8 border border-dashed border-white/20 rounded-sm text-muted-foreground">
                No specific goals yet. Add one to see it integrated into your master plan.
              </div>
            )}
            {state.goals.map((goal) => (
              <div key={goal.id} className="flex items-center justify-between p-4 rounded-sm bg-white/5 border border-white/10">
                <div>
                  <div className="font-semibold text-foreground font-display uppercase tracking-wider text-sm">{goal.name}</div>
                  <div className="text-xs text-muted-foreground capitalize">{goal.type.replace('_', ' ')}</div>
                </div>
                <div className="flex flex-col items-end">
                  <div className="text-xl font-bold text-deco-gold">${goal.targetAmount?.toLocaleString()}</div>
                  <div className="text-xs text-muted-foreground">in {goal.timelineYears} years</div>
                </div>
                <Button variant="ghost" size="icon" onClick={() => removeGoal(goal.id)} className="text-rose-400 hover:text-rose-300 hover:bg-white/5 ml-4">
                  <Trash2 className="h-5 w-5" />
                </Button>
              </div>
            ))}
          </div>

          {type === 'college' && <div className="max-w-xs space-y-1">
            <Label htmlFor="goalChildAge">Child’s current age</Label>
            <Input id="goalChildAge" type="number" min="0" value={childAge} onChange={e => setChildAge(e.target.value)} />
          </div>}
          {!!state.assets.length && <fieldset className="space-y-1 text-sm">
            <legend className="mb-1 font-semibold">Accounts funding the next goal</legend>
            {state.assets.map(asset => <label key={asset.id} className="flex items-center gap-2">
              <input type="checkbox" checked={links.includes(asset.id)} onChange={e => setLinks(e.target.checked
                ? [...links, asset.id] : links.filter(id => id !== asset.id))} />{asset.name}</label>)}
          </fieldset>}

          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end p-4 rounded-sm bg-slate-900 border border-white/10">
            <div className="md:col-span-3 space-y-2">
              <Label className="text-xs uppercase font-display tracking-widest text-muted-foreground">Goal Name</Label>
              <Input 
                value={name} 
                onChange={e => setName(e.target.value)}
                className="bg-slate-950 border-white/20 text-white placeholder:text-slate-500 font-sans focus:border-deco-gold"
                placeholder="e.g. Early Retirement"
              />
            </div>
            
            <div className="md:col-span-3 space-y-2">
              <Label className="text-xs uppercase font-display tracking-widest text-muted-foreground">Type</Label>
              <Select value={type} onValueChange={val => setType(val as WizardGoal['type'])}>
                <SelectTrigger className="bg-slate-950 border-white/20 text-white focus:border-deco-gold">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-slate-900 border-white/20 text-white">
                  <SelectItem value="house">House Purchase</SelectItem>
                  <SelectItem value="college">College Fund</SelectItem>
                  <SelectItem value="target_amount">Target Savings</SelectItem>
                  <SelectItem value="income_stream">Retirement Income / FI</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="md:col-span-2 space-y-2">
              <Label className="text-xs uppercase font-display tracking-widest text-muted-foreground">{type === 'income_stream' ? 'Annual retirement income ($)' : type === 'college' ? 'Enrollment target ($)' : 'Savings target ($)'}</Label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">$</span>
                <Input 
                  type="number"
                  value={target} 
                  onChange={e => setTarget(e.target.value)}
                  className="pl-8 bg-slate-950 border-white/20 text-white placeholder:text-slate-500 font-sans focus:border-deco-gold"
                />
              </div>
            </div>

            <div className="md:col-span-2 space-y-2">
              <Label className="text-xs uppercase font-display tracking-widest text-muted-foreground">Years Away</Label>
              <Input 
                type="number"
                value={timeline} 
                onChange={e => setTimeline(e.target.value)}
                className="bg-slate-950 border-white/20 text-white placeholder:text-slate-500 font-sans focus:border-deco-gold"
                placeholder="10"
              />
            </div>

            <div className="md:col-span-2">
              <Button onClick={handleAdd} className="w-full bg-deco-gold/20 hover:bg-deco-gold/30 text-deco-gold border border-deco-gold/40 font-display uppercase tracking-widest text-xs" disabled={!target || !name}>
                <Plus className="h-4 w-4 mr-2" /> Add
              </Button>
            </div>
          </div>

        </div>
        
        <div className="p-6 bg-black/40 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
          <Button variant="ghost" onClick={prevStep} className="text-white hover:bg-white/10 font-display uppercase tracking-wider text-xs">
            <ArrowLeft className="mr-2 h-4 w-4" /> Back
          </Button>
          <div className="flex items-center gap-3">
            <Button 
              variant="outline" 
              onClick={() => updateState({ currentStep: 7 })}
              className="border-white/20 hover:border-deco-gold/50 text-muted-foreground hover:text-white font-display uppercase tracking-wider text-xs"
            >
              Review plans
            </Button>
            <Button 
              onClick={nextStep} 
              className="bg-deco-gold hover:bg-deco-brass text-slate-950 rounded-sm font-display uppercase tracking-widest text-xs font-semibold px-8 py-6 shadow-lg shadow-deco-gold/20"
            >
              Review plans <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
}
