import { describe, expect, test, vi } from 'vitest'
import {
  buildCategoryTree,
  flattenCategoryTree,
  formatCategoryCount,
  isCategoryOrDescendant,
  isValidCategoryName,
  resolveCategorySavePath,
  resolveFolderNameRules,
  toServerFolderName,
} from './categories'
import { compareVersions } from './misc'
import type { BuildInfo, Category } from '@/types/qbit/models'

function cats(...names: string[]): Category[] {
  return names.map(name => ({ name, savePath: `/save/${name}` }))
}

function countMap(record: Record<string, number> = {}) {
  return new Map(Object.entries(record))
}

function summary(tree: ReturnType<typeof buildCategoryTree>) {
  return flattenCategoryTree(tree).map(n => [n.name, n.shortName, n.parent, n.ownCount, n.totalCount])
}

describe('helpers/categories isCategoryOrDescendant', () => {
  test.each([
    ['Movies', 'Movies', true],
    ['Movies/Action', 'Movies', true],
    ['Movies/Action/Test', 'Movies', true],
    ['Movies2', 'Movies', false],
    ['Movies2/Action', 'Movies', false],
    ['Movie', 'Movies', false],
    ['Movies', 'Movies/Action', false],
  ])('isCategoryOrDescendant(%s, %s) -> %s', (category, ancestor, expected) => {
    expect(isCategoryOrDescendant(category, ancestor)).toBe(expected)
  })
})

describe('helpers/categories buildCategoryTree', () => {
  test('nests categories and aggregates counts', () => {
    const tree = buildCategoryTree(
      cats('Movies', 'Movies/Action', 'Movies/Action/Test', 'Movies/Drama', 'Music'),
      countMap({ 'Movies/Action': 2, 'Movies/Action/Test': 3, Music: 1, Movies: 1 }),
      true
    )

    expect(tree.map(n => n.name)).toEqual(['Movies', 'Music'])
    expect(summary(tree)).toEqual([
      ['Movies', 'Movies', undefined, 1, 6],
      ['Movies/Action', 'Action', 'Movies', 2, 5],
      ['Movies/Action/Test', 'Test', 'Movies/Action', 3, 3],
      ['Movies/Drama', 'Drama', 'Movies', 0, 0],
      ['Music', 'Music', undefined, 1, 1],
    ])
    expect(tree[0].children.map(n => n.name)).toEqual(['Movies/Action', 'Movies/Drama'])
  })

  test('parent without direct torrents still counts its descendants', () => {
    const tree = buildCategoryTree(cats('A', 'A/B'), countMap({ 'A/B': 4 }), true)
    expect(tree[0]).toMatchObject({ ownCount: 0, totalCount: 4 })
  })

  test('keeps original category fields on nodes', () => {
    const [node] = buildCategoryTree([{ name: 'A', savePath: '/x', downloadPathEnabled: true, downloadPath: '/dl' }], countMap(), true)
    expect(node).toMatchObject({ name: 'A', savePath: '/x', downloadPathEnabled: true, downloadPath: '/dl' })
  })

  test('segment-wise ordering keeps children right after their parent', () => {
    const tree = buildCategoryTree(cats('A/b', 'A-b', 'A', 'A B', 'A/a/x', 'A/a'), countMap(), true)
    const names = flattenCategoryTree(tree).map(n => n.name)
    const parentIndex = names.indexOf('A')
    expect(names.slice(parentIndex, parentIndex + 4)).toEqual(['A', 'A/a', 'A/a/x', 'A/b'])
    expect(tree.find(n => n.name === 'A')!.children.map(n => n.name)).toEqual(['A/a', 'A/b'])
  })

  test('similar names are not treated as descendants', () => {
    const tree = buildCategoryTree(cats('Movies', 'Movies2', 'Movies-old', 'Movies/Action'), countMap({ Movies2: 5 }), true)
    expect(tree.map(n => n.name).sort()).toEqual(['Movies', 'Movies-old', 'Movies2'])
    expect(tree.find(n => n.name === 'Movies')!.children.map(n => n.name)).toEqual(['Movies/Action'])
    expect(tree.find(n => n.name === 'Movies')!.totalCount).toBe(0)
  })

  test('attaches an orphan to its nearest existing ancestor', () => {
    const tree = buildCategoryTree(cats('A', 'A/B/C', 'A/B/C/D'), countMap({ 'A/B/C/D': 2 }), true)
    expect(summary(tree)).toEqual([
      ['A', 'A', undefined, 0, 2],
      ['A/B/C', 'B/C', 'A', 0, 2],
      ['A/B/C/D', 'D', 'A/B/C', 2, 2],
    ])
  })

  test('orphan without any ancestor becomes a root with its full name', () => {
    const tree = buildCategoryTree(cats('A/B', 'A/B/C', 'Z'), countMap({ 'A/B/C': 1 }), true)
    expect(summary(tree)).toEqual([
      ['A/B', 'A/B', undefined, 0, 1],
      ['A/B/C', 'C', 'A/B', 1, 1],
      ['Z', 'Z', undefined, 0, 0],
    ])
  })

  test('flat mode: every category is a root with its own count, in the given order', () => {
    const tree = buildCategoryTree(cats('Movies', 'Movies/Action', 'Music'), countMap({ Movies: 1, 'Movies/Action': 2 }), false)
    expect(summary(tree)).toEqual([
      ['Movies', 'Movies', undefined, 1, 1],
      ['Movies/Action', 'Movies/Action', undefined, 2, 2],
      ['Music', 'Music', undefined, 0, 0],
    ])
    expect(tree.every(n => n.children.length === 0)).toBe(true)
  })

  test('does not mutate its input', () => {
    const input = cats('B', 'A')
    buildCategoryTree(input, countMap(), true)
    expect(input.map(c => c.name)).toEqual(['B', 'A'])
  })

  test('empty input', () => {
    expect(buildCategoryTree([], countMap(), true)).toEqual([])
    expect(flattenCategoryTree([])).toEqual([])
  })
})

