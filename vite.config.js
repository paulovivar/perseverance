import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    // Proxy a la NASA: el navegador pide /nasa/... a nuestro servidor y Vite lo trae
    // de mars.nasa.gov en el momento (evita depender de CORS del navegador).
    proxy: {
      '/nasa': {
        target: 'https://mars.nasa.gov',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/nasa/, ''),
        // La NASA rechaza (403) los navegadores automatizados ("HeadlessChrome").
        // El proxy se identifica con un nombre propio en vez de reenviar el del navegador.
        headers: { 'User-Agent': 'perseverance-class-sim/0.1 (Vite dev proxy)' },
      },
    },
  },
});
