import { SITE_URL } from '../consts';

const SITE_HOST = bareHost(new URL(SITE_URL).hostname);

/** Our own hosts, plus X, which ignores ?ref= and whose embeds rely on clean tweet URLs. */
const SKIPPED_HOSTS = new Set([
  SITE_HOST,
  'jonpurvis.github.io',
  'localhost',
  'x.com',
  'twitter.com',
  't.co',
]);

/** Links already carrying attribution are left alone, as Ghost did. */
const ATTRIBUTION_PARAMS = ['ref', 'utm_source', 'source'];

/** Scripts, styles and comments are matched first so that any markup inside them is skipped. */
const LINK_RE =
  /<!--[\s\S]*?-->|<(script|style)\b[\s\S]*?<\/\1\s*>|(<a\s(?:[^>"']|"[^"]*"|'[^']*')*?\bhref=)("[^"]*"|'[^']*')/gi;

function bareHost(hostname: string): string {
  return hostname.replace(/^www\./, '');
}

/** Takes and returns an HTML-escaped href, leaving everything but the added param untouched. */
function addRef(href: string): string {
  if (!/^(?:https?:)?\/\//i.test(href)) return href;

  let url: URL;
  try {
    url = new URL(href.replace(/&(?:amp|#38|#x26);/gi, '&'), SITE_URL);
  } catch {
    return href;
  }

  if (SKIPPED_HOSTS.has(bareHost(url.hostname))) return href;
  if (ATTRIBUTION_PARAMS.some((param) => url.searchParams.has(param))) return href;

  // Work from the parsed hash, as an escaped href can contain "#" within an entity.
  const hashStart = url.hash ? href.search(/(?<!&)#/) : -1;
  const base = hashStart === -1 ? href : href.slice(0, hashStart);
  const hash = hashStart === -1 ? '' : href.slice(hashStart);
  const separator = url.search ? '&amp;' : '?';

  return `${base}${separator}ref=${SITE_HOST}${hash}`;
}

/** Adds ?ref=<this site> to every external link in an HTML document. */
export function tagOutboundLinks(html: string): string {
  return html.replace(LINK_RE, (match, _tag, before?: string, quoted?: string) => {
    if (!before || !quoted) return match;
    const quote = quoted[0];
    return `${before}${quote}${addRef(quoted.slice(1, -1))}${quote}`;
  });
}
