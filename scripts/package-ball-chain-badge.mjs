import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { withReactDropsLicense } from './registry-license.mjs';

const modules = [
  'ball-chain-badge/index.ts',
  'ball-chain-badge/ball-chain-badge.tsx',
  'ball-chain-badge/chain-physics.ts',
  'ball-chain-badge/chain-plate.ts',
  'ball-chain-badge/chain-shaders.ts',
  'ball-chain-badge/chain-studio.ts',
  // Shared with Enamel Badge, which installs the same two files.
  'enamel-badge/enamel-material.ts',
  'enamel-badge/enamel-worker.ts',
];

export async function packageBallChainBadge(root) {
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
