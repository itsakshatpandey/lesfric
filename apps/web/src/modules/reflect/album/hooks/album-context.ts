import { createContext, useContext } from 'react';
import type { AlbumApi } from '../api/album-api';

export const AlbumContext = createContext<AlbumApi | null>(null);

export function useAlbumApi(): AlbumApi {
  const value = useContext(AlbumContext);
  if (!value) throw new Error('Album components must be rendered inside AlbumContext');
  return value;
}
