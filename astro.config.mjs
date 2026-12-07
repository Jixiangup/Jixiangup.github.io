import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  site: 'https://liujixiang.me',
  trailingSlash: 'always',
  vite: {
    plugins: [tailwindcss()],
  },
});
