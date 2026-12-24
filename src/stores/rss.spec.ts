import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { useRssStore } from './rss'
import type { Feed, FeedArticle } from '@/types/qbit/models'

const { getFeeds } = vi.hoisted(() => ({
  getFeeds: vi.fn<(withData?: boolean) => Promise<Feed[]>>(),
}))

vi.mock('@/services/qbit', () => ({
  default: { getFeeds },
}))

vi.mock('./app', () => ({
  useAppStore: () => ({ isWebApiVersionAtLeast: () => true }),
}))

vi.mock('@/composables', () => ({
  useI18nUtils: () => ({ t: (key: string) => key }),
  useSearchQuery: (source: unknown) => ({ results: source }),
  useTimer: (callback: () => Promise<void>) => ({ perform: callback, pause: vi.fn(), resume: vi.fn() }),
}))

vi.mock('vue3-toastify', () => ({
  toast: { error: vi.fn(), promise: vi.fn() },
}))

function article(id: string): FeedArticle {
  return { author: '', date: '2026-12-25T00:00:00Z', id, isRead: false, link: '', title: `Article ${id}`, torrentURL: '' }
}

function feed(name: string, uid: string, articleIds: string[]): Feed {
  return { name, uid, url: '', articles: articleIds.map(article) }
}

describe('stores/rss - article cache', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    getFeeds.mockReset()
  })

  test('articles from a deleted feed do not linger in the article list', async () => {
    getFeeds.mockResolvedValueOnce([feed('Feed A', 'uid-a', ['1', '2']), feed('Feed B', 'uid-b', ['2'])])
    getFeeds.mockResolvedValueOnce([feed('Feed B', 'uid-b', ['2'])])

    const store = useRssStore()
    await store.fetchFeeds()
    expect(store.articles.map(a => a.id).sort()).toEqual(['1', '2'])

    await store.fetchFeeds()

    expect(store.articles.map(a => a.id)).toEqual(['2'])
    expect(store.unreadArticles.map(a => a.id)).toEqual(['2'])
    expect(store.getFeedNames('1')).toEqual([])
  })

  test('feed associations only reflect the feeds an article is currently in', async () => {
    getFeeds.mockResolvedValueOnce([feed('Feed A', 'uid-a', ['1']), feed('Feed B', 'uid-b', ['1'])])
    getFeeds.mockResolvedValueOnce([feed('Feed B', 'uid-b', ['1'])])

    const store = useRssStore()
    await store.fetchFeeds()
    expect(store.getFeedNames('1')).toEqual(['Feed A', 'Feed B'])

    await store.fetchFeeds()

    expect(store.getFeedNames('1')).toEqual(['Feed B'])
    expect(store.articles[0].feedIds).toEqual(['uid-b'])
  })

  test('a stale fetchFeeds response does not prune articles cached by a newer one', async () => {
    let resolveStale!: (feeds: Feed[]) => void
    getFeeds.mockImplementationOnce(
      () =>
        new Promise<Feed[]>(resolve => {
          resolveStale = resolve
        })
    )
    getFeeds.mockResolvedValueOnce([feed('Feed A', 'uid-a', ['1', '2'])])

    const store = useRssStore()
    const staleFetch = store.fetchFeeds()
    await store.fetchFeeds()
    expect(store.articles.map(a => a.id).sort()).toEqual(['1', '2'])

    resolveStale([feed('Feed A', 'uid-a', ['1'])])
    await staleFetch

    expect(store.articles.map(a => a.id).sort()).toEqual(['1', '2'])
    expect(store.getFeedNames('2')).toEqual(['Feed A'])
  })
})
