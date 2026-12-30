'use client';

import { useEffect, useEffectEvent, useState, type ComponentType } from 'react';
import { PlugsConnectedIcon } from '@phosphor-icons/react';
import { Button, Popover, PopoverContent, PopoverTrigger, toast } from '@thinkix/ui';
import { useSession } from '@/features/account/account-store';
import { forgetConnections, loadConnections } from '../connection-store';
import { useReadyConnectors } from '../ready-connectors';

const HAS_RESULT = /[?&](connected|cancelled|failed)=/;

const loadList = () => import('./ConnectorList').then((module) => module.ConnectorList);
const preloadList = () => void loadList().catch(() => {});

interface PlugButtonProps {
  isShown: boolean;
  onReturn: () => void;
}

export function PlugButton({ isShown, onReturn }: PlugButtonProps) {
  const session = useSession();
  const hasConnectors = useReadyConnectors().length > 0;
  const [List, setList] = useState<ComponentType>();
  const [isOpen, setIsOpen] = useState(false);
  const accountId = hasConnectors && session.status === 'signed-in' ? session.id : undefined;

  useEffect(() => forgetConnections, [accountId]);

  const load = useEffectEvent(async (id: string) => {
    const hasReturned = HAS_RESULT.test(location.search);
    if (!hasReturned && !isShown) return;
    if (hasReturned) onReturn();
    await loadConnections(id);
    if (!hasReturned) return;
    const { tellResult } = await import('../login-result');
    tellResult('Your question is ready to send.');
  });
  useEffect(() => {
    if (accountId) load(accountId).catch(console.error);
  }, [accountId, isShown]);

  const open = async (isWanted: boolean) => {
    if (!isWanted) return setIsOpen(false);
    try {
      const Loaded = await loadList();
      setList(() => Loaded);
      setIsOpen(true);
    } catch {
      toast.error('That did not open', { description: 'Check your connection, then reload the page.' });
    }
  };

  if (!hasConnectors) return null;
  return (
    <Popover onOpenChange={open} open={isOpen}>
      <PopoverTrigger asChild>
        <Button
          aria-label="Connectors"
          onFocus={preloadList}
          onPointerEnter={preloadList}
          size="icon"
          title="Connectors"
          type="button"
          variant="ghost"
        >
          <PlugsConnectedIcon />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" aria-label="Connectors" className="w-68 p-1 text-sm" side="top">
        {List && <List />}
      </PopoverContent>
    </Popover>
  );
}
