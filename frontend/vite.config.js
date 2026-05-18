import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 3000,
    proxy: {
      '/api': {
        target: 'http://localhost:5000',
        changeOrigin: true,
      }
    }
  },
  // The production container runs `vite preview`, which is only ever reached
  // through the nginx reverse proxy (whose server_name already restricts the
  // accepted hosts), so the preview host-check is redundant here.
  preview: {
    port: 3000,
    host: true,
    allowedHosts: true,
  },
});
