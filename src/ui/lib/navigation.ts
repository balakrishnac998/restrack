import { useEffect, useState } from 'react';
import { APP_PAGE_PATH, AppRoute } from '@/shared/constants/app';

const HASH_PREFIX = '#/';
const QUERY_SEPARATOR = '?';

export const appUrl = (route: AppRoute, query = ''): string =>
  chrome.runtime.getURL(`${APP_PAGE_PATH}${HASH_PREFIX}${route}${query ? `${QUERY_SEPARATOR}${query}` : ''}`);

export const openAppPage = (route: AppRoute, query = ''): void => {
  void chrome.tabs.create({ url: appUrl(route, query) });
};

export interface HashLocation {
  readonly route: AppRoute;
  readonly params: URLSearchParams;
}

const ROUTES = new Set<string>(Object.values(AppRoute));

const parseHash = (hash: string): HashLocation => {
  const [path = '', query = ''] = hash.replace(HASH_PREFIX, '').split(QUERY_SEPARATOR);
  return {
    route: ROUTES.has(path) ? (path as AppRoute) : AppRoute.Dashboard,
    params: new URLSearchParams(query),
  };
};

export const navigate = (route: AppRoute, query = ''): void => {
  window.location.hash = `${HASH_PREFIX}${route}${query ? `${QUERY_SEPARATOR}${query}` : ''}`;
};

export const useHashLocation = (): HashLocation => {
  const [location, setLocation] = useState(() => parseHash(window.location.hash));
  useEffect(() => {
    const onChange = () => setLocation(parseHash(window.location.hash));
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return location;
};
