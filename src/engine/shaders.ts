// GLSL for every pass. `Frame` matches the start of the uniform block Blood fills.

import HEAD from './shaders/frame.glsl?raw'
import CEDAR from './shaders/cedar.glsl?raw'
import LIGHT from './shaders/light.glsl?raw'
import BODY_SHADOW from './shaders/body.glsl?raw'
import snow from './shaders/snow.glsl?raw'
import stripVert from './shaders/strip.vert.glsl?raw'
import stripFrag from './shaders/strip.frag.glsl?raw'
import patchVert from './shaders/patch.vert.glsl?raw'
import patchFrag from './shaders/patch.frag.glsl?raw'
import depthFrag from './shaders/depth.frag.glsl?raw'
import solidFrag from './shaders/solid.frag.glsl?raw'
import propVert from './shaders/prop.vert.glsl?raw'
import skinVert from './shaders/skin.vert.glsl?raw'
import skyVert from './shaders/sky.vert.glsl?raw'
import skyFrag from './shaders/sky.frag.glsl?raw'
import scatter from './shaders/scatter.glsl?raw'
import air from './shaders/air.glsl?raw'
import corner from './shaders/corner.glsl?raw'
import puffVert from './shaders/puff.vert.glsl?raw'
import puffFrag from './shaders/puff.frag.glsl?raw'
import flakeVert from './shaders/flake.vert.glsl?raw'
import flakeFrag from './shaders/flake.frag.glsl?raw'
import displayFrag from './shaders/display.frag.glsl?raw'
import lensFrag from './shaders/lens.frag.glsl?raw'

export { HEAD, LIGHT, BODY_SHADOW, CEDAR }

const nearView = '#define NEAR\n'
const resort = '#define RESORT\n'
const projection = (depth: boolean) => (depth ? '#define PROJECTION light\n' : '#define PROJECTION view\n')

export const DEPTH_FS = HEAD + depthFrag
export const STRIP_VS = HEAD + stripVert
export const stripFs = (near: boolean) =>
  HEAD + (near ? nearView : '') + LIGHT + (near ? BODY_SHADOW : '') + snow + stripFrag

// The map and road programs are loaded only with a real mountain.
export const groundFs = (terrain: string) => HEAD + nearView + LIGHT + BODY_SHADOW + snow + terrain
export const patchVs = (hill: boolean) => HEAD + (hill ? resort : '') + patchVert
export const patchFs = (terrain = '') =>
  HEAD + '#define PATCH\n' + (terrain ? resort : '') + LIGHT + BODY_SHADOW + snow + terrain + patchFrag
export const PATCH_VS = patchVs(false)
export const PATCH_FS = patchFs()

export const propVs = (depth: boolean) => HEAD + projection(depth) + propVert
export const skinVs = (depth: boolean) => HEAD + projection(depth) + skinVert
export const solidFs = (depth: boolean, near = false) =>
  depth ? DEPTH_FS : HEAD + (near ? nearView : '') + LIGHT + CEDAR + solidFrag

export const SKY_VS = HEAD + skyVert
export const skyFs = (hill: boolean) => HEAD + (hill ? resort : '') + LIGHT + skyFrag
export const SKY_FS = skyFs(false)
export const PUFF_VS = HEAD + corner + air + puffVert
export const PUFF_FS = HEAD + LIGHT + scatter + puffFrag
export const FLAKE_VS = HEAD + corner + air + flakeVert
export const FLAKE_FS = HEAD + LIGHT + scatter + flakeFrag
export const LENS_FS = HEAD + LIGHT + lensFrag
export const DISPLAY_FS = HEAD + LIGHT + displayFrag
