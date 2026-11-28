import { copyFile, cp } from 'node:fs/promises';

for (const name of ['index.html', 'style.css', 'MAP-SOURCES.md']) {
  await copyFile(name, 'dist/' + name);
}
await cp('media', 'dist/media', { recursive: true });
