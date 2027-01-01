import { createTestingPinia } from '@pinia/testing'
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, describe, expect, test } from 'vitest'
import TorrentCreator from './TorrentCreator.vue'
import { TorrentCreatorTaskStatus } from '@/constants/qbit'
import i18n from '@/plugins/i18n'
import vuetify from '@/plugins/vuetify'
import { TorrentCreatorTask } from '@/types/qbit/models'

function getDisplayedDates(times: Pick<TorrentCreatorTask, 'timeAdded' | 'timeStarted' | 'timeFinished'>) {
  const task: TorrentCreatorTask = { taskID: 'task', sourcePath: '/data', status: TorrentCreatorTaskStatus.RUNNING, ...times }
  const wrapper = mount(TorrentCreator, {
    global: { plugins: [createTestingPinia({ initialState: { torrentCreator: { tasks: [task] } } }), i18n, vuetify] },
  })

  const headers = wrapper.findAll('th').map(header => header.text())
  const cells = wrapper.findAll('tbody td').map(cell => cell.text())
  return ['timeAdded', 'timeStarted', 'timeFinished'].map(key => cells[headers.indexOf(i18n.global.t(`torrentCreator.table.${key}`))])
}

enableAutoUnmount(afterEach)

describe('Torrent creator dates', () => {
  test('reads the timestamps of qBittorrent 5.3', () => {
    const timestamp = new Date(2026, 11, 24, 19, 59, 48).getTime() / 1000
    expect(getDisplayedDates({ timeAdded: timestamp, timeStarted: timestamp + 1, timeFinished: timestamp + 2 })).toEqual([
      '2026-12-24 19:59:48',
      '2026-12-24 19:59:49',
      '2026-12-24 19:59:50',
    ])
  })

  test('reads the date strings of older versions', () => {
    expect(getDisplayedDates({ timeAdded: 'Thu Dec 24 19:59:48 2026', timeStarted: 'Thu Dec 24 19:59:49 2026', timeFinished: 'Thu Dec 24 19:59:50 2026' })).toEqual([
      '2026-12-24 19:59:48',
      '2026-12-24 19:59:49',
      '2026-12-24 19:59:50',
    ])
  })

  test('does not show the current time for a task that is not finished', () => {
    expect(getDisplayedDates({ timeAdded: 'Thu Dec 24 19:59:48 2026' })).toEqual(['2026-12-24 19:59:48', 'N/A', 'N/A'])
  })
})
