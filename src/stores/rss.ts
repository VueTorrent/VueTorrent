import { useSorted } from '@vueuse/core'
import type { AxiosError } from 'axios'
import { acceptHMRUpdate, defineStore } from 'pinia'
import { computed, reactive, ref } from 'vue'
import { toast } from 'vue3-toastify'
import { useAppStore } from './app'
import { useI18nUtils, useSearchQuery, useTimer } from '@/composables'
import { comparators, SEED_MODE_WEBAPI_VERSION, writeSeedMode } from '@/helpers'
import qbit from '@/services/qbit'
import type { FeedRule, FeedArticle, Feed } from '@/types/qbit/models'
import type { RssArticle, RssFeed } from '@/types/vuetorrent'

type ArticleListPosition = { feedId: string | undefined; page: number; scrollTop: number }

export const useRssStore = defineStore(
  'rss',
  () => {
    const { t } = useI18nUtils()
    const appStore = useAppStore()

    const isFeedsLoaded = ref(false)
    const isRulesLoaded = ref(false)
    const feeds = ref<RssFeed[]>([])
    const rules = ref<FeedRule[]>([])
    const lastView = ref('feeds')
    const articleListPosition = ref<ArticleListPosition>({ feedId: undefined, page: 1, scrollTop: 0 })

    const _articleMap = reactive(new Map<string, RssArticle>())
    const _feednamesByArticle = reactive(new Map<string, string[]>())
    let _fetchFeedsSeq = 0

    const filters = reactive({
      title: '',
      unread: false,
    })

    const _flatArticles = computed(() => Array.from(_articleMap.values()))
    const unreadArticles = computed(() => _flatArticles.value.filter(article => !article.isRead))
    const articles = useSorted(
      () => (filters.unread ? unreadArticles.value : _flatArticles.value),
      (a, b) => comparators.date.desc(a.parsedDate, b.parsedDate)
    )
    const { results: filteredArticles } = useSearchQuery(
      articles,
      () => filters.title,
      item => item.title
    )
    const _refreshInterval = computed(() => (feeds.value.some(feed => feed.isLoading) ? 2000 : 60000))

    const {
      perform: syncFeeds,
      pause: pauseFeedTimer,
      resume: resumeFeedTimer,
    } = useTimer(fetchFeeds, _refreshInterval, {
      immediate: false,
      immediateCallback: false,
    })
    const {
      perform: syncRules,
      pause: pauseRuleTimer,
      resume: resumeRuleTimer,
    } = useTimer(fetchRules, _refreshInterval, {
      immediate: false,
      immediateCallback: false,
    })

    async function refreshFeed(feed: RssFeed) {
      await qbit.refreshFeed(feed.name)
      await syncFeeds()
    }

    async function refreshAllFeeds() {
      await Promise.all(feeds.value.map(refreshFeed))
    }

    async function createFeed(feedName: string, feedUrl: string) {
      await qbit.createFeed({ name: feedName, url: feedUrl })
      await syncFeeds()
    }

    async function setRule(ruleName: string, ruleDef: FeedRule) {
      await qbit.setRule(ruleName, {
        ...ruleDef,
        torrentParams: writeSeedMode(ruleDef.torrentParams, appStore.isWebApiVersionAtLeast(SEED_MODE_WEBAPI_VERSION)),
        savePath: ruleDef.torrentParams.save_path,
        assignedCategory: ruleDef.torrentParams.category,
        addPaused: ruleDef.torrentParams.stopped,
        torrentContentLayout: ruleDef.torrentParams.content_layout,
      })
      await syncRules()
    }

    async function renameFeed(oldName: string, newName: string) {
      await qbit.renameFeed(oldName, newName)
      await syncFeeds()
    }

    async function setFeedUrl(feedName: string, feedUrl: string) {
      await qbit.setFeedUrl(feedName, feedUrl).catch((error: AxiosError) => {
        if (error.response?.status === 404) {
          toast.error(t('toast.qbit.not_supported', { version: '4.6.0' }))
        }
      })
      await syncFeeds()
    }

    async function renameRule(oldName: string, newName: string) {
      await qbit.renameRule(oldName, newName)
      await syncRules()
    }

    async function deleteFeed(feedName: string) {
      await qbit.deleteFeed(feedName)
      await syncFeeds()
    }

    async function deleteRule(ruleName: string) {
      await qbit.deleteRule(ruleName)
      await syncRules()
    }

    function _enrichArticle(article: FeedArticle, feedUid: string): RssArticle {
      return reactive({
        ...article,
        feedIds: [feedUid],
        parsedDate: new Date(article.date),
      })
    }

    function _enrichFeed(feed: Feed): asserts feed is RssFeed {
      if (!feed.articles) return

      feed.articles = feed.articles.map((qbitArticle, i) => {
        const existingArticle = _articleMap.get(qbitArticle.id)
        if (!existingArticle) {
          const article = _enrichArticle(qbitArticle, feed.uid)

          feed.articles![i] = article
          _articleMap.set(article.id, article)
          _feednamesByArticle.set(article.id, [feed.name])
          return article
        }

        const existingFeedNames = _feednamesByArticle.get(qbitArticle.id)
        if (!existingFeedNames) {
          _feednamesByArticle.set(qbitArticle.id, [feed.name])
        } else if (!existingFeedNames.includes(feed.name)) {
          existingFeedNames.push(feed.name)
        }

        if (!existingArticle.feedIds.includes(feed.uid)) {
          existingArticle.feedIds.push(feed.uid)
        }

        if (qbitArticle.isRead && !existingArticle.isRead) {
          existingArticle.isRead = true
        }

        return existingArticle
      })
    }

    async function fetchFeeds() {
      const seq = ++_fetchFeedsSeq
      const newFeeds = await qbit.getFeeds(true)

      // A newer fetchFeeds() call started while this one was in flight; its
      // response is fresher, so do not let this stale response rebuild the
      // associations or prune articles the newer response already cached.
      if (seq !== _fetchFeedsSeq) return

      // Rebuild the article associations from this response and drop articles
      // that are no longer present, so deleted feeds (or articles removed
      // from a feed) do not linger in the article list and unread count.
      const seenArticleIds = new Set<string>()
      for (const article of _articleMap.values()) {
        article.feedIds = []
      }
      _feednamesByArticle.clear()

      feeds.value = newFeeds.map(feed => {
        feed.articles?.forEach(article => seenArticleIds.add(article.id))
        _enrichFeed(feed)
        return feed
      })

      for (const articleId of _articleMap.keys()) {
        if (!seenArticleIds.has(articleId)) {
          _articleMap.delete(articleId)
        }
      }

      isFeedsLoaded.value = true
    }

    function getFeedNames(articleId: string) {
      return _feednamesByArticle.get(articleId) || []
    }

    async function markArticleAsRead(articleId: string) {
      const existingArticle = _articleMap.get(articleId)
      const feedNames = _feednamesByArticle.get(articleId)
      if (!existingArticle || !feedNames) return

      const promises: Promise<void>[] = []
      feedNames.forEach(feedName => promises.push(qbit.markAsRead(feedName, articleId)))
      await Promise.all(promises)

      existingArticle.isRead = true
    }

    async function markFeedAsRead(feed: RssFeed) {
      await qbit.markAsRead(feed.name)
      await syncFeeds()
    }

    async function markAllAsRead() {
      const unreadArticlesCount = unreadArticles.value.length
      await toast.promise(
        Promise.all(unreadArticles.value.map(article => article.id).map(markArticleAsRead)),
        {
          pending: t('rssArticles.feeds.promise.pending'),
          error: t('rssArticles.feeds.promise.error'),
          success: t('rssArticles.feeds.promise.success', unreadArticlesCount),
        },
        {
          autoClose: 1500,
        }
      )
      await syncFeeds()
    }

    async function fetchRules() {
      rules.value = await qbit.getRules()
      isRulesLoaded.value = true
    }

    async function fetchMatchingArticles(ruleName: string) {
      return await qbit.getMatchingArticles(ruleName)
    }

    function _evictCache() {
      feeds.value = []
      rules.value = []
      _articleMap.clear()
      _feednamesByArticle.clear()
    }

    return {
      isFeedsLoaded,
      isRulesLoaded,
      feeds,
      rules,
      lastView,
      articleListPosition,
      filters,
      articles,
      filteredArticles,
      unreadArticles,
      syncFeeds,
      syncRules,
      pauseFeedTimer,
      resumeFeedTimer,
      pauseRuleTimer,
      resumeRuleTimer,
      refreshFeed,
      refreshAllFeeds,
      createFeed,
      setRule,
      renameFeed,
      setFeedUrl,
      renameRule,
      deleteFeed,
      deleteRule,
      fetchFeeds,
      getFeedNames,
      markArticleAsRead,
      markFeedAsRead,
      markAllAsRead,
      fetchRules,
      fetchMatchingArticles,
      $reset: () => {
        _evictCache()
        isFeedsLoaded.value = false
        isRulesLoaded.value = false
        lastView.value = 'feeds'
        articleListPosition.value = { feedId: undefined, page: 1, scrollTop: 0 }
        filters.title = ''
        filters.unread = false
        pauseFeedTimer()
        pauseRuleTimer()
      },
    }
  },
  {
    persist: [{ storage: sessionStorage, omit: ['isFeedsLoaded', 'isRulesLoaded', 'articleListPosition'] }],
  }
)

if (import.meta.hot) {
  import.meta.hot.accept(acceptHMRUpdate(useRssStore, import.meta.hot))
}
