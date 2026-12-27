// Fetches the lifts, pistes, buildings and kinds of forest of the resort.
//   bun tools/resort/map.ts

import { mkdir } from 'node:fs/promises'
import { AGENT, DATA } from './geo'

await mkdir(DATA, { recursive: true })

/** South, west, north, east: the whole resort with room around it. */
const BOX = '42.68,140.86,42.78,140.98'
const query = `[out:json][timeout:90];
(
  nwr["aerialway"](${BOX});
  nwr["piste:type"](${BOX});
  nwr["landuse"="winter_sports"](${BOX});
  nwr["natural"~"^(wood|peak|scrub|cliff|water)$"](${BOX});
  nwr["landuse"="forest"](${BOX});
  way["building"](${BOX});
  way["highway"](${BOX});
  way["waterway"](${BOX});
);
out geom;`

async function keep(name: string, ask: () => Promise<Response>) {
  const file = Bun.file(`${DATA}${name}`)
  if (await file.exists()) return
  const r = await ask()
  if (!r.ok) throw new Error(`${name}: ${r.status}`)
  await Bun.write(file, await r.text())
}

await keep('osm.json', () =>
  fetch('https://overpass-api.de/api/interpreter', {
    method: 'POST',
    headers: AGENT,
    body: new URLSearchParams({ data: query }),
  }),
)
const forest = new URLSearchParams({
  f: 'geojson',
  where: '1=1',
  geometry: '140.905,42.697,140.951,42.740',
  geometryType: 'esriGeometryEnvelope',
  inSR: '4326',
  outSR: '4326',
  spatialRel: 'esriSpatialRelIntersects',
  outFields: '*',
  returnGeometry: 'true',
})
await keep('vegetation.geojson', () =>
  fetch(`https://arc-gis.biodic.go.jp/arcgis/rest/services/webgis/vg2024/MapServer/0/query?${forest}`, {
    headers: AGENT,
  }),
)
console.log('The map is in', DATA)