describe('helpers/categories flattenCategoryTree', () => {
  test('returns nodes in pre-order', () => {
    const tree = buildCategoryTree(cats('B', 'A', 'A/2', 'A/1', 'A/1/x'), countMap(), true)
    expect(flattenCategoryTree(tree).map(n => n.name)).toEqual(['A', 'A/1', 'A/1/x', 'A/2', 'B'])
  })
})

describe('helpers/categories resolveCategorySavePath', () => {
  const paths: Record<string, string> = {
    Movies: '/data/movies',
    'Movies/Action/Test': 'Test',
    Abs: '/abs',
    'Abs/Child': '',
    'Win/Child': '',
    Rel: 'relative/dir',
  }

  function resolve(category: string, defaultSavePath = '/downloads') {
    return resolveCategorySavePath(category, name => paths[name], defaultSavePath)
  }

  test('a category with its own absolute path uses it', () => {
    expect(resolve('Movies')).toBe('/data/movies')
    expect(resolve('Abs')).toBe('/abs')
  })

  test('a relative own path is resolved against the default save path, not the parent', () => {
    expect(resolve('Rel')).toBe('/downloads/relative/dir')
    expect(resolve('Movies/Action/Test')).toBe('/downloads/Test')
  })

  test('without a path of its own, a category is its name under the default save path', () => {
    expect(resolve('Music')).toBe('/downloads/Music')
  })

  test('without a path of its own, a subcategory is its name under its parent path', () => {
    expect(resolve('Movies/Drama')).toBe('/data/movies/Drama')
    expect(resolve('Abs/Child')).toBe('/abs/Child')
  })

  test('the parent path is itself resolved when the parent has none', () => {
    expect(resolve('Music/Rock')).toBe('/downloads/Music/Rock')
    expect(resolve('Music/Rock/Indie')).toBe('/downloads/Music/Rock/Indie')
  })

  test('the nearest parent with a path wins over a further one', () => {
    expect(resolve('Movies/Action')).toBe('/data/movies/Action')
    expect(resolve('Movies/Action/Other')).toBe('/data/movies/Action/Other')
  })

  test('an empty own path counts as none', () => {
    expect(resolveCategorySavePath('A/B', () => '', '/d')).toBe('/d/A/B')
  })

  test('a default save path with a trailing separator is not doubled', () => {
    expect(resolve('Music', '/downloads/')).toBe('/downloads/Music')
    expect(resolve('Movies/Drama', '/downloads/')).toBe('/data/movies/Drama')
  })

  test('Windows paths keep their separator', () => {
    function windows(category: string, own: Record<string, string> = {}) {
      return resolveCategorySavePath(category, name => own[name], 'C:\\Downloads')
    }
    expect(windows('Music')).toBe('C:\\Downloads\\Music')
    expect(windows('Music/Rock')).toBe('C:\\Downloads\\Music\\Rock')
    expect(windows('Movies/Action', { Movies: 'D:\\Movies' })).toBe('D:\\Movies\\Action')
    expect(windows('Rel', { Rel: 'sub' })).toBe('C:\\Downloads\\sub')
  })

  test('the uncategorized name is the default save path', () => {
    expect(resolve('')).toBe('/downloads')
  })

  describe('folder names of the segments that are taken from category names', () => {
    function toFolderName(segment: string) {
      return segment.replace(/\?/g, '!')
    }

    function resolveWith(category: string, own: Record<string, string> = {}, convert = toFolderName) {
      return resolveCategorySavePath(category, name => own[name], '/downloads', convert)
    }

    test('are converted for a category without a path', () => {
      expect(resolveWith('Fre?sh')).toBe('/downloads/Fre!sh')
    })

    test('are converted at every level', () => {
      expect(resolveWith('A?/B?/C?')).toBe('/downloads/A!/B!/C!')
    })

    test('are not converted for a path that was set, only below it', () => {
      expect(resolveWith('Movies/Act?on', { Movies: '/data/mov?ies' })).toBe('/data/mov?ies/Act!on')
    })

    test('are not converted in a relative path that was set', () => {
      expect(resolveWith('Rel', { Rel: 'rel?ative' })).toBe('/downloads/rel?ative')
      expect(resolveWith('Rel/Sub?', { Rel: 'rel?ative' })).toBe('/downloads/rel?ative/Sub!')
    })

    test('are not converted when the category has its own path', () => {
      expect(resolveWith('Movies', { Movies: '/data/mov?ies' })).toBe('/data/mov?ies')
    })

    test('are given to the conversion one by one, without the separators', () => {
      const convert = vi.fn((segment: string) => segment)

      resolveWith('A/B/C', {}, convert)

      expect(convert.mock.calls.map(call => call[0])).toEqual(['A', 'B', 'C'])
    })

    test('are not converted for a category that only has a path of its own', () => {
      const convert = vi.fn((segment: string) => segment)

      resolveWith('Movies', { Movies: '/data/movies' }, convert)

      expect(convert).not.toHaveBeenCalled()
    })

    test('keep the name when there is no conversion', () => {
      expect(resolveCategorySavePath('Fre?sh', () => undefined, '/downloads')).toBe('/downloads/Fre?sh')
    })

    test('are joined with the separator of the default save path', () => {
      expect(resolveCategorySavePath('A?/B', () => undefined, 'C:\\Downloads', toFolderName)).toBe('C:\\Downloads\\A!\\B')
    })
  })
})

