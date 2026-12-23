import { cpSync } from 'node:fs';

cpSync(new URL('../fonts/', import.meta.url), new URL('../dist/fonts/', import.meta.url), { recursive: true });
