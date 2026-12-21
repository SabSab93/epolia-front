export type MapPointTypes = [longitude: number, latitude: number]
export interface IDirectoryViewport {
  center: MapPointTypes
  zoom: number
  bounds: string
}
