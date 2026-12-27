// What the scripts have to know about a resort. Each one has a file in sites/.

import type { Building, House, LiftMap, Resort, Shed } from '../../src/engine/resort'

export interface Point {
  x: number
  z: number
}

/** How a lift runs and looks. */
export interface Plan extends Pick<LiftMap, 'name' | 'seat' | 'full' | 'creep' | 'stay' | 'every' | 'look'> {
  osm: string
  real: number // metres of cable
  ends: [Building, Building]
  /** Where its towers stand, for a lift too new to have any on OpenStreetMap. */
  towers?: Point[]
  /** Newtons a metre that the cable weighs with its chairs, and newtons along it. They decide how much it sags. */
  load?: number
  pull?: number
  gauge?: number // metres between the cables, less than 0 where people go up on the left
  high?: [number, number] // of the halls at the bottom and the top
  skins?: [NonNullable<Shed['skin']>, NonNullable<Shed['skin']>] // the colours of both stations
  signs: [string, string]
  /** What the way back is called, on a lift that people ride in both directions. */
  back?: string
  /** Where people go from the bottom and the top of such a lift, when that is not the nearest piste. */
  toward?: [Point, Point]
}

/** How a house looks, and how high its walls are. */
export type Dress = Pick<House, 'look' | 'high' | 'wall'>

export interface Site {
  name: string
  /** The folder of its own files in tools/resort/data, with the slash. The tiles of all resorts are kept together. */
  files: string
  /** x is metres east of this place and z metres south. */
  origin: { lat: number; lon: number }
  /** What to ask OpenStreetMap for: south, west, north, east. */
  osm: string
  /** And the vegetation map: west, south, east, north. */
  forest: string
  /** The corners of the laser heights. They have to reach 40 m past the map. */
  corners: [northWest: { lat: number; lon: number }, southEast: { lat: number; lon: number }]
  /** The map has a point every 2 m, and holds 655 m above `base` or above the plane that `lean` tells of. */
  map: { x0: number; z0: number; cols: number; rows: number; base: number; lean: NonNullable<Resort['lean']> }
  /** Holes that have been filled since the survey: their outline, and how high the ground is there now. */
  filled: { p: Point[]; y: number }[]
  /** Metres of snow at the bottom and at the top, and the heights where one starts and the other is reached. `smooth` is
   *  how many metres wide it evens the ground out, where nobody grooms and where they do. */
  snow: { deep: [number, number]; from: [number, number]; smooth: [wild: number, groomed: number] }
  /** The share of firs where the vegetation map does not say, at a place and its height. */
  firs: (x: number, y: number) => number
  /** Between these heights the birches turn white. */
  rime: [number, number]
  /** Where tools/resort/horizon.ts looks at the skyline from, `up` metres above the sea. */
  view: { lat: number; lon: number; up: number }
  /** The mountain that everybody looks at from here, which gets a model of its own: `reach` metres each way, with a point
   *  every `step`. */
  peak?: { lat: number; lon: number; reach: number; step: number }
  /** Buildings that OpenStreetMap does not have. */
  houses: (Dress & { p: Point[] })[]
  /** How a building on OpenStreetMap looks, from its tags, its size in square metres and its first corner. */
  dress: (tags: Record<string, string>, size: number, at: Point) => Dress
  /** Kinds of road besides the usual: metres wide, and how much asphalt shows. */
  roads: Record<string, [number, number]>
  lifts: Plan[]
  /** What the game calls a run of OpenStreetMap that has a point here, or null to leave the name out. */
  runName: (osm: string, at: Point) => string | null
  /** The way the view from above looks at first, from the hotels up the mountain. South when it is not given. */
  facing?: number
  /** The run that "Drop in" starts on. */
  start: string
  /** Runs whose length and steepness the script prints. */
  check: string[]
}
