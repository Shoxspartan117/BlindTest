export const BASE_PATH = import.meta.env.BASE_URL || '/'

export function routePath(route = '') {
  return `${BASE_PATH}${route.replace(/^\/+/, '')}`
}

export function currentRoute(pathname = window.location.pathname) {
  let route = pathname
  if (BASE_PATH !== '/' && pathname.startsWith(BASE_PATH)) route = pathname.slice(BASE_PATH.length)
  return route.replace(/^\/+|\/+$/g, '')
}
