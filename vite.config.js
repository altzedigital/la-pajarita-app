import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  console.log('VITE_FIREBASE_PROJECT_ID:', env.VITE_FIREBASE_PROJECT_ID || 'FALTA');

  return {
    plugins: [react()],
    server: {
      host: true,
      allowedHosts: ['sb-635cqdib60ms.vercel.run', '.vercel.run', '.vercel.app']
    },
    preview: {
      host: true,
      allowedHosts: ['sb-635cqdib60ms.vercel.run', '.vercel.run', '.vercel.app']
    }
  };
});
