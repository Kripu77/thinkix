'use client';

import { XIcon } from '@phosphor-icons/react';
import { Button } from '@thinkix/ui';
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerTitle,
} from '@thinkix/ui/components/ui/drawer';
import { findConnector } from '../catalog';
import { useConnection } from '../connection-store';
import { closeDetail, getReturnFocus, useConnectorStore } from '../connector-store';
import { ConnectorDetail } from './ConnectorDetail';

export function ConnectorDrawer() {
  const { isOpen, openId } = useConnectorStore();
  const connection = useConnection(openId);
  const connector = openId && findConnector(openId);
  if (!connector) return null;

  return (
    <Drawer open={isOpen} onOpenChange={closeDetail}>
      <DrawerContent finalFocus={getReturnFocus}>
        <ConnectorDetail key={openId} {...{ connector, connection }} Description={DrawerDescription} Title={DrawerTitle} />
        <DrawerClose
          aria-label="Close"
          className="absolute top-3 right-2"
          render={<Button className="size-11" size="icon" variant="ghost" />}
        >
          <XIcon />
        </DrawerClose>
      </DrawerContent>
    </Drawer>
  );
}
