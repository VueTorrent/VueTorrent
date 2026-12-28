import { createTestingPinia } from '@pinia/testing'
import { flushPromises, mount, VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, test, vi } from 'vitest'
import Peers from './Peers.vue'
import i18n from '@/plugins/i18n'
import vuetify from '@/plugins/vuetify'
import { Peer } from '@/types/qbit/models'
import { Torrent } from '@/types/vuetorrent'

const syncTorrentPeers = vi.hoisted(() => vi.fn())

vi.mock('@/services/qbit', () => ({ default: {} }))
vi.mock('@/stores/maindata', async () => {
  const { defineStore } = await import('pinia')
  return { useMaindataStore: defineStore('maindata', () => ({ syncTorrentPeers })) }
})

let wrapper: VueWrapper | undefined

async function mountPeers(peers: Record<string, Partial<Peer>>) {
  syncTorrentPeers.mockResolvedValue({ rid: 1, full_update: true, peers })

  wrapper = mount(Peers, {
    props: { torrent: { hash: 'hash' } as Torrent, isActive: true },
    global: { plugins: [createTestingPinia({ stubActions: false }), i18n, vuetify] },
  })
  await flushPromises()
}

function toPeers(ips: string[]) {
  return Object.fromEntries(ips.map(ip => [ip.includes(':') ? `[${ip}]:6881` : `${ip}:6881`, { ip, port: 6881 }]))
}

async function sortBy(title: string) {
  const header = wrapper!.findAll('th').find(th => th.text().startsWith(title))
  await header!.trigger('click')
}

function column(index: number) {
  return wrapper!.findAll('tbody tr').map(row => row.findAll('td')[index].text())
}

function hosts() {
  return column(2).map(host => host.replace(/:6881$/, ''))
}

afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
})

describe('TorrentDetail/Peers.vue sorting', () => {
  test('host: IPv4 by value, then IPv6 by value', async () => {
    await mountPeers(toPeers(['10.0.0.1', '2001:db8::10', '9.9.9.9', '2001:db8::a', 'fe80::1', '1.1.1.1', '2001:db8:0:1::', '::1']))

    await sortBy('Host')
    const sorted = ['1.1.1.1', '9.9.9.9', '10.0.0.1', '::1', '2001:db8::a', '2001:db8::10', '2001:db8:0:1::', 'fe80::1']
    expect(hosts()).toEqual(sorted)

    await sortBy('Host')
    expect(hosts()).toEqual([...sorted].reverse())
  })

  test('host: peers with the same address are sorted by port', async () => {
    await mountPeers({
      '[2001:db8::1]:51413': { ip: '2001:db8::1', port: 51413 },
      '[2001:db8::1]:6881': { ip: '2001:db8::1', port: 6881 },
    })

    await sortBy('Host')
    expect(column(2)).toEqual(['2001:db8::1:6881', '2001:db8::1:51413'])
  })

  // qBittorrent sends I2P peers without `ip`, `port` and `country`
  test.each(['Host', 'Country'])('%s: I2P peers come last', async title => {
    await mountPeers({
      'b.b32.i2p': { client: 'I2P b' },
      '9.9.9.9:6881': { ip: '9.9.9.9', port: 6881, country: null!, client: 'IPv4 9' },
      'a.b32.i2p': { client: 'I2P a' },
      '1.1.1.1:6881': { ip: '1.1.1.1', port: 6881, country: null!, client: 'IPv4 1' },
    })

    await sortBy(title)
    expect(column(7)).toEqual(['IPv4 1', 'IPv4 9', 'I2P a', 'I2P b'])
  })
})
