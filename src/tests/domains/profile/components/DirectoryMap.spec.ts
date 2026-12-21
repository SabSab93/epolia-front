import { mount } from '@vue/test-utils'
import { beforeEach, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import DirectoryMap from '@/domains/profile/components/DirectoryMap.vue'

const mocks = vi.hoisted(() => ({
  handlers: {} as Record<string, () => void>,
  dispose: vi.fn(),
  source: vi.fn(),
  view: { setZoom: vi.fn() } as { setZoom: (n: number) => void },
}))
vi.mock('ol/Map', () => ({
  default: class {
    constructor(options: { view: typeof mocks.view }) {
      mocks.view = options.view
    }
    on(event: string, listener: () => void) {
      mocks.handlers[event] = listener
    }
    getSize() {
      return [390, 400]
    }
    dispose = mocks.dispose
  },
}))
vi.mock('ol/source/VectorTile', () => ({
  default: class {
    constructor(options: unknown) {
      mocks.source(options)
    }
    on(event: string, listener: () => void) {
      mocks.handlers[event] = listener
    }
  },
}))
vi.mock('ol/layer/VectorTile', () => ({ default: class {} }))
beforeEach(() => vi.clearAllMocks())
it('loads only Epolia tiles, reports user movement once and disposes the map', async () => {
  const wrapper = mount(DirectoryMap, {
    props: {
      points: [
        [5.7, 45.1],
        [5.8, 45.3],
      ],
    },
  })
  expect(mocks.source).toHaveBeenCalledWith(
    expect.objectContaining({
      url: expect.stringMatching(/\/api\/map-tiles\/\{z\}\/\{x\}\/\{y\}\.pbf$/),
    }),
  )
  mocks.handlers.moveend!()
  expect(wrapper.emitted('move')).toBeUndefined()
  await wrapper.get('[aria-label="Zoom avant"]').trigger('click')
  mocks.handlers.moveend!()
  mocks.handlers.moveend!()
  expect(wrapper.emitted('move')).toHaveLength(1)
  expect(wrapper.text()).toContain('OpenStreetMap')
  wrapper.unmount()
  expect(mocks.dispose).toHaveBeenCalledOnce()
})
it('can retry a failed background without closing the directory', async () => {
  const wrapper = mount(DirectoryMap, { props: { points: [] } })
  const delayedError = mocks.handlers.tileloaderror!
  const oldLoadEnd = mocks.handlers.loadend!
  delayedError()
  oldLoadEnd()
  await nextTick()
  expect(wrapper.get('[role="status"]').text()).toContain('Carte indisponible')
  await wrapper.get('button').trigger('click')
  expect(wrapper.find('[role="status"]').exists()).toBe(false)
  expect(mocks.source).toHaveBeenCalledTimes(2)
  delayedError()
  oldLoadEnd()
  mocks.handlers.tileloadend!()
  mocks.handlers.tileloaderror!()
  mocks.handlers.loadend!()
  await nextTick()
  expect(wrapper.find('[role="status"]').exists()).toBe(false)
  wrapper.unmount()
})
