import { useOffsetPagination } from '@vueuse/core'
import { computed, MaybeRef, MaybeRefOrGetter, toValue } from 'vue'

export function useArrayPagination<T>(items: MaybeRefOrGetter<T[]>, pageSize: MaybeRefOrGetter<number>, page: MaybeRef<number> = 1) {
  const { currentPage, currentPageSize, pageCount, isFirstPage, isLastPage, next, prev } = useOffsetPagination({
    total: () => toValue(items).length,
    page,
    pageSize: () => (toValue(pageSize) === -1 ? toValue(items).length : toValue(pageSize)),
  })

  const paginatedResults = computed<T[]>(previous => {
    const start = (currentPage.value - 1) * toValue(pageSize)
    const end = start + currentPageSize.value
    const page = toValue(items).slice(start, end)

    // Keep the previous array when its content is identical so views bound to it don't re-render on every poll
    if (previous && previous.length === page.length && previous.every((item, i) => item === page[i])) {
      return previous
    }
    return page
  })

  return {
    currentPage,
    currentPageSize,
    pageCount,
    isFirstPage,
    isLastPage,
    next,
    prev,
    paginatedResults,
  }
}
