import { existsSync } from 'node:fs';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { isId } from '../../src/shared/ids.ts';

/** In these folders every subfolder is one feature with an index.ts or index.tsx. */
export const featureFolders = [
  'src/web/pages',
  'src/assistant/intents',
  'src/assistant/taggers',
  'src/data/publish',
  'scripts/ingest',
];

/**
 * Writes index.gen.ts in each feature folder. Its default export maps the name of each subfolder
 * to that subfolder's default export, in alphabetical order.
 */
export async function writeIndexes(root: string): Promise<void> {
  for (const folder of featureFolders) {
    const path = join(root, folder);
    await mkdir(path, { recursive: true });
    const names = (await readdir(path, { withFileTypes: true }))
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();
    const imports = names.map((name, index) => {
      if (!isId(name)) throw new Error(`${folder}/${name}: use lower-case words and hyphens`);
      const entry = ['index.ts', 'index.tsx'].find((file) => existsSync(join(path, name, file)));
      if (!entry) throw new Error(`${folder}/${name} has no index.ts or index.tsx`);
      return `import feature${index} from './${name}/${entry}';`;
    });
    const content = [
      '// Written by scripts/generate.ts. Do not edit it.',
      ...imports,
      'export default {',
      ...names.map((name, index) => `  '${name}': feature${index},`),
      '};',
      '',
    ].join('\n');
    // An unchanged file is left alone. Otherwise the dev server would see a change and rebuild.
    const file = join(path, 'index.gen.ts');
    const current = await readFile(file, 'utf8').catch(() => undefined);
    if (current !== content) await writeFile(file, content);
  }
}
