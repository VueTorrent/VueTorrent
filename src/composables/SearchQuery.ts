import { MaybeRefOrGetter, ref, shallowRef, toValue, watchEffect } from 'vue'
import { normalize } from '@/helpers'

type MaybeString = string | undefined

interface SearchToken {
  text: string
  /** Whether the token starts with a dash outside of quotes, e.g. `-foo` or `-"foo bar"`, but not `"-foo"` */
  isExclusion: boolean
}

export function useSearchQuery<T>(
  items: MaybeRefOrGetter<T[]>,
  searchQuery: MaybeRefOrGetter<string | null>,
  getter: (item: T) => MaybeString | MaybeString[],
  postProcess?: (items: T[]) => T[]
) {
  // Shallow: the items are only ever replaced, never mutated, so wrapping the array in a deep reactive proxy would only slow down every read
  const results = shallowRef<T[]>([])
  const isRegexMatch = ref(false)

  watchEffect(() => {
    const searchItems = toValue(items) ?? []
    const query = toValue(searchQuery) ?? ''

    const [isRegex, res] = trySearch(searchItems, query)

    isRegexMatch.value = isRegex
    results.value = postProcess ? postProcess(res) : res
  })

  /**
   * Try to search with regex or text
   * @returns [isRegex, results]
   */
  function trySearch(searchItems: T[], query: string): [boolean, T[]] {
    const trimmedQuery = query.trim()
    if (!trimmedQuery) {
      return [false, searchItems.slice()]
    }

    // Surrounding whitespace (e.g. from pasting) must not defeat the slash detection,
    // and a lone '/' or '//' is a literal search, not an empty regex matching everything
    if (trimmedQuery.length < 3 || !trimmedQuery.startsWith('/') || !trimmedQuery.endsWith('/')) {
      return [false, textSearch(searchItems, trimmedQuery)]
    }

    const regexQuery = trimmedQuery.substring(1, trimmedQuery.length - 1)

    const res = tryRegexSearch(searchItems, regexQuery)
    isRegexMatch.value = res !== null
    if (res === null) {
      return [false, textSearch(searchItems, regexQuery)]
    }
    return [true, res]
  }

  function tryRegexSearch(searchItems: T[], query: string) {
    let regex: RegExp
    try {
      regex = new RegExp(query)
    } catch {
      return null
    }

    return searchItems.filter(item => [getter(item)].flat().some(singleItem => regex.test(singleItem ?? '')))
  }

  function textSearch(searchItems: T[], query: string) {
    let tokens = tokenize(query)
    // A query made only of separators (e.g. ',') tokenizes to nothing, and an empty
    // token list would match every item: search for it literally instead
    if (tokens.length === 0) {
      tokens = [{ text: normalize(query.trim()), isExclusion: false }]
    }
    const inclusionTokens = tokens.filter(token => !token.isExclusion).map(token => token.text)
    const exclusionTokens = tokens.filter(token => token.isExclusion).map(token => token.text.slice(1))
    return searchItems.filter(item => handleIncludeTokens(item, inclusionTokens) && handleExcludeTokens(item, exclusionTokens))
  }

  function tokenize(query: string): SearchToken[] {
    const tokens = new Array<SearchToken>()
    let buffer = ''
    let quoteFlag = false
    let startsWithDash = false

    function pushBuffer() {
      // Empty tokens (from repeated or leading/trailing separators) match every item, so drop them
      if (buffer !== '') {
        // A lone "-" (e.g. "Artist - Album") is a literal dash, not an exclusion: its empty token would match, and so exclude, every item
        tokens.push({ text: buffer, isExclusion: startsWithDash && buffer !== '-' })
      }
      buffer = ''
      startsWithDash = false
    }

    for (const c of normalize(query)) {
      if (c === '"') {
        if (quoteFlag) {
          quoteFlag = false
          pushBuffer()
          continue
        } else {
          quoteFlag = true
          continue
        }
      } else if (quoteFlag) {
        // Skip process, append to buffer until quote or end
      } else if ([' ', ','].includes(c)) {
        pushBuffer()
        continue
      } else if (c === '-' && buffer === '') {
        startsWithDash = true
      }

      buffer += c
    }

    if (buffer !== '') {
      pushBuffer()
    }

    return tokens
  }

  function handleIncludeTokens(item: T, tokens: string[]) {
    return tokens.every(token => {
      let value = getter(item)
      if (!Array.isArray(value)) value = [value]
      return value.some(v => normalize(v).indexOf(token) !== -1)
    })
  }

  function handleExcludeTokens(item: T, tokens: string[]) {
    return !tokens.some(token => {
      let value = getter(item)
      if (!Array.isArray(value)) value = [value]
      return value.some(v => normalize(v).indexOf(token) !== -1)
    })
  }

  return { results, isRegexMatch }
}
