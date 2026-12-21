import type { StyleFunction } from 'ol/style/Style'
import { Fill, Stroke, Style, Text } from 'ol/style'

// Only draw the layers needed to recognise a municipality.
const fill = (color: string) => new Style({ fill: new Fill({ color }) })
const line = (color: string, width: number, zIndex: number) =>
  new Style({ stroke: new Stroke({ color, width }), zIndex })
const land = fill('#e9edf1')
const park = fill('#c1ebce')
const grass = fill('#dbf2dd')
const water = fill('#90cff8')
const river = line('#90cff8', 3, 1)
const street = line('#fff', 1, 2)
const road = line('#fff', 2, 3)
const highway = [line('#fff', 5, 4), line('#a8b8cd', 3, 5)]
function place(size: number, priority: number) {
  return new Style({
    zIndex: priority,
    text: new Text({
      font: '500 ' + size + 'px Inter, sans-serif',
      // Leave space for the price pills near place labels.
      offsetY: size > 14 ? -18 : 10,
      padding: [5, 9, 5, 9],
      fill: new Fill({ color: size > 14 ? '#2d373e' : '#516070' }),
      stroke: new Stroke({ color: '#fff', width: 3 }),
    }),
  })
}
const city = place(18, 9)
const town = place(13, 8)
const village = place(12, 7)

export const directoryMapStyle: StyleFunction = (feature, resolution) => {
  const kind = feature.get('class')
  switch (feature.get('layer')) {
    case 'landuse':
      return ['pitch', 'playground', 'stadium', 'cemetery'].includes(kind) ? grass : land
    case 'landcover':
      if (kind === 'wood') return park
      if (kind === 'grass' || kind === 'farmland') return grass
      return
    case 'water':
      return water
    case 'waterway':
      return kind === 'river' ? river : undefined
    case 'transportation':
      if (feature.get('brunnel') === 'tunnel') return
      if (kind === 'motorway' || kind === 'trunk') return highway
      if (['primary', 'secondary', 'tertiary'].includes(kind)) return road
      return kind === 'minor' && resolution < 65 ? street : undefined
    case 'place': {
      const style =
        kind === 'city'
          ? city
          : kind === 'town' && resolution < 190
            ? town
            : kind === 'village' && resolution < 60
              ? village
              : undefined
      if (!style) return
      style.getText()?.setText(feature.get('name:fr') || feature.get('name'))
      return style
    }
  }
}
