import { defineMiddleware } from 'astro:middleware';
import { tagOutboundLinks } from './lib/outbound-links';

/** Runs at build time for static pages, and per request in dev. */
export const onRequest = defineMiddleware(async (_context, next) => {
  const response = await next();
  if (!response.headers.get('content-type')?.includes('text/html')) return response;

  const headers = new Headers(response.headers);
  headers.delete('content-length');

  return new Response(tagOutboundLinks(await response.text()), {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
});
