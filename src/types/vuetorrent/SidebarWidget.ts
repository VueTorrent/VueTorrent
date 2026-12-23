type WidgetName = 'CurrentSpeed' | 'SpeedGraph' | 'TransferStats' | 'Ratio' | 'FreeSpace' | 'PerformanceStats' | 'ConnectionStats' | 'ExternalIp' | 'Filters'

export default interface SidebarWidget {
  name: WidgetName
  active: boolean
  qbitVersion?: string
}
