import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Web files win over native ones, as in react-native-web's own setup.
const extensions = [
  '.web.tsx',
  '.web.ts',
  '.web.js',
  '.tsx',
  '.ts',
  '.js',
  '.json',
];

// Builds the app for the browser with react-native-web; see web/.
export default defineConfig({
  root: 'web',
  // web/public holds robots.txt, the sitemap, the 404 page, and the images that
  // `bun run build:favicons` renders from assets/brand/; Vite serves it in
  // development and copies it into the build.
  publicDir: 'public',
  plugins: [react()],
  resolve: {
    alias: [
      {
        find: /^react-native$/,
        replacement: fileURLToPath(
          new URL('./web/reactNative.ts', import.meta.url),
        ),
      },
    ],
    extensions,
  },
  // The dev server's dependency optimizer doesn't read resolve.extensions, and
  // the native files it would pick are Flow, which it can't parse.
  optimizeDeps: { rolldownOptions: { resolve: { extensions } } },
  build: {
    outDir: 'build',
    emptyOutDir: true,
  },
});
