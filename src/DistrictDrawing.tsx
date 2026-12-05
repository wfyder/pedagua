import { useEffect, useState } from 'react'
import type { District } from '../shared/contracts'

type Geometry = { type: 'Polygon'; coordinates: number[][][] } | { type: 'MultiPolygon'; coordinates: number[][][][] }
type Feature = { properties: { id: string }; geometry: Geometry }
const project = ([lon, lat]: number[]) => [((lon ?? 0) + 38.67) * 974, (-12.73 - (lat ?? 0)) * 1000]

export function DistrictDrawing({ records, active, onSelect, colors, focused }: { focused: boolean; colors: Record<string, string>; records: District[]; active: District; onSelect: (id: string) => void }) {
  const [paths, setPaths] = useState<{ id: string; d: string }[]>([])
  const [error, setError] = useState(false)
  useEffect(() => {
    const controller = new AbortController()
    void fetch('/bairros.geojson', { signal: controller.signal }).then(async response => {
      if (!response.ok) throw Error()
      const data = await response.json() as { features: Feature[] }
      setPaths(data.features.map(({ geometry, properties }) => {
        const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates
        const d = polygons.flatMap(p => p.map(ring => 'M' + ring.map(point => project(point).join(',')).join('L') + 'Z')).join('')
        return { id: properties.id, d }
      }))
    }).catch(() => { if (!controller.signal.aborted) setError(true) })
    return () => controller.abort()
  }, [])
  const districts = new Map(records.map(d => [d.id, d]))
  const [x = 0, y = 0] = project(active.center)
  const viewBox = focused ? [x - 39, y - 31.5, 78, 63].join(' ') : '0 0 375 302'
  return <div className="territory-drawing">
    <svg viewBox={viewBox} aria-label="Bairros de Salvador" role="group">{paths.map(({ id, d }) => {
      const district = districts.get(id)
      return <path key={id} d={d} fill={colors[id] ?? '#475569'} fillOpacity={active.id === id ? 1 : 0.7} stroke="white" strokeWidth=".6" fillRule="evenodd" onClick={() => onSelect(id)}><title>{district?.name}</title></path>
    })}</svg>
    <small>{error ? 'Mapa indisponível. Use Ver em texto.' : 'Bairros · Prefeitura Municipal de Salvador'}</small>
  </div>
}
