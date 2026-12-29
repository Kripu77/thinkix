import type { AssistantUsage } from '@thinkix/ai';
import { Progress } from '@thinkix/ui/components/ui/progress';
import { getUsedPercent } from './describe-usage';

export function UsageMeter({ usage }: { usage: AssistantUsage }) {
  return <Progress aria-label="AI used this month" value={getUsedPercent(usage)} />;
}
