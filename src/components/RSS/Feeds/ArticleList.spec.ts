import { createTestingPinia } from '@pinia/testing'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { createMemoryHistory, createRouter, RouteLocationRaw, RouterView } from 'vue-router'
import { VPagination } from 'vuetify/components'
import ArticleList from './ArticleList.vue'
import i18n from '@/plugins/i18n'
import vuetify from '@/plugins/vuetify'
import qbit from '@/services/qbit'
import { useRssStore } from '@/stores'
import { Feed } from '@/types/qbit/models'

// The route changes before the list unmounts, so these tests need the real router
vi.unmock('vue-router')

function feed(uid: string, articleCount: number): Feed {
  return {
    name: uid,
    uid,
    url: '',
    articles: Array.from({ length: articleCount }, (_, i) => ({
      author: '',
      date: '2026-12-25T00:00:00Z',
      id: `${uid}-${i}`,
      isRead: false,
      link: '',
      title: `${uid} ${i}`,
      torrentURL: '',
    })),
  }
}

function syncFeeds(...feeds: Feed[]) {
  vi.spyOn(qbit, 'getFeeds').mockResolvedValueOnce(feeds)
  return useRssStore().fetchFeeds()
}

async function mountApp() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { name: 'dashboard', path: '/', component: { render: () => h('div') } },
      { name: 'rssArticles', path: '/rss/:tab?/:feedId?', component: ArticleList },
    ],
  })
  const App = defineComponent(() => {
    useRssStore()
    return () => h(RouterView)
  })
  const app = mount(App, {
    attachTo: document.body,
    global: {
      plugins: [createTestingPinia({ stubActions: false }), i18n, vuetify, router],
      stubs: { Article: true },
    },
  })
  await syncFeeds(feed('a', 40), feed('b', 40))

  async function goTo(location: RouteLocationRaw) {
    await router.push(location)
    await flushPromises()
  }

  async function goBack() {
    router.back()
    await flushPromises()
  }

  async function moveTo(page: number, scrollTop: number) {
    app.findComponent(VPagination).vm.$emit('update:modelValue', page)
    await flushPromises()
    app.find('.v-list').element.scrollTop = scrollTop
  }

  function position() {
    return { page: app.findComponent(VPagination).props('modelValue'), scrollTop: app.find('.v-list').element.scrollTop }
  }

  return { app, goTo, goBack, moveTo, position }
}

enableAutoUnmount(afterEach)

describe('RSS article list position', () => {
  afterEach(() => vi.restoreAllMocks())

  test.each(['/rss/feeds', '/rss/feeds/a'])('is kept when coming back to %s', async path => {
    const { app, goTo, goBack, moveTo, position } = await mountApp()
    await goTo(path)
    await moveTo(2, 120)

    await goTo('/')
    expect(app.find('.v-list').exists()).toBe(false)

    await goBack()
    expect(position()).toEqual({ page: 2, scrollTop: 120 })
  })

  test('is kept when the top bar button opens the list again', async () => {
    const { goTo, moveTo, position } = await mountApp()
    await goTo('/rss/feeds')
    await moveTo(2, 120)

    await goTo('/')
    await goTo({ name: 'rssArticles', params: { tab: 'feeds' } })
    expect(position()).toEqual({ page: 2, scrollTop: 120 })
  })

  test('belongs to the feed that was open when leaving', async () => {
    const { goTo, moveTo, position } = await mountApp()
    await goTo('/rss/feeds/a')
    await goTo('/rss/feeds/b')
    await moveTo(2, 120)

    await goTo('/')
    await goTo('/rss/feeds/b')
    expect(position()).toEqual({ page: 2, scrollTop: 120 })
  })

  test.each(['/rss/feeds', '/rss/feeds/b'])('starts at the top when another feed is opened at %s', async path => {
    const { goTo, moveTo, position } = await mountApp()
    await goTo('/rss/feeds/a')
    await moveTo(2, 120)

    await goTo('/')
    await goTo(path)
    expect(position()).toEqual({ page: 1, scrollTop: 0 })
  })

  test('falls back to the last page when fewer articles remain', async () => {
    const { goTo, moveTo, position } = await mountApp()
    await goTo('/rss/feeds/a')
    await moveTo(3, 0)

    await goTo('/')
    await syncFeeds(feed('a', 20))
    await goTo('/rss/feeds/a')
    expect(position().page).toBe(2)
  })

  test('keeps the page of a selected feed when the feeds are refreshed', async () => {
    const { goTo, goBack, moveTo, position } = await mountApp()
    await goTo('/rss/feeds/a')
    await moveTo(2, 120)

    await goTo('/')
    await goBack()
    await syncFeeds(feed('a', 40), feed('b', 40))
    await flushPromises()
    expect(position()).toEqual({ page: 2, scrollTop: 120 })
  })
})
