import type IProvider from './IProvider'

/**
 * Stands in for `MockProvider` in builds that never use it (see the `alias` in vite.config.ts), so that the mock data generator
 * and the fake data library it depends on stay out of the bundle that every user downloads.
 */
export default class MockProvider {
  static getInstance(): IProvider {
    throw new Error('The mock provider is not available in this build')
  }
}
