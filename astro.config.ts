import { readdirSync } from 'node:fs';
import { defineConfig } from 'astro/config';
import node from '@astrojs/node';
import vercel from '@astrojs/vercel';
import react from '@astrojs/react';
import keystatic from '@keystatic/astro';

export default defineConfig({
  site: 'https://keydifference.com',
  output: 'server',
  // On Vercel use its adapter; pages read snapshots/ and content/ from disk at runtime, so ship them with the function.
  adapter: process.env.VERCEL ? vercel({ includeFiles: ['snapshots', 'content'].flatMap(d => readdirSync(d, { recursive: true, withFileTypes: true }).filter(f => f.isFile()).map(f => `${f.parentPath}/${f.name}`)) }) : node({ mode: 'standalone' }),
  integrations: [react(), keystatic()],
  // Trust these Host headers; otherwise Astro sees "localhost" and Keystatic's GitHub callback URL breaks.
  security: { allowedDomains: [{ hostname: 'key-difference-site.vercel.app', protocol: 'https' }, { hostname: 'keydifference.com', protocol: 'https' }, { hostname: 'www.keydifference.com', protocol: 'https' }] },
  trailingSlash: 'ignore',
  // Keystatic's admin UI breaks ("outside of KeystarProvider") if Vite loads two copies of these packages.
  vite: { resolve: { dedupe: ['react', 'react-dom', 'yjs', '@keystar/ui', '@keystatic/core'] }, optimizeDeps: { include: ['yjs'], exclude: ['@keystatic/astro'] } },
});
