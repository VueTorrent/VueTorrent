import IProvider from './IProvider'
import MockProvider from './MockProvider'
import QBitProvider from './QbitProvider'

// Decided by the build (see `useMockProvider` in vite.config.ts), which also leaves the mock provider out of builds that don't use it
const qbit: IProvider = import.meta.env.VITE_MOCK_PROVIDER === 'true' ? MockProvider.getInstance() : QBitProvider.getInstance()

export default qbit
