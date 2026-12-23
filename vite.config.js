import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  server: { open: false, port: 5180 },
  preview: { open: false, port: 5181 },
});
