import { HeartIcon } from '@phosphor-icons/react/ssr';
import { Button } from '@thinkix/ui/components/ui/button';
import { SPONSORS_URL } from '@/shared/constants/links';

export function SupportButton() {
  return (
    <Button asChild variant="outline">
      <a href={SPONSORS_URL} rel="noreferrer" target="_blank">
        <HeartIcon />
        Support Thinkix
      </a>
    </Button>
  );
}
