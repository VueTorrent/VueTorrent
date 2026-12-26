export function titleCase(str: string): string {
  if (str.length == 0) return str

  return str
    .split(' ')
    .map(w => w[0] && w[0].toUpperCase() + w.substring(1).toLowerCase())
    .join(' ')
}

export function capitalize(str: string): string {
  if (str.length == 0) return str

  str = str.toLowerCase()

  return str.charAt(0).toUpperCase() + str.slice(1)
}

/**
 * (25[0-5]|2[0-4][0-9]|1[0-9]{2}|[1-9]?[0-9])\.  # IPv4 octet 1
 * (25[0-5]|2[0-4][0-9]|1[0-9]{2}|[1-9]?[0-9])\.  # IPv4 octet 2
 * (25[0-5]|2[0-4][0-9]|1[0-9]{2}|[1-9]?[0-9])\.  # IPv4 octet 3
 * (25[0-5]|2[0-4][0-9]|1[0-9]{2}|[1-9]?[0-9])    # IPv4 octet 4
 *
 * source: https://www.ditig.com/validating-ipv4-and-ipv6-addresses-with-regexp#combined-ipv4-and-ipv6-validation
 */
function getIpv4RegExp() {
  return /(25[0-5]|2[0-4][0-9]|1[0-9]{2}|[1-9]?[0-9])\.(25[0-5]|2[0-4][0-9]|1[0-9]{2}|[1-9]?[0-9])\.(25[0-5]|2[0-4][0-9]|1[0-9]{2}|[1-9]?[0-9])\.(25[0-5]|2[0-4][0-9]|1[0-9]{2}|[1-9]?[0-9])/gi
}

/**
 * (?:[0-9A-Fa-f]{1,4}:){7}[0-9A-Fa-f]{1,4}|               # full address
 * (?:[0-9A-Fa-f]{1,4}:){1,7}:|                            # :: suffix
 * :(?::[0-9A-Fa-f]{1,4}){1,7}|                            # :: prefix
 * (?:[0-9A-Fa-f]{1,4}:){1,6}:[0-9A-Fa-f]{1,4}|            # compressed
 * (?:[0-9A-Fa-f]{1,4}:){1,5}(?::[0-9A-Fa-f]{1,4}){1,2}|
 * (?:[0-9A-Fa-f]{1,4}:){1,4}(?::[0-9A-Fa-f]{1,4}){1,3}|
 * (?:[0-9A-Fa-f]{1,4}:){1,3}(?::[0-9A-Fa-f]{1,4}){1,4}|
 * (?:[0-9A-Fa-f]{1,4}:){1,2}(?::[0-9A-Fa-f]{1,4}){1,5}|
 * [0-9A-Fa-f]{1,4}:(?:(?::[0-9A-Fa-f]{1,4}){1,6})|
 * :(?:(?::[0-9A-Fa-f]{1,4}){1,6})
 *
 * source: https://www.ditig.com/validating-ipv4-and-ipv6-addresses-with-regexp#combined-ipv4-and-ipv6-validation
 */
function getIpv6RegExp() {
  return /((?:[0-9A-Fa-f]{1,4}:){7}[0-9A-Fa-f]{1,4}|(?:[0-9A-Fa-f]{1,4}:){1,7}:|:(?::[0-9A-Fa-f]{1,4}){1,7}|(?:[0-9A-Fa-f]{1,4}:){1,6}:[0-9A-Fa-f]{1,4}|(?:[0-9A-Fa-f]{1,4}:){1,5}(?::[0-9A-Fa-f]{1,4}){1,2}|(?:[0-9A-Fa-f]{1,4}:){1,4}(?::[0-9A-Fa-f]{1,4}){1,3}|(?:[0-9A-Fa-f]{1,4}:){1,3}(?::[0-9A-Fa-f]{1,4}){1,4}|(?:[0-9A-Fa-f]{1,4}:){1,2}(?::[0-9A-Fa-f]{1,4}){1,5}|[0-9A-Fa-f]{1,4}:(?:(?::[0-9A-Fa-f]{1,4}){1,6})|:(?:(?::[0-9A-Fa-f]{1,4}){1,6}))/gi
}

