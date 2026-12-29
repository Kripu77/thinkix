import type { ComponentType } from 'react';
import { createRoot } from 'react-dom/client';
import type { RenderComponentRef } from '@plait/common';

export function renderComponent<P extends object>(
  Component: ComponentType<P>,
  container: Element | DocumentFragment,
  props: P
): RenderComponentRef<P> {
  const root = createRoot(container);
  let currentProps = props;
  root.render(<Component {...currentProps} />);

  return {
    // React cannot unmount a root while another render is in progress.
    destroy: () => void setTimeout(() => root.unmount(), 0),
    update: (changedProps) => {
      currentProps = { ...currentProps, ...changedProps };
      root.render(<Component {...currentProps} />);
    },
  };
}
