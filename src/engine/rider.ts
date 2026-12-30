// The rider's shaders. The model holds only shapes: every seam, zip, strap and graphic is painted here from the
// place on the model that a pixel shows, so it stays sharp close up. Places are in metres, as in game/rider.blood.

import { BODY_SHADOW, HEAD, LIGHT, DEPTH_FS } from './shaders'
import riderVert from './shaders/rider.vert.glsl?raw'
import riderFrag from './shaders/rider.frag.glsl?raw'

const guest = '#define OTHER\n'

/** Other riders have their own wind and share the mountain's shadow map. */
export const riderVs = (depth: boolean, riders = 0) =>
  HEAD + (riders ? '#define OTHER ' + riders + '\n' : '') + (depth ? '#define DEPTH\n' : '') + riderVert
export const riderFs = (depth: boolean, other = false) =>
  depth ? DEPTH_FS : HEAD + LIGHT + (other ? guest : BODY_SHADOW) + riderFrag

/** Draw the lettering that the rider's gear wears, white on black. */
export function drawMarks() {
  const c = document.createElement('canvas'),
    ink = c.getContext('2d')
  c.width = 1024
  c.height = 128
  if (!ink) return c
  ink.fillStyle = '#000'
  ink.fillRect(0, 0, 1024, 128)
  ink.fillStyle = ink.strokeStyle = '#fff'
  ink.textAlign = 'center'
  ink.textBaseline = 'middle'
  ink.save()
  ink.translate(256, 66)
  ink.transform(1, 0, -0.16, 1, 0, 0)
  ink.font = '900 132px "Arial Black", "Helvetica Neue", Arial, sans-serif'
  const wide = ink.measureText('JAPOW').width
  ink.scale(470 / wide, 0.92)
  ink.fillText('JAPOW', 0, 0)
  ink.restore()
  ink.font = '700 112px "Hiragino Sans", "Noto Sans JP", "Yu Gothic", sans-serif'
  ink.fillText('\u96ea', 640, 68)
  // Mt. Yotei with the sun behind its shoulder.
  ink.beginPath()
  ink.arc(934, 46, 24, 0, Math.PI * 2)
  ink.fill()
  ink.globalCompositeOperation = 'destination-out'
  ink.beginPath()
  ink.moveTo(780, 118)
  ink.quadraticCurveTo(860, 90, 884, 26)
  ink.lineTo(904, 26)
  ink.quadraticCurveTo(928, 90, 1008, 118)
  ink.fill()
  ink.globalCompositeOperation = 'source-over'
  ink.beginPath()
  ink.moveTo(790, 118)
  ink.quadraticCurveTo(866, 92, 888, 34)
  ink.lineTo(900, 34)
  ink.quadraticCurveTo(922, 92, 998, 118)
  ink.fill()
  return c
}
