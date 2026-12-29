import '@testing-library/jest-dom/vitest';
import { vi, afterEach } from 'vitest';

HTMLCanvasElement.prototype.getContext = vi.fn(() => ({
  measureText: (text: string) => ({ width: text.length * 7 }),
  drawImage: vi.fn(),
})) as never;

vi.mock('browser-fs-access', () => ({ fileOpen: vi.fn(), fileSave: vi.fn() }));

vi.mock('@plait/core', async () => ({
  ...(await vi.importActual('@plait/core')),
  toSvgData: vi.fn(),
  getSelectedElements: vi.fn().mockReturnValue([]),
}));

vi.mock('@plait-board/react-board', () => ({
  useBoard: vi.fn(),
  useListRender: vi.fn().mockReturnValue({ update: vi.fn() }),
}));

globalThis.fetch = vi.fn();

afterEach(() => {
  vi.clearAllMocks();
});
