import type { IStudentResultDto } from '@/domains/profile/models/dtos/studentDirectory.dto'

export type MapPanelTypes = 'half' | 'list' | 'map'

export interface IDirectoryMapVisit {
  panel: MapPanelTypes
  selectedId?: string
  viewport?: IDirectoryViewport
  scrollTop: number
}

export interface IDirectoryMarker {
  point: MapPointTypes
  city: string
  label: string
  students: IStudentResultDto[]
}

export type MapPointTypes = [longitude: number, latitude: number]
export interface IDirectoryViewport {
  center: MapPointTypes
  zoom: number
  bounds: string
}