describe('helpers/categories isValidCategoryName', () => {
  test.each(['', 'a', 'Movies', 'Movies/Action', 'a/b/c/d', 'A B', 'a b/c d', ' ', 'a.b', '.', '..', 'a/../b', 'ünï/çode', '日本/映画', 'a-b_c', 'Movies 2/Action'])(
    '%j is valid',
    name => {
      expect(isValidCategoryName(name)).toBe(true)
    }
  )

  test.each(['/', '//', '/a', 'a/', '/a/b', 'a/b/', 'Movies/', 'a//b', 'a///b', 'a//', '\\', 'a\\b', '\\a', 'a\\', 'a/\\b', 'a/b\\'])('%j is invalid', name => {
    expect(isValidCategoryName(name)).toBe(false)
  })

  test('a name is checked as a whole, not per line', () => {
    expect(isValidCategoryName('a\n/b')).toBe(true)
    expect(isValidCategoryName('a/\nb')).toBe(true)
    expect(isValidCategoryName('a\n/')).toBe(false)
  })
})

describe('helpers/categories formatCategoryCount', () => {
  const counts = { A: 1, 'A/B': 2, 'A/B/C': 3, D: 4 }

  function labels(nested: boolean) {
    return Object.fromEntries(flattenCategoryTree(buildCategoryTree(cats('A', 'A/B', 'A/B/C', 'D'), countMap(counts), nested)).map(node => [node.name, formatCategoryCount(node)]))
  }

  test('a category with subcategories shows its own and its total count', () => {
    expect(labels(true)).toEqual({ A: '1/6', 'A/B': '2/5', 'A/B/C': '3', D: '4' })
  })

  test('a category without subcategories shows only its own count', () => {
    expect(labels(true)['A/B/C']).toBe('3')
    expect(labels(true).D).toBe('4')
  })

  test('without nesting every category shows only its own count', () => {
    expect(labels(false)).toEqual({ A: '1', 'A/B': '2', 'A/B/C': '3', D: '4' })
  })

  test('a category with subcategories but no torrents shows zeros', () => {
    const [node] = buildCategoryTree(cats('A', 'A/B'), countMap(), true)
    expect(formatCategoryCount(node)).toBe('0/0')
  })
})

