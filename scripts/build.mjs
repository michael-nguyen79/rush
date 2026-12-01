import { copyFile, mkdir, rm } from 'node:fs/promises';

const web = new URL('../web/', import.meta.url);
const dist = new URL('../dist/', import.meta.url);
const files = [
    'app.js',
    'index.html',
    'puzzles.js',
    'puzzles.json',
    'style.css',
    'vendor/NOTICE.txt',
    'vendor/SHA256SUMS.txt',
    'vendor/jquery-3.3.1.LICENSE.txt',
    'vendor/jquery-3.3.1.min.js',
    'vendor/p5-0.6.1.LICENSE.txt',
    'vendor/p5-0.6.1.min.js',
    'vendor/sizzle.LICENSE.txt',
];

await rm(dist, { recursive: true, force: true });
await mkdir(new URL('vendor/', dist), { recursive: true });
await Promise.all([
    ...files.map((file) => copyFile(new URL(file, web), new URL(file, dist))),
    copyFile(new URL('../LICENSE.md', import.meta.url), new URL('LICENSE.md', dist)),
]);
