import { defineConfig } from 'vite';
import glsl from 'vite-plugin-glsl';

export default defineConfig({
  plugins: [glsl()],
  assetsInclude: ['**/*.wgsl'],
  base: '/dreaming-machine/',
  server: {
    open: true,
  },
});
