import { useState, useEffect } from 'react';

/** matchMedia can be missing (old WebViews, jsdom in tests): treat that as "no match". */
const getMedia = (query: string) =>
  typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia(query) : null;

export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(() => getMedia(query)?.matches ?? false);

  useEffect(() => {
    const media = getMedia(query);
    if (!media) return;
    const listener = () => setMatches(media.matches);
    media.addEventListener('change', listener);
    return () => media.removeEventListener('change', listener);
  }, [query]);

  return matches;
}