describe('helpers/categories category names that every object has', () => {
  const names = ['constructor', '__proto__', 'toString', 'hasOwnProperty', 'valueOf']

  test.each([true, false])('have no torrents without counts (nested=%s)', nested => {
    const tree = buildCategoryTree(cats(...names), countMap(), nested)

    const nodes = flattenCategoryTree(tree)

    expect(nodes.map(n => n.name).sort()).toEqual([...names].sort())
    expect(nodes.every(n => n.ownCount === 0 && n.totalCount === 0)).toBe(true)
    expect(nodes.map(formatCategoryCount)).toEqual(names.map(() => '0'))
  })

  test.each([true, false])('get their own counts (nested=%s)', nested => {
    const counts = new Map(names.map((name, i) => [name, i + 1]))
    const nodes = flattenCategoryTree(buildCategoryTree(cats(...names), counts, nested))

    expect(nodes.map(n => [n.name, n.ownCount]).sort((a, b) => String(a[0]).localeCompare(String(b[0])))).toEqual(
      names.map((name, i) => [name, i + 1]).sort((a, b) => String(a[0]).localeCompare(String(b[0])))
    )
  })

  test('aggregate under a parent like any other name', () => {
    const tree = buildCategoryTree(cats('constructor', 'constructor/__proto__', 'constructor/__proto__/toString'), new Map([['constructor/__proto__/toString', 2]]), true)

    expect(summary(tree)).toEqual([
      ['constructor', 'constructor', undefined, 0, 2],
      ['constructor/__proto__', '__proto__', 'constructor', 0, 2],
      ['constructor/__proto__/toString', 'toString', 'constructor/__proto__', 2, 2],
    ])
  })
})

describe('helpers/categories buildCategoryTree with names that only differ by Unicode normalization', () => {
  const composed = 'é'
  const decomposed = 'é'
  const names = [composed, decomposed, `${composed}/X`, `${decomposed}/Y`]
  const counts = new Map([
    [`${composed}/X`, 2],
    [`${decomposed}/Y`, 3],
  ])

  test.each([
    ['in the order of the server', names],
    ['in the reverse order', [...names].reverse()],
    ['children first', [names[2], names[3], names[0], names[1]]],
  ])('keeps every child under its own parent %s', (_, input) => {
    const tree = buildCategoryTree(cats(...input), counts, true)

    expect(summary(tree)).toEqual([
      [decomposed, decomposed, undefined, 0, 3],
      [`${decomposed}/Y`, 'Y', decomposed, 3, 3],
      [composed, composed, undefined, 0, 2],
      [`${composed}/X`, 'X', composed, 2, 2],
    ])
  })
})

type Platform = BuildInfo['platform'] | undefined

const PLATFORMS: Platform[] = ['linux', 'macos', 'windows', 'unknown', undefined]

describe('helpers/categories resolveFolderNameRules', () => {
  function rulesFor(webApi: string) {
    return resolveFolderNameRules(version => compareVersions(webApi, version) >= 0)
  }

  test.each([
    ['0.0.0', 'legacy'],
    ['2.10.4', 'legacy'],
    ['2.11.4', 'legacy'],
    ['2.15.0', 'legacy'],
    ['2.15.1', 'legacy'],
    ['2.15.3', 'legacy'],
    ['2.16.0', 'current'],
    ['2.16.2', 'current'],
    ['2.17.0', 'current'],
    ['3.0.0', 'current'],
  ])('WebAPI %s uses the %s rules', (webApi, expected) => {
    expect(rulesFor(webApi)).toBe(expected)
  })
})

describe('helpers/categories toServerFolderName with the rules before qBittorrent 5.3', () => {
  function legacy(name: string, platform?: Platform) {
    return toServerFolderName(name, 'legacy', platform)
  }

  test.each([':', '?', '"', '*', '<', '>', '|'])('replaces %s with a space', char => {
    expect(legacy(`a${char}b`)).toBe('a b')
  })

  test('replaces a run of such characters with a single space', () => {
    expect(legacy('a?*:b')).toBe('a b')
    expect(legacy('Action?')).toBe('Action ')
    expect(legacy('<a>|"b"')).toBe(' a b ')
  })

  test('does not trim and keeps everything else', () => {
    expect(legacy(' a b ')).toBe(' a b ')
    expect(legacy('Action')).toBe('Action')
    expect(legacy('.')).toBe('.')
    expect(legacy('')).toBe('')
    expect(legacy('a\\b')).toBe('a\\b')
    expect(legacy('Ünï 日本 😀')).toBe('Ünï 日本 😀')
  })

  test.each(PLATFORMS)('is the same on every platform (%s)', platform => {
    expect(legacy('a?b:c.', platform)).toBe('a b c.')
  })
})

