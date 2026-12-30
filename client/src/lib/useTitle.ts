import { useEffect } from 'react';

/** Sidans titel i webbläsarfliken. */
export function useTitle(title: string) {
  useEffect(() => {
    document.title = `${title} | Salongen`;
  }, [title]);
}