/**
 * Protocol (Optional): http, https, udp
 *
 * Hostname (Required): should match any valid hostname or IP address
 *
 * Example:
 * www.example.com
 * 192.168.1.1:8080
 * [2001:db8::1]
 *
 * Port (Optional): should match any port number
 *
 * Path (Optional): should match any string appended to the URL, excluding trailing punctuation like dots and commas.
 * A query or fragment can also follow the hostname directly, like in https://example.com?id=5
 */
function getUrlRegExp() {
  return /(?<protocol>(?:https?|udp):\/\/)?(?<host>(?<![_a-zA-Z0-9])[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}|\d{1,3}(?:\.\d{1,3}){3}|\[[a-fA-F0-9:]+])(?<port>:\d+)?(?<path>\/(?:\S*[^\s.,:;!?])?|[?#]\S*[^\s.,:;!?])?/gi
}

/**
 * Common two-level public suffixes, where the registrable domain has three
 * labels (`example.co.uk`, not `co.uk`). Without these, every tracker under
 * such a suffix collapses into a single `co.uk` / `com.au` entry in the
 * tracker filter. This is a curated subset of the public suffix list, not
 * the whole list: shipping the full list (or a dependency for it) is not
 * worth it for grouping tracker domains.
 */
const twoLevelSuffixes = new Set([
  'ac.cn',
  'ac.id',
  'ac.il',
  'ac.in',
  'ac.jp',
  'ac.kr',
  'ac.nz',
  'ac.th',
  'ac.uk',
  'ac.za',
  'asn.au',
  'co.id',
  'co.il',
  'co.in',
  'co.jp',
  'co.ke',
  'co.kr',
  'co.nz',
  'co.th',
  'co.uk',
  'co.za',
  'com.ar',
  'com.au',
  'com.bd',
  'com.br',
  'com.cn',
  'com.co',
  'com.eg',
  'com.gh',
  'com.hk',
  'com.mx',
  'com.my',
  'com.ng',
  'com.np',
  'com.ph',
  'com.pk',
  'com.pl',
  'com.sg',
  'com.tr',
  'com.tw',
  'com.ua',
  'com.vn',
  'edu.ar',
  'edu.au',
  'edu.br',
  'edu.cn',
  'edu.hk',
  'edu.in',
  'edu.mx',
  'edu.my',
  'edu.ph',
  'edu.pl',
  'edu.sg',
  'edu.tr',
  'edu.tw',
  'edu.ua',
  'edu.vn',
  'firm.in',
  'gen.in',
  'go.id',
  'go.jp',
  'go.kr',
  'go.th',
  'gob.ar',
  'gob.mx',
  'gov.ar',
  'gov.au',
  'gov.bd',
  'gov.br',
  'gov.cn',
  'gov.eg',
  'gov.hk',
  'gov.il',
  'gov.in',
  'gov.my',
  'gov.ng',
  'gov.ph',
  'gov.pk',
  'gov.pl',
  'gov.sg',
  'gov.tr',
  'gov.tw',
  'gov.ua',
  'gov.uk',
  'gov.vn',
  'govt.nz',
  'id.au',
  'idv.hk',
  'idv.tw',
  'in.th',
  'ind.in',
  'me.uk',
  'my.id',
  'ne.jp',
  'ne.kr',
  'net.ar',
  'net.au',
  'net.br',
  'net.cn',
  'net.hk',
  'net.il',
  'net.in',
  'net.mx',
  'net.my',
  'net.nz',
  'net.ph',
  'net.pk',
  'net.pl',
  'net.sg',
  'net.th',
  'net.tr',
  'net.tw',
  'net.ua',
  'net.uk',
  'net.vn',
  'or.id',
  'or.jp',
  'or.kr',
  'or.th',
  'org.ar',
  'org.au',
  'org.bd',
  'org.br',
  'org.cn',
  'org.eg',
  'org.hk',
  'org.il',
  'org.in',
  'org.mx',
  'org.my',
  'org.ng',
  'org.nz',
  'org.ph',
  'org.pk',
  'org.pl',
  'org.sg',
  'org.tr',
  'org.tw',
  'org.ua',
  'org.uk',
  'org.vn',
  'org.za',
  'sch.id',
  'sch.uk',
  'web.id',
])

/** Labels of a hostname, without userinfo or the empty label of a trailing dot. */
function hostnameParts(hostname: string): string[] {
  return hostname
    .split('@')
    .pop()!
    .split('.')
    .filter(part => part !== '')
}

/** How many labels the public suffix of a hostname spans: 2 for `co.uk`, else 1. */
function publicSuffixLength(parts: string[]): number {
  return parts.length >= 3 && twoLevelSuffixes.has(parts.slice(-2).join('.').toLowerCase()) ? 2 : 1
}

export function extractHostname(url: string): string {
  // Handle IPv6 addresses (with or without protocol)
  const ipv6Match = url.match(/(?::\/\/\[|^\[)([^\]]+)\]/)
  if (ipv6Match) {
    // Validate using proper IPv6 regex
    const ipv6Content = ipv6Match[1]
    if (getIpv6RegExp().test(ipv6Content)) {
      return `[${ipv6Content}]`
    }
  }

  // Handle IPv4 addresses and domain names with protocol
  const matchWithProtocol = url.match(/:\/\/(?:[^/@?#]+@)?(?:www[0-9]?\.)?([^/:?#]+)/i)
  if (matchWithProtocol) {
    const hostname = matchWithProtocol[1]

    // Check if it's an IPv4 address
    if (getIpv4RegExp().test(hostname)) {
      return hostname
    }

    // For domain names, extract the registrable domain: the public suffix
    // (`com`, but also `co.uk`) plus one label in front of it
    const parts = hostnameParts(hostname)
    if (parts.length >= 2) {
      return parts.slice(-(publicSuffixLength(parts) + 1)).join('.')
    }
    return hostname
  }

  // Handle IPv4 addresses without protocol
  const ipv4Match = url.match(/^([^/:]+)(?::\d+)?(?:\/.*)?$/)
  if (ipv4Match && getIpv4RegExp().test(ipv4Match[1])) {
    return ipv4Match[1]
  }

  return ''
}

export function getDomainBody(string: string): string {
  // Handle IPv6 addresses (with or without protocol) - return the full IPv6 address with brackets
  const ipv6Match = string.match(/(?::\/\/(\[[^\]]+\])|^(\[[^\]]+\])(?::\d+)?(?:\/.*)?$)/)
  if (ipv6Match) {
    const ipv6WithBrackets = ipv6Match[1] || ipv6Match[2]
    const ipv6Content = ipv6WithBrackets.slice(1, -1) // Remove brackets for validation
    if (getIpv6RegExp().test(ipv6Content)) {
      return ipv6WithBrackets // Return with brackets
    }
  }

  // Handle IPv4 addresses (with or without protocol) - return the full IPv4 address
  const ipv4Match = string.match(/^(?:.*:\/\/)?(?:[^/@?#]+@)?([^/:?#]+)(?::\d+)?(?:[/?#].*)?$/)
  if (ipv4Match && getIpv4RegExp().test(ipv4Match[1])) {
    return ipv4Match[1]
  }

  // Handle domain names (with or without protocol) - extract the label in
  // front of the public suffix (`example` in `tracker.example.co.uk`)
  const hostMatch = string.match(/^(?:.*:\/\/)?(?:[^/@?#]+@)?([^/:?#]+)(?::\d+)?(?:[/?#].*)?$/)
  if (hostMatch && /^[\p{L}\p{N}._-]+$/u.test(hostMatch[1])) {
    const parts = hostnameParts(hostMatch[1])
    if (parts.length >= 2) {
      return parts[parts.length - publicSuffixLength(parts) - 1]
    }
  }

  return ''
}

/**
 * Split off the characters at the end of a matched path that belong to the surrounding text: a closing bracket that closes nothing inside the path
 * (`(see https://example.com/page)`), a quote, or sentence punctuation that was shielded by such a bracket (`.../page.)`).
 * A balanced bracket is part of the URL, as in `.../wiki/Foo_(bar)`.
 */
function trimUrlPath(path: string | undefined): [string | undefined, string] {
  if (!path) return [path, '']

  // How many more closing than opening brackets the path has. Counted once, because a comment can end with a long run of brackets
  const unmatched: Record<string, number> = { ')': 0, ']': 0, '}': 0 }
  const openingToClosing: Record<string, string> = { '(': ')', '[': ']', '{': '}' }
  for (const char of path) {
    if (char in unmatched) unmatched[char]++
    else if (char in openingToClosing) unmatched[openingToClosing[char]]--
  }

  let end = path.length
  while (end > 0) {
    const char = path[end - 1]
    if (char in unmatched) {
      if (unmatched[char] <= 0) break
      unmatched[char]--
    } else if (!`.,:;!?'">`.includes(char)) {
      break
    }
    end--
  }
  return [path.slice(0, end), path.slice(end)]
}

export function splitByUrl(data: string) {
  const splitted = data.split(getUrlRegExp())
  const result = []
  let pendingText = ''

  for (let i = 0; i < splitted.length; i++) {
    if (i % 5 === 0) {
      result.push({ raw: pendingText + splitted[i], isUrl: false })
      pendingText = ''
      continue
    }

    const protocol = splitted[i]
    const host = splitted[i + 1]
    const port = splitted[i + 2]
    const [path, trailingText] = trimUrlPath(splitted[i + 3])
    pendingText = trailingText

    result.push({
      protocol,
      host,
      port,
      path,
      raw: (protocol ?? '') + (host ?? '') + (port ?? '') + (path ?? ''),
      isUrl: true,
    })

    i += 3
  }

  if (pendingText) result.push({ raw: pendingText, isUrl: false })

  return result.filter(part => part.raw && part.raw != '')
}

export function isValidUri(data: string, allowedProtocols: string[] = ['http:', 'https:', 'udp:']) {
  try {
    const parsedURL = new URL(data)
    return allowedProtocols.includes(parsedURL.protocol)
  } catch (_) {
    return false
  }
}

export function codeToFlag(code: string) {
  const magicNumber = 0x1f1a5

  code = code.toUpperCase()
  const codePoints = [...code].map(c => magicNumber + c.charCodeAt(0))
  const char = String.fromCodePoint(...codePoints)
  const url = 'https://cdn.jsdelivr.net/npm/twemoji/2/svg/' + `${codePoints[0].toString(16)}-${codePoints[1].toString(16)}.svg`

  return {
    char,
    url,
  }
}

/**
 * Letters that NFD does not decompose into a base letter plus diacritics, mapped to the
 * spelling users type when searching without them (`strasse` for `Straße`, `soren` for `Søren`).
 * Keys are lowercase because `normalize` lowercases first.
 */
const nonDecomposingLetters: Record<string, string> = {
  ß: 'ss',
  æ: 'ae',
  œ: 'oe',
  ø: 'o',
  đ: 'd',
  ð: 'd',
  ł: 'l',
  þ: 'th',
  ħ: 'h',
  ŋ: 'n',
  ŧ: 't',
  ı: 'i',
  ſ: 's',
}

export function normalize(data: string | undefined) {
  return (
    data
      ?.toLowerCase()
      .normalize('NFD')
      .replace(/\p{Diacritic}/gu, '')
      .replace(/[ßæœøđðłþħŋŧıſ]/g, letter => nonDecomposingLetters[letter]) ?? ''
  )
}
