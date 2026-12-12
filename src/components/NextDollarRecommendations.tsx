import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

// Never send annual cash flow or unconfirmed goal requirements to the monthly allocator.
export function NextDollarRecommendations() {
  return (
    <Card className="bg-card/60 border-deco-gold/20">
      <CardHeader><CardTitle>Next Dollar</CardTitle></CardHeader>
      <CardContent className="text-sm text-muted-foreground">
        Allocation suggestions are paused while we verify monthly cash flow and existing contributions.
        You can still compare plans independently.
      </CardContent>
    </Card>
  );
}
