export type CategoryRule = 'include' | 'exclude' | 'none'

export interface CategoryFilterRules {
  include: ReadonlySet<string>
  exclude: ReadonlySet<string>
}

export interface CategoryRuleResolution {
  rule: CategoryRule
  /** The category that carries the rule. Either the category itself or one of its ancestors. */
  source?: string
}

function getParent(name: string) {
  const index = name.lastIndexOf('/')
  return index === -1 ? undefined : name.slice(0, index)
}

/**
 * Find the rule that applies to a category: the explicit state of the nearest ancestor-or-self.
 * Ancestors are only considered when `nested` is true. If a category is both included and excluded, exclude wins.
 */
export function resolveCategoryRule(category: string, rules: CategoryFilterRules, nested: boolean): CategoryRuleResolution {
  let current: string | undefined = category

  while (current !== undefined) {
    if (rules.exclude.has(current)) return { rule: 'exclude', source: current }
    if (rules.include.has(current)) return { rule: 'include', source: current }
    current = nested ? getParent(current) : undefined
  }

  return { rule: 'none' }
}

/**
 * A torrent matches when its rule is include, or when it has no rule and nothing is included at all.
 * Results are cached per category, so the returned matcher is only valid for the given arguments.
 */
export function createCategoryMatcher(include: readonly string[], exclude: readonly string[], nested: boolean) {
  const rules: CategoryFilterRules = { include: new Set(include), exclude: new Set(exclude) }
  const hasIncludes = rules.include.size > 0
  const cache = new Map<string, boolean>()

  return function matchesCategory(category: string) {
    let result = cache.get(category)
    if (result === undefined) {
      const { rule } = resolveCategoryRule(category, rules, nested)
      result = rule === 'include' || (rule === 'none' && !hasIncludes)
      cache.set(category, result)
    }
    return result
  }
}

/** Convert the saved filter presets in a stored state, wherever it comes from. Entries that are not objects are dropped. */
export function migrateLegacyFilterPresets(state: Record<string, any>): Record<string, any> {
  const { filterPresets, ...rest } = state
  if (!Array.isArray(filterPresets)) return rest

  const presets = filterPresets.filter(preset => typeof preset === 'object' && preset !== null)
  return { ...rest, filterPresets: presets.map(migrateLegacyCategoryFilter) }
}

interface CategoryFilterFields {
  categoryFilter?: string[]
  categoryFilterInclude?: string[]
  categoryFilterExclude?: string[]
}

/** Convert a state saved before the category filter had include and exclude lists. Its single list becomes the includes. */
export function migrateLegacyCategoryFilter<T extends CategoryFilterFields>(value: T): Omit<T, 'categoryFilter'> {
  if (typeof value !== 'object' || value === null || !('categoryFilter' in value)) return value

  const { categoryFilter, ...rest } = value
  return {
    ...rest,
    categoryFilterInclude: rest.categoryFilterInclude ?? (Array.isArray(categoryFilter) ? categoryFilter : []),
    categoryFilterExclude: rest.categoryFilterExclude ?? [],
  }
}
