import type { GeoJSONSourceSpecification } from 'maplibre-gl'

const polygons = {
  'bom-jua': [[-38.4730, -12.9325], [-38.4680, -12.9287], [-38.4620, -12.9302], [-38.4587, -12.9356], [-38.4643, -12.9395], [-38.4700, -12.9380]],
  'valeria': [[-38.4385, -12.8610], [-38.4355, -12.8480], [-38.4235, -12.8470], [-38.4170, -12.8558], [-38.4148, -12.8660], [-38.4280, -12.8705]],
  'castelo-branco': [[-38.4235, -12.9175], [-38.4264, -12.9110], [-38.4195, -12.9064], [-38.4130, -12.9077], [-38.4086, -12.9141], [-38.4140, -12.9208]],
  'aguas-claras': [[-38.4300, -12.8920], [-38.4292, -12.8826], [-38.4217, -12.8799], [-38.4110, -12.8839], [-38.4112, -12.8935], [-38.4210, -12.8984]],
  'sao-caetano': [[-38.4883, -12.9230], [-38.4810, -12.9209], [-38.4762, -12.9251], [-38.4751, -12.9308], [-38.4802, -12.9352], [-38.4873, -12.9312]],
}

export function districtAreas(colors: Record<string, string>): Exclude<GeoJSONSourceSpecification['data'], string> {
  return {
    type: 'FeatureCollection',
    features: Object.entries(polygons).map(([id, points]) => ({
      id,
      type: 'Feature',
      geometry: { type: 'Polygon', coordinates: [[...points, points[0]!]] },
      properties: { id, color: colors[id] ?? '#475569' },
    })),
  }
}
