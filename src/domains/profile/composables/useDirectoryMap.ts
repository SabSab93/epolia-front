import { onMounted, onBeforeUnmount, ref, shallowRef, watch, type Ref } from 'vue'
import Map from 'ol/Map'
import View from 'ol/View'
import MVT from 'ol/format/MVT'
import VectorTileLayer from 'ol/layer/VectorTile'
import VectorTileSource from 'ol/source/VectorTile'
import { defaults } from 'ol/interaction/defaults'
import { boundingExtent } from 'ol/extent'
import { fromLonLat, toLonLat, transformExtent } from 'ol/proj'
import { createApiUrl } from '@/shared/api/apiClient'
import { directoryMapStyle } from '@/domains/profile/map/mapStyle'
import type {
  IDirectoryViewport,
  MapPointTypes,
} from '@/domains/profile/models/types/directoryMap.types'

export function useDirectoryMap(
  target: Ref<HTMLElement | null>,
  points: () => MapPointTypes[],
  viewport: () => IDirectoryViewport | undefined,
  onMove: (view: IDirectoryViewport) => void,
  onBackground: () => void,
) {
  const failed = ref(false)
  const project = shallowRef<(point: MapPointTypes) => number[] | null>(() => null)
  let map: Map | undefined
  let lastBounds = ''
  const view = new View({
    center: fromLonLat([2.4, 46.6]),
    zoom: 5,
    minZoom: 2,
    maxZoom: 17,
    enableRotation: false,
    multiWorld: false,
  })
  function reset() {
    if (!map) return
    const saved = viewport()
    if (saved) {
      view.setCenter(fromLonLat(saved.center))
      view.setZoom(saved.zoom)
    } else if (points().length) zoomTo(points(), 12.5)
    lastBounds = saved?.bounds ?? boundsOfView()
  }
  function zoomTo(locations: MapPointTypes[], maxZoom = 17) {
    const coordinates = locations.map((point) => fromLonLat(point))
    const [w, h] = map?.getSize() ?? [390, 390]
    const gap = Math.min(76, h / 5, w / 5)
    view.fit(boundingExtent(coordinates), { padding: [gap, gap + 23, gap, gap], maxZoom })
  }
  function boundsOfView() {
    const extent = transformExtent(view.calculateExtent(map?.getSize()), 'EPSG:3857', 'EPSG:4326')
    return extent.map((v) => Math.max(-180, Math.min(180, v)).toFixed(6)).join(',')
  }
  function moved() {
    const center = view.getCenter()
    const zoom = view.getZoom()
    if (!map || !center || zoom === undefined) return
    const bounds = boundsOfView()
    if (bounds === lastBounds) return
    lastBounds = bounds
    const [longitude, latitude] = toLonLat(center)
    onMove({ center: [longitude, latitude], zoom, bounds })
  }
  function mount() {
    if (!target.value) return
    failed.value = false
    const source = new VectorTileSource({
      url: createApiUrl('/api/map-tiles/').href + '{z}/{x}/{y}.pbf',
      format: new MVT({
        layers: ['landuse', 'landcover', 'water', 'waterway', 'transportation', 'place'],
      }),
      maxZoom: 14,
      tileSize: 256,
      wrapX: false,
    })
    let successes = 0
    let failures = 0
    source.on('tileloaderror', () => failures++)
    source.on('tileloadend', () => successes++)
    const instance = new Map({
      target: target.value,
      view,
      controls: [],
      interactions: defaults({ altShiftDragRotate: false, pinchRotate: false }),
      layers: [
        new VectorTileLayer({
          source,
          style: directoryMapStyle,
          declutter: true,
          background: '#f3f5ef',
        }),
      ],
    })
    map = instance
    map.on('loadend', () => {
      if (map !== instance) return
      if (failures && !successes) failed.value = true
      successes = failures = 0
    })
    map.on('change:size', () => {
      if (!viewport() && map?.getSize()?.every(Boolean)) reset()
    })
    map.on('postrender', () => {
      const size = instance.getSize()
      project.value = (point) => {
        const pixel = instance.getPixelFromCoordinate(fromLonLat(point))
        if (
          !pixel ||
          !size ||
          pixel[0]! < 0 ||
          pixel[1]! < 0 ||
          pixel[0]! > size[0]! ||
          pixel[1]! > size[1]!
        )
          return null
        return pixel
      }
    })
    map.on('singleclick', onBackground)
    map.on('moveend', moved)
    reset()
  }
  function dispose() {
    map?.dispose()
    map = undefined
  }
  function retry() {
    dispose()
    mount()
  }
  function zoom(delta: number) {
    view.setZoom((view.getZoom() ?? 5) + delta)
  }
  watch(
    points,
    () => {
      if (!viewport()) reset()
    },
    { flush: 'post' },
  )
  onMounted(mount)
  onBeforeUnmount(dispose)
  return { failed, project, zoom, zoomTo, retry }
}
