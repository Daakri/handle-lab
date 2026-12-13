import { defineConfig } from 'astro/config';
import vercel from '@astrojs/vercel';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';

// Pages are prerendered; only /api/* routes opt out and run as Vercel functions.
export default defineConfig({
  output: 'static',
  adapter: vercel(),
  integrations: [react()],
  devToolbar: { enabled: false },
  vite: { plugins: [tailwindcss()] },
});
