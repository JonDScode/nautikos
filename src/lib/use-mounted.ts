import { useSyncExternalStore } from 'react';

const subscribe = () => () => {};

/** True after hydration on the client (e.g. before rendering a portal). */
export function useMounted(): boolean {
  return useSyncExternalStore(subscribe, () => true, () => false);
}
