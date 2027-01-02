import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig({
  plugins: [react()],
  test: {
    globals: true,
    environment: 'happy-dom',
    server: { deps: { inline: ['@plait-board/react-board'] } },
    projects: [
      {
        extends: true,
        test: {
          name: 'default',
          globalSetup: ['./tests/__mocks__/database.mts'],
          setupFiles: ['./tests/__mocks__/setup.mts'],
          include: [
            'tests/**/*.test.{ts,tsx}',
            'packages/ui/**/*.test.{ts,tsx}',
            'packages/ai/**/*.test.{ts,tsx}',
            'packages/plait-utils/**/*.test.{ts,tsx}',
            'packages/storage/**/*.test.{ts,tsx}', 'packages/collections/**/*.test.{ts,tsx}',
            'packages/shared/**/*.test.{ts,tsx}',
            'packages/file-utils/**/*.test.{ts,tsx}',
            'packages/excalidraw-to-thinkix/**/*.test.{ts,tsx}',
            'packages/mermaid-to-thinkix/**/*.test.{ts,tsx}',
            'packages/collaboration/**/*.test.{ts,tsx}',
          ],
          exclude: ['tests/plait/**', 'tests/server/**'],
        },
      },
      {
        extends: true,
        test: {
          name: 'plait',
          include: ['tests/plait/**/*.test.{ts,tsx}'],
          server: { deps: { inline: [/plait/, /roughjs/, /is-hotkey/] } },
        },
      },
      {
        extends: true,
        test: {
          name: 'server',
          environment: 'node',
          globalSetup: ['./tests/__mocks__/database.mts'],
          include: ['packages/board-tools/**/*.test.ts', 'tests/server/**/*.test.ts'],
          server: { deps: { inline: [/plait/, /roughjs/, /is-hotkey/] } },
        },
      },
    ],
    exclude: [
      'node_modules/**',
      '**/node_modules/**',
      'scratch/**',
      '**/scratch/**',
      '.next/**',
      'tests/e2e/**',
      '**/drawnix-develop/**',
    ],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json-summary', 'html', 'lcov'],
      reportsDirectory: './coverage',
      exclude: [
        'node_modules/**',
        'scratch/**',
        '.next/**',
        'tests/**',
        '**/*.d.ts',
        '**/*.config.*',
        '**/index.ts',
        'app/**',
        'features/**',
        'packages/ui/src/components/**',
        'packages/ui/src/hooks/**',
        'packages/storage/lib/**',
        'packages/collaboration/src/hooks/**',
      ],
    },
    testTimeout: 10000,
    hookTimeout: 10000,
    maxWorkers: 4,
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './'),
      '@thinkix/ui': path.resolve(__dirname, './packages/ui/src'),
      '@thinkix/ai': path.resolve(__dirname, './packages/ai/src'),
      'thinkix-dsl': path.resolve(__dirname, './packages/thinkix-dsl/src'),
      '@thinkix/board-tools': path.resolve(__dirname, './packages/board-tools/src'),
      '@thinkix/plait-utils': path.resolve(__dirname, './packages/plait-utils/lib'),
      '@thinkix/collections': path.resolve(__dirname, './packages/collections/src'),
      '@thinkix/storage': path.resolve(__dirname, './packages/storage/lib'),
      '@thinkix/shared': path.resolve(__dirname, './packages/shared/src'),
      '@thinkix/file-utils': path.resolve(__dirname, './packages/file-utils/src'),
      '@thinkix/excalidraw-to-thinkix': path.resolve(__dirname, './packages/excalidraw-to-thinkix/src'),
      '@thinkix/mermaid-to-thinkix': path.resolve(__dirname, './packages/mermaid-to-thinkix/src'),
      '@thinkix/collaboration': path.resolve(__dirname, './packages/collaboration/src'),
      '@/features': path.resolve(__dirname, './features'),
      '@/shared': path.resolve(__dirname, './shared'),
      '@/packages': path.resolve(__dirname, './packages'),
    },
  },
  define: {
    'process.env.NODE_ENV': '"test"',
  },
});
