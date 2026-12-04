import { defineConfig } from 'astro/config';
import node from '@astrojs/node';
import react from '@astrojs/react';
import keystatic from '@keystatic/astro';

export default defineConfig({
  site: 'https://keydifference.com',
  output: 'server',
  adapter: node({ mode: 'standalone' }),
  integrations: [react(), ...(process.argv.includes('dev') ? [keystatic()] : [])],
  trailingSlash: 'ignore',
  // Keystatic's admin UI breaks ("outside of KeystarProvider") if Vite loads two copies of these packages.
  vite: { resolve: { dedupe: ['react', 'react-dom', 'yjs', '@keystar/ui', '@keystatic/core'] }, optimizeDeps: { include: ['yjs'] } },
});
