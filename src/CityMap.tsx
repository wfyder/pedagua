import { useEffect, useMemo, useRef, useState } from 'react'
import maplibregl from 'maplibre-gl'
import type { StyleSpecification } from 'maplibre-gl'
import { Layers, LocateFixed, MapPin, Minus, Plus } from 'lucide-react'
import 'maplibre-gl/dist/maplibre-gl.css'

import { districtExample, scenarios } from '../shared/district-examples'
import { DistrictDrawing } from './DistrictDrawing'
import { rainfall } from '../shared/monitor'
import { mapLegend } from './services'
import type { District } from '../shared/contracts'

const bounds: [[number, number], [number, number]] = [[-38.65752, -13.01737], [-38.3044, -12.74265]]
const style: StyleSpecification = {
  version: 8,
  sources: {
    base: { type: 'raster', tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'], tileSize: 256, maxzoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>' },
    relief: { type: 'raster-dem', tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'], tileSize: 256, maxzoom: 15, encoding: 'terrarium', attribution: 'Relevo © Mapzen / AWS' },
    districts: { type: 'geojson', data: '/bairros.geojson', promoteId: 'id' },
  },
  layers: [
    { id: 'background', type: 'background', paint: { 'background-color': '#e5edf0' } },
    { id: 'base', type: 'raster', source: 'base', paint: { 'raster-saturation': -0.35, 'raster-opacity': 0.95 } },
    { id: 'relief', type: 'hillshade', source: 'relief', paint: { 'hillshade-exaggeration': 0.45, 'hillshade-shadow-color': '#576a65' } },
    { id: 'district-fill', type: 'fill', source: 'districts', paint: { 'fill-color': ['coalesce', ['feature-state', 'color'], '#475569'], 'fill-opacity': ['case', ['boolean', ['feature-state', 'selected'], false], 0.42, ['boolean', ['feature-state', 'hover'], false], 0.29, 0.13] } },
    { id: 'district-outline', type: 'line', source: 'districts', paint: { 'line-color': ['coalesce', ['feature-state', 'color'], '#475569'], 'line-width': ['case', ['boolean', ['feature-state', 'selected'], false], 3, ['boolean', ['feature-state', 'hover'], false], 2, 1] } },
  ],
}

type Props = { active: District; records: District[]; focusRequest: number; onSelect: (id: string) => void; onList: () => void }

export default function CityMap({ active, records, focusRequest, onSelect, onList }: Props) {
  const container = useRef<HTMLDivElement>(null)
  const mapRef = useRef<maplibregl.Map | null>(null)
  const lastFocused = useRef({ id: active.id, request: 0 })
  const frame = useRef<HTMLDivElement>(null)
  const [overviewRequest, setOverviewRequest] = useState(0)
  const selectRef = useRef(onSelect)
  const [drawn, setDrawn] = useState(false)
  const [ready, setReady] = useState(false)
  const [unavailable, setUnavailable] = useState(false)
  const [relief, setRelief] = useState(true)
  const [tilesOffline, setTilesOffline] = useState(false)

  const [mode, setMode] = useState<'chuva' | 'demonstracao'>('chuva')
  const example = districtExample(active.id)
  const colors = useMemo(() => Object.fromEntries(records.map(district => [
    district.id, mode === 'demonstracao' ? districtExample(district.id).color : district.monitoramento.cor,
  ])), [records, mode])
  const legend = mode === 'demonstracao'
    ? scenarios.map(scenario => ({ rotulo: scenario.type, cor: scenario.color }))
    : mapLegend

  useEffect(() => { selectRef.current = onSelect }, [onSelect])

  useEffect(() => {
    if (!container.current) return
    let map: maplibregl.Map
    try {
      map = new maplibregl.Map({ container: container.current, style, bounds, fitBoundsOptions: { padding: 28 }, maxZoom: 19, minZoom: 7, dragRotate: false, pitchWithRotate: false, scrollZoom: true, touchZoomRotate: true, doubleClickZoom: true, attributionControl: { compact: false, customAttribution: 'Bairros © Prefeitura Municipal de Salvador' }, locale: { 'AttributionControl.ToggleAttribution': 'Mostrar fontes do mapa', 'Map.Title': 'Mapa de Salvador', 'Marker.Title': 'Bairro selecionado' } })
    } catch {
      setUnavailable(true)
      return
    }
    map.touchZoomRotate.disableRotation()
    mapRef.current = map
    map.addControl(new maplibregl.ScaleControl({ maxWidth: 85, unit: 'metric' }), 'bottom-left')
    const detectDistricts = () => {
      if (map.getLayer('district-fill') && map.queryRenderedFeatures(undefined, { layers: ['district-fill'] }).length) {
        setDrawn(true)
        map.off('render', detectDistricts)
      }
    }
    map.on('render', detectDistricts)
    map.on('webglcontextlost', () => setDrawn(false))
    map.on('webglcontextrestored', () => map.on('render', detectDistricts))
    map.on('error', () => setTilesOffline(true))
    map.once('style.load', () => setReady(true))
    map.on('click', 'district-fill', event => {
      const id: unknown = event.features?.[0]?.properties?.id
      if (typeof id === 'string') selectRef.current(id)
    })
    let hovered: string | number | undefined
    map.on('mousemove', 'district-fill', event => {
      const id = event.features?.[0]?.id
      if (id === hovered) return
      if (hovered !== undefined) map.setFeatureState({ source: 'districts', id: hovered }, { hover: false })
      hovered = id
      if (id !== undefined) map.setFeatureState({ source: 'districts', id }, { hover: true })
      map.getCanvas().style.cursor = 'pointer'
    })
    map.on('mouseleave', 'district-fill', () => {
      if (hovered !== undefined) map.setFeatureState({ source: 'districts', id: hovered }, { hover: false })
      hovered = undefined
      map.getCanvas().style.cursor = ''
    })
    return () => { map.remove(); mapRef.current = null }
  }, [])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    map.removeFeatureState({ source: 'districts' })
    for (const district of records) map.setFeatureState({ source: 'districts', id: district.id }, { color: colors[district.id] })
    map.setFeatureState({ source: 'districts', id: active.id }, { selected: true })

    const label = document.createElement('span')
    label.className = 'map-label'
    label.setAttribute('aria-hidden', 'true')
    label.textContent = active.name
    const marker = new maplibregl.Marker({ element: label, anchor: 'top', offset: [0, 11] }).setLngLat(active.center).addTo(map)
    return () => { marker.remove() }
  }, [active, records, ready, colors])

  const [longitude, latitude] = active.center
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    const requested = lastFocused.current.request !== focusRequest
    if (!requested && lastFocused.current.id === active.id) return
    lastFocused.current = { id: active.id, request: focusRequest }
    map.easeTo({
      center: [longitude, latitude],
      zoom: requested ? 14.6 : Math.max(14.6, map.getZoom()),
      duration: 650,
    })
  }, [active.id, longitude, latitude, ready, focusRequest])

  useEffect(() => {
    if (focusRequest === 0) return
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    frame.current?.scrollIntoView({ block: 'nearest', behavior: reducedMotion ? 'instant' : 'smooth' })
  }, [focusRequest])

  useEffect(() => {
    if (ready) mapRef.current?.setLayoutProperty('relief', 'visibility', relief ? 'visible' : 'none')
  }, [ready, relief])

  return <section className="panel map-panel" aria-labelledby="map-title">
    <header className="map-header"><div><h2 id="map-title">Mapa de Salvador</h2><p className="muted">{records.length} bairros na malha municipal, incluindo as ilhas.</p></div><button className="button outline" onClick={onList}>Ver em texto</button></header>
    <div className="map-modes" role="group" aria-label="Informação exibida no mapa">
      <button className="chip" aria-pressed={mode === 'chuva'} onClick={() => setMode('chuva')}>Chuva simulada</button>
      <button className="chip" aria-pressed={mode === 'demonstracao'} onClick={() => setMode('demonstracao')}>Ocorrências simuladas</button>
    </div>
    <div className="map-frame" ref={frame}>
      <div ref={container} className="map-canvas" hidden={unavailable} />
      {(!drawn || unavailable) && <>
        <DistrictDrawing colors={colors} active={active} records={records} onSelect={onSelect} focused={focusRequest !== overviewRequest} />
        {focusRequest !== overviewRequest && <div className="map-controls"><button aria-label="Mostrar todos os bairros" title="Mostrar todos os bairros" onClick={() => setOverviewRequest(focusRequest)}><LocateFixed size={19} /></button></div>}
      </>}
      {drawn && !unavailable && <>
        {tilesOffline && <p className="map-notice" role="status">Parte do mapa está indisponível.</p>}
        <div className="map-controls" aria-label="Controles do mapa">
          <button aria-label="Aproximar mapa" title="Aproximar" onClick={() => mapRef.current?.zoomIn()}><Plus size={19} /></button>
          <button aria-label="Afastar mapa" title="Afastar" onClick={() => mapRef.current?.zoomOut()}><Minus size={19} /></button>
          <button aria-label="Mostrar todos os bairros" title="Mostrar todos os bairros" onClick={() => { setOverviewRequest(focusRequest); mapRef.current?.fitBounds(bounds, { padding: 28, duration: 0 }) }}><LocateFixed size={19} /></button>
          <button aria-label="Mostrar relevo" aria-pressed={relief} title="Mostrar relevo" onClick={() => setRelief(value => !value)}><Layers size={19} /></button>
        </div>
      </>}
    </div>
    <ul className="legend" aria-label="Legenda do mapa">
      {legend.map(level => <li key={level.rotulo}><span style={{ backgroundColor: level.cor }} />{level.rotulo}</li>)}
    </ul>
    <article className="map-selection" aria-live="polite">
      <MapPin size={19} aria-hidden="true" />
      <div>
        <strong>{active.name}</strong>
        <p>{mode === 'demonstracao' ? example.description : `${rainfall(active.monitoramento)} de chuva ilustrativa em 72 horas`}</p>
        {mode === 'demonstracao' && example.guidance && <p><strong>{example.guidance}</strong></p>}
      </div>
      <span>{mode === 'demonstracao' ? 'Ocorrência fictícia' : active.monitoramento.rotulo}</span>
    </article>
  </section>
}
