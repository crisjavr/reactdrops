import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { withReactDropsLicense } from './registry-license.mjs';

const modules = [
  'enamel-badge/index.ts',
  'enamel-badge/enamel-badge.tsx',
  'enamel-badge/enamel-material.ts',
  'enamel-badge/enamel-worker.ts',
  'enamel-badge/enamel-studio.ts',
];

export async function packageEnamelBadge(root) {
  return Promise.all(
    modules.map(async (name) => ({
      name,
      path: `components/${name}`,
      target: `@components/${name}`,
      type: name.endsWith('.ts') ? 'registry:lib' : 'registry:ui',
      content: withReactDropsLicense(
        await readFile(resolve(root, 'packages/components/src', name), 'utf8'),
      ),
    })),
  );
}
