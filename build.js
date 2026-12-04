#!/usr/bin/env node
// BoliFlow Frontend — Production Build Script
// Copies all frontend files to dist/ for nginx to serve.
// Vite dev server is used for development (npm run dev).

import { cpSync, mkdirSync, existsSync, rmSync } from 'fs';
import { execSync } from 'child_process';

const DIST = 'dist';

console.log('🔨 Building BoliFlow frontend...\n');

// Clean dist/
if (existsSync(DIST)) {
  rmSync(DIST, { recursive: true });
}
mkdirSync(DIST);

// Copy source files
const copies = [
  ['index.html', 'index.html'],
  ['cfd.html', 'cfd.html'],
  ['kiosk.html', 'kiosk.html'],
  ['order.html', 'order.html'],
  ['receipt.html', 'receipt.html'],
  ['js', 'js'],
  ['css', 'css'],
  ['src', 'src'],
  ['vendor', 'vendor'],
];

for (const [from, to] of copies) {
  if (!existsSync(from)) {
    console.log(`  ⚠️  ${from} not found — skipped`);
    continue;
  }
  const dest = `${DIST}/${to}`;
  console.log(`  📦 ${from} → ${dest}`);
  cpSync(from, dest, { recursive: true });
}

console.log(`\n✅ Build complete → ${DIST}/`);
console.log(`   Serve with: npx serve dist  (or nginx in production)`);
