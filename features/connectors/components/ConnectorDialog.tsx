'use client';

import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@thinkix/ui';
import { findConnector } from '../catalog';
import { useConnection } from '../connection-store';
import { closeDetail, getReturnFocus, useConnectorStore } from '../connector-store';
import { ConnectorDetail } from './ConnectorDetail';

export function ConnectorDialog() {
  const { isOpen, openId } = useConnectorStore();
  const connection = useConnection(openId);
  const connector = openId && findConnector(openId);
  if (!connector) return null;

  return (
    <Dialog open={isOpen} onOpenChange={closeDetail}>
      <DialogContent
        className="flex max-h-[calc(100dvh-2rem)] max-w-114 flex-col gap-0 overflow-hidden p-0"
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          getReturnFocus()?.focus();
        }}
      >
        <ConnectorDetail key={openId} {...{ connector, connection }} Description={DialogDescription} Title={DialogTitle} />
      </DialogContent>
    </Dialog>
  );
}
