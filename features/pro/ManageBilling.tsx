import { Button } from '@thinkix/ui/components/ui/button';

export function ManageBilling() {
  return (
    <form action="/api/plan/portal" method="post">
      <Button type="submit" variant="outline">
        Manage billing
      </Button>
    </form>
  );
}
