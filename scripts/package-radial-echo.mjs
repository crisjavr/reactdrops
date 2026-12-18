import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { withReactDropsLicense } from './registry-license.mjs';

const files = [
  'radial-echo.tsx',
  'radial-echo-renderer.ts',
  'radial-echo-shaders.ts',
  'radial-echo.css',
];

export async function packageRadialEcho(root) {
  return Promise.all(
    files.map(async (name) => ({
      name,
      path: `components/${name}`,
      target: `@components/${name}`,
      type: name.endsWith('.ts') ? 'registry:lib' : 'registry:ui',
      content: withReactDropsLicense(
        await readFile(resolve(root, 'packages/components/src/radial-echo', name), 'utf8'),
      ),
    })),
  );
}
