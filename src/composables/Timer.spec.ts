import { setFlagsFromString } from 'node:v8'
import { runInNewContext } from 'node:vm'
import { describe, expect, test } from 'vitest'
import { effectScope } from 'vue'
import { useTimer } from './Timer'

setFlagsFromString('--expose-gc')
const gc: () => void = runInNewContext('gc')

function nextMacrotask() {
  return new Promise(resolve => setTimeout(resolve))
}

describe('composables/Timer', () => {
  test('does not retain past runs', async () => {
    const scope = effectScope()
    const timer = scope.run(() => useTimer(() => {}, 1000, { immediate: false }))!

    const runs: WeakRef<object>[] = []
    for (let i = 0; i < 10; i++) {
      runs.push(new WeakRef(timer.perform()))
      await nextMacrotask()
    }
    gc()

    // Only the latest run may still be referenced
    expect(runs.slice(0, -1).filter(run => run.deref() !== undefined)).toHaveLength(0)

    scope.stop()
  })
})
