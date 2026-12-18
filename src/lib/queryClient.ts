import { QueryClient } from '@tanstack/react-query';

/** Clave donde se guarda la caché de consultas en el almacenamiento del celular. */
export const QUERY_CACHE_KEY = 'casitapp.query-cache';
/** Cuánto tiempo se muestra lo último cargado cuando no hay conexión. */
export const CACHE_MAX_AGE = 1000 * 60 * 60 * 24 * 7;

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      // La caché guardada solo sirve si las consultas no se descartan antes de que venza.
      gcTime: CACHE_MAX_AGE,
      retry: 2,
    },
    // Las acciones deciden solas qué hacer sin conexión (encolarse); no deben quedar en pausa.
    mutations: { networkMode: 'always' },
  },
});
