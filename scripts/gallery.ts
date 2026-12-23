import { mkdir, writeFile } from 'node:fs/promises';
import { galleryFile, galleryFolder, galleryPage } from './lib/gallery.ts';

const page = await galleryPage();
await mkdir(galleryFolder, { recursive: true });
await writeFile(galleryFile, page);
console.log(`Every component in every state: ${galleryFile}`);