describe('helpers/categories toServerFolderName with the rules since qBittorrent 5.3', () => {
  function current(name: string, platform?: Platform) {
    return toServerFolderName(name, 'current', platform)
  }

  describe.each(['linux', 'unknown', undefined] as Platform[])('on %s', platform => {
    test('keeps the characters that other platforms reject', () => {
      expect(current('Action?', platform)).toBe('Action?')
      expect(current('a:b*c<d>e|f"g', platform)).toBe('a:b*c<d>e|f"g')
      expect(current('a\\b', platform)).toBe('a\\b')
    })

    test('keeps the names that Windows reserves and trailing dots and spaces inside', () => {
      expect(current('con', platform)).toBe('con')
      expect(current('Action.', platform)).toBe('Action.')
    })
  })

  describe.each(PLATFORMS)('on %s', platform => {
    test('trims the name', () => {
      expect(current('  Action  ', platform)).toBe('Action')
      expect(current('\tAction\n', platform)).toBe('Action')
    })

    test.each(['', ' ', '  ', '.', ' . ', '..', ' .. '])('replaces the name %j with an underscore', name => {
      expect(current(name, platform)).toBe('_')
    })

    test('keeps names made of more dots', () => {
      expect(current('...', platform)).toBe(platform === 'windows' ? '' : '...')
    })

    test('replaces control characters and DEL, and a run of them with one underscore', () => {
      expect(current('a\u0001b', platform)).toBe('a_b')
      expect(current('a\u007fb', platform)).toBe('a_b')
      expect(current('a\t\n\u0000b', platform)).toBe('a_b')
    })

    test('merges a reserved character into an underscore that is already there', () => {
      expect(current('a_\tb', platform)).toBe('a_b')
      expect(current('a\t_b', platform)).toBe('a__b')
    })

    test('keeps unicode characters and spaces inside', () => {
      expect(current('Ünï 日本 😀', platform)).toBe('Ünï 日本 😀')
      expect(current('Movies 2', platform)).toBe('Movies 2')
    })
  })

  describe('on macOS', () => {
    test('replaces the colon only', () => {
      expect(current('a:b', 'macos')).toBe('a_b')
      expect(current('a::b', 'macos')).toBe('a_b')
      expect(current('Action?', 'macos')).toBe('Action?')
      expect(current('a*b|c', 'macos')).toBe('a*b|c')
    })

    test('keeps the trailing dots', () => {
      expect(current('Action.', 'macos')).toBe('Action.')
    })

    test('keeps the names that Windows reserves', () => {
      expect(current('con', 'macos')).toBe('con')
    })
  })

  describe('on Windows', () => {
    test.each(['\\', '<', '>', ':', '"', '|', '?', '*'])('replaces %s with an underscore', char => {
      expect(current(`a${char}b`, 'windows')).toBe('a_b')
    })

    test('replaces a run of reserved characters with one underscore', () => {
      expect(current('Action?', 'windows')).toBe('Action_')
      expect(current('a?*:b', 'windows')).toBe('a_b')
      expect(current('a?b*c', 'windows')).toBe('a_b_c')
    })

    test('removes trailing dots and spaces, but not the underscore that replaced a character', () => {
      expect(current('Action.', 'windows')).toBe('Action')
      expect(current('Action. .', 'windows')).toBe('Action')
      expect(current('Action?.', 'windows')).toBe('Action_')
      expect(current('a?', 'windows')).toBe('a_')
      expect(current('...', 'windows')).toBe('')
    })

    test('keeps leading dots and inner dots', () => {
      expect(current('.hidden', 'windows')).toBe('.hidden')
      expect(current('a.b', 'windows')).toBe('a.b')
    })

    test('appends _1 to device names, before the extension', () => {
      expect(current('CON', 'windows')).toBe('CON_1')
      expect(current('Aux', 'windows')).toBe('Aux_1')
      expect(current('com1', 'windows')).toBe('com1_1')
      expect(current('LPT¹', 'windows')).toBe('LPT¹_1')
      expect(current('Con.txt', 'windows')).toBe('Con_1.txt')
      expect(current(' nul. ', 'windows')).toBe('nul_1')
    })

    test('keeps names that only contain a device name', () => {
      expect(current('CONSOLE', 'windows')).toBe('CONSOLE')
      expect(current('COM0', 'windows')).toBe('COM0')
      expect(current('COM10', 'windows')).toBe('COM10')
      expect(current('con?', 'windows')).toBe('con_')
      expect(current('.con', 'windows')).toBe('.con')
      expect(current('nul.tar.gz', 'windows')).toBe('nul.tar.gz')
    })
  })
})
