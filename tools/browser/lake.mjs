// Lake Toya beyond Rusutsu. See docs/resorts/rusutsu.md for the survey credits.
// The two low suns use the game's sky at 530 m and 780 m with less haze.
// Use metres from the survey origin and height above the lake.
export const scenes = [
  {
    id: 'light',
    x: -3850,
    z: 14850,
    tx: -6050,
    tz: 12450,
    up: 73,
    tall: 0.294,
    sky: [
      -0.5122683048248291, 0.19866932928562164, -0.8355308175086975, 0, 3.5, 1.7200000286102295, 0.7400000095367432,
      0.44999998807907104, 0.12999999523162842, 0.1899999976158142, 0.4399999976158142, 0.10000000149011612,
      0.9800000190734863, 0.550000011920929, 0.36000001430511475, 0.0026000000070780516,
    ],
    fog: 0.000052,
    wave: 0.85,
    portrait: {
      tx: -5500,
    },
  },
  {
    id: 'silver',
    x: -7850,
    z: 14600,
    tx: -5800,
    tz: 11560,
    up: 12,
    tall: 0.195,
    sky: [
      0.5745107531547546, 0.14943814277648926, -0.8047394752502441, 0, 3.299999952316284, 1.5, 1.0800000429153442,
      0.3799999952316284, 0.15000000596046448, 0.1899999976158142, 0.47999998927116394, 0.11999999731779099,
      0.9599999785423279, 0.6000000238418579, 0.6600000262260437, 0.0020000000949949026,
    ],
    fog: 0.000052,
    wave: 0.48,
    portrait: {
      tx: -5630,
      tall: 0.216,
    },
  },
  {
    id: 'clear',
    x: -8450,
    z: 9850,
    tx: -5270,
    tz: 12300,
    up: 74,
    tall: 0.174,
    wave: 0,
    portrait: {
      tall: 0.176,
    },
  },
  {
    id: 'islands',
    x: -5300,
    z: 8700,
    tx: -5900,
    tz: 12000,
    up: 60,
    tall: 0.194,
    wave: 0.85,
    portrait: {
      tx: -6100,
    },
  },
]

export async function setup({ scenes, level, index }) {
  const mod = await import('/player.js')
  const { load, U, Renderer, aim } = mod
  const g = await load(fetch('/japow.wasm'))
  const canvas = document.querySelector('canvas'),
    r = new Renderer(canvas, g, true)
  r.level = level
  r.resize()
  const { gl } = r,
    { width: w, height: h } = canvas
  const info = gl.getExtension('WEBGL_debug_renderer_info')
  const driver = info && gl.getParameter(info.UNMASKED_RENDERER_WEBGL)
  if (!driver || /swiftshader|software|basic render|llvmpipe|softpipe|virtualbox/i.test(driver))
    throw Error('Missing GPU')
  const unit = (a) => {
    const l = Math.hypot(...a)
    return a.map((v) => v / l)
  }

  // Use the original survey vertices, without the wider spacing at the
  // horizon. Follow the connected 84 metre surface under the camera.
  // Leave isolated spots at the same height on the hillsides dry.
  function inlet(map, summit, Workspace) {
    const far = map.far
    const { v, ix } = summit(far, map.base, new Workspace())
    const n = far.cols,
      H = far.heights
    const basin = new Uint8Array(H.length)
    const cells = []
    function water(k) {
      if (H[k] !== 84 || basin[k]) return
      basin[k] = 1
      cells.push(k)
    }
    water(Math.round((-5950 - far.x0) / far.step) + n * Math.round((9870 - far.z0) / far.step))
    for (let i = 0; i < cells.length; i++) {
      const k = cells[i]
      if (k % n > 0) water(k - 1)
      if (k % n < n - 1) water(k + 1)
      water(k - n)
      water(k + n)
    }
    if (cells.length < 1000) throw Error('Missing Lake Toya')
    for (let k = 0; k < H.length; k++) {
      const scale = 7 * k
      const nx = v[scale + 3],
        nz = v[scale + 4]
      // The same tree line and slope rule as country.blood.
      const steep = (Math.asin(Math.min(Math.hypot(nx, nz), 1)) * 180) / Math.PI
      v[scale + 5] = far.wood
        ? 2 + far.wood[k] / 255
        : Math.min(Math.max(0, (steep - 1.5) / 7), 1) * Math.min(1, Math.max(0, (1450 - H[k]) / 450))
      v[scale + 6] = basin[k]
    }
    return { v, ix, count: cells.length }
  }
  function mirror(eye, target, y) {
    const flip = ([x, h, z]) => [x, 2 * y - h, z]
    return { eye: flip(eye), target: flip(target) }
  }
  const { resort, Hill, S, summitVS, summitFS, summit, Workspace, Exposure } = mod
  const map = await resort.fetchResort('rusutsu', new AbortController().signal, () => {})
  g.loadHill(map, resort.liftData)
  r.hill = new Hill(r, map, g)
  g.startHill()
  g.frame(1 / 60, 0, 0, 0, r.aspect, r.quality.far, r.quality.detail)
  const u = g.uni
  const { v, ix, count } = inlet(map, summit, Workspace)
  const model = r.hill.object(v, ix, [
    [0, 3, 7, 0],
    [1, 4, 7, 3],
  ])
  const second = new Exposure(gl)
  second.resize(w, h)
  gl.activeTexture(gl.TEXTURE11)
  gl.bindTexture(gl.TEXTURE_2D, second.texture)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.bindTexture(gl.TEXTURE_2D, r.film.texture)
  const units = gl.getParameter(gl.MAX_COMBINED_TEXTURE_IMAGE_UNITS)
  if (units < 19) throw Error('short texture list')
  // Keep the virtual eye and the surface in one tangent plane. The
  // usual distant camera lowers even the lake for the earth's curvature.
  const vs = S.HEAD + summitVS.replace('  vP.y -= d * d / 14640000.0;', '')
  const fs = (S.HEAD + S.LIGHT + summitFS).replace(
    'float water = vHow.w;',
    'float water = step(0.99999, vHow.w) * (1.0-step(0.0001,abs(vP.y)));',
  )
  const plain = fs
  const reflection = fs.replace('void main() {', 'void main() {\n  if (vP.y <= 0.0001) discard;')
  const waterShader = `
uniform sampler2D uLake;
uniform mat4 uGlass;
uniform float wave;

// Gravity sets each crest's speed. Stop drawing it when a pixel
// covers more than half a wavelength along its direction of travel.
vec2 crest(vec2 p, vec2 k, float force) {
  float angle = dot(k,p);
  float phase = angle-eye.w*sqrt(9.81*length(k));
  return normalize(k)*(cos(phase)*force*(1.0-smoothstep(0.55,3.14,fwidth(angle))));
}

// Unpolarised light at the surface between air and water.
float fresnel(float c) {
  const float eta=1.333;
  float t=sqrt(1.0-(1.0-c*c)/(eta*eta));
  float s=(c-eta*t)/(c+eta*t);
  float p=(eta*c-t)/(eta*c+t);
  return 0.5*(s*s+p*p);
}

vec3 toya(vec3 p, vec3 v) {
  vec2 w = p.xz + org.xz;
  vec2 wind = w * vec2(0.6,1.0);
  vec2 streak = texture(uVapour,wind*0.0037-vec2(0.0016,0.0007)*eye.w).rg;
  vec2 ridge = (streak-0.5)*1.6;
  vec2 slope = crest(w+ridge,vec2(0.22,0.32),0.0034)
             + crest(w+ridge,vec2(0.61,0.26),0.0032)
             + crest(w+ridge,vec2(-0.49,1.74),0.0035)
             + crest(w+ridge,vec2(1.59,2.52),0.0040)
             + crest(w+ridge,vec2(4.62,-1.36),0.0042);
  slope += (texture(uVapour,wind*0.039-eye.w*vec2(0.0037,0.0061)).bg-0.5)*0.024;
  slope += ridge*0.0038;
  slope *= wave * (0.50+1.1*streak.g);
  vec3 n = normalize(vec3(slope.x,1.0,slope.y));
  vec3 ray = reflect(-v,n);
  // Project a direction from the reflected eye. Its translation
  // cancels out because both cameras use the same local origin.
  vec4 q = uGlass*vec4(ray,0.0);
  vec2 uv = q.xy/q.w*0.5+0.5;
  float offset = min(min(uv.x,1.0-uv.x),min(uv.y,1.0-uv.y));
  vec3 mirror = texture(uLake,uv).rgb / uScale;
  vec2 m = 1.0/vec2(textureSize(uLake,0));
  vec3 blur = 0.25*(texture(uLake,uv+m).rgb+texture(uLake,uv-m).rgb+
      texture(uLake,uv+m*vec2(-1,1)).rgb+texture(uLake,uv+m*vec2(1,-1)).rgb) / uScale;
  mirror = mix(mirror,blur,0.62*wave);
  mirror = mix(airCol(ray),mirror,smoothstep(0.002,0.024,offset));
  vec3 deep = vec3(0.038,0.081,0.128)*horizon.rgb;
  return mix(deep,mirror,fresnel(clamp(dot(v,n),0.0,1.0)));
}
`
  const wet = fs
    .replace('void main() {', waterShader + '\nvoid main() {')
    .replace(
      /  c = mix\(c, vec3\(0.02, 0.05, 0.09\).*?water\);/,
      `
  // The reflected scene includes fog over the entire light path.
  vec3 lake=toya(vP,v);
  c=mix(withFog(c,vP),lake,water);`,
    )
    .replace('finish(withFog(c, vP))', 'finish(c)')
  if (!wet.includes('vec3 lake=') || fs === reflection || vs.includes('14640000.0') || !fs.includes('step(0.99999'))
    throw Error('lake shader incomplete')
  r.add({ lake: [vs, wet], land: [vs, plain], other: [vs, reflection] })
  // Give the second camera room for ripples around the edges.
  const margin = 1.35
  if (!gl.getExtension('EXT_color_buffer_float') || second.scale !== 1 || r.film.scale !== 1)
    throw Error('Float colour required')
  // Take real points on the surveyed hills. The ray from the virtual
  // eye to each one crosses the lake at the pixel which reflects it.
  // Check both screen axes across the image, including a pitched lens.
  function registration(eye, ox, oz, view, other) {
    let matches = 0,
      maxPixels = 0
    for (let i = 0; i < v.length; i += 7) {
      const p = [v[i] - ox, v[i + 1] + map.base - 84, v[i + 2] - oz]
      if (p[1] < 5 || Math.abs(p[0]) > 12500 || Math.abs(p[2]) > 12500) continue
      const a = project(other, p)
      if (a[2] < 1 || Math.abs(a[0]) * margin > a[2] || Math.abs(a[1]) * margin > a[2]) continue
      const k = eye[1] / (eye[1] + p[1])
      const q = [eye[0] + (p[0] - eye[0]) * k, 0, eye[2] + (p[2] - eye[2]) * k]
      const b = project(view, q)
      const dx = ((b[0] / b[2] - (a[0] / a[2]) * margin) * w) / 2
      const dy = ((b[1] / b[2] + (a[1] / a[2]) * margin) * h) / 2
      maxPixels = Math.max(maxPixels, Math.hypot(dx, dy))
      matches++
    }
    if (matches < 10 || !(maxPixels < 0.02)) throw Error('Misaligned survey ' + matches + ' ' + maxPixels)
    return { matches, maxPixels }
  }
  function project(m, p) {
    return [0, 1, 3].map((i) => m[i + 12] + p.reduce((x, k, j) => x + m[i + j * 4] * k, 0))
  }
  function scan(buffer, y, rows = 1) {
    const pixels = new Float32Array(w * 4 * rows)
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, buffer.image)
    gl.readPixels(0, y, w, rows, gl.RGBA, gl.FLOAT, pixels)
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null)
    if (gl.getError() || gl.isContextLost() || !pixels.every(Number.isFinite)) throw Error('Missing water sample')
    return pixels
  }

  // With the wind off, predict a row of water from the second camera.
  // Independently interpolate linear colour and apply the Fresnel term.
  // The packed blue channel has five mantissa bits.
  function calm(tall) {
    const y = Math.floor(h * 0.315)
    const at = h / 2 - (y + 0.5 - h / 2) / margin - 0.5
    const fy = at - Math.floor(at)
    const mirror = scan(second, Math.floor(at), 2)
    const lake = scan(r.film, y)
    let error = 0,
      peak = 0,
      range = 0
    const deep = [0.038, 0.081, 0.128].map((x, i) => x * u[U.sky + 12 + i])
    for (let x = 0; x < w; x++) {
      const dx = (tall * (2 * x + 1 - w)) / h,
        dy = (tall * (2 * y + 1 - h)) / h
      const d = [0, 1, 2].map((k) => u[U.basis + 8 + k] + u[U.basis + k] * dx + u[U.basis + 4 + k] * dy)
      const c = -d[1] / Math.hypot(...d),
        eta = 1.333,
        t = Math.sqrt(1 - (1 - c * c) / (eta * eta))
      const reflect = (((c - eta * t) / (c + eta * t)) ** 2 + ((eta * c - t) / (eta * c + t)) ** 2) / 2
      const px = w / 2 + (x + 0.5 - w / 2) / margin - 0.5
      const fx = px - Math.floor(px)
      for (let i = 0; i < 3; i++) {
        const n = Math.floor(px) * 4 + i
        const texel = (j) => (1 - fx) * mirror[j] + fx * mirror[j + 4]
        const light = (1 - fy) * texel(n) + fy * texel(n + 4 * w)
        const want = deep[i] * (1 - reflect) + reflect * light
        const diff = Math.abs(lake[4 * x + i] - want) / Math.max(0.05, want)
        peak = Math.max(peak, diff)
        error += diff
        range = Math.max(range, Math.abs(want - deep[i]))
      }
    }
    const mean = error / (3 * w)
    if (!(peak < 0.04 && mean < 0.012 && range > 0.02)) throw Error('Wrong calm reflection ' + peak + ' ' + mean)
    return { peak, mean, pixels: w }
  }

  const base = u.slice()
  const bag = []
  const take = (scene) => {
    const s = r.aspect < 0.8 ? { ...scene, ...scene.portrait } : scene
    u.set(base)
    const ox = 32 * Math.round(s.x / 32),
      oz = 32 * Math.round(s.z / 32)
    u.set([ox, 84 - map.base, oz, 0], U.org)
    u[U.eye + 3] = s.time ?? 30
    // Keep both cameras on the same detailed grid.
    u.set([0, 1, 0, 1], U.hole)
    if (s.sky) u.set(s.sky, U.sky)
    if (s.fog != null) u[U.sky + 15] = s.fog
    const eye = [s.x - ox, s.up, s.z - oz],
      target = [s.tx - ox, s.y ?? 0, s.tz - oz]
    const below = mirror(eye, target, 0)
    const direction = unit(target.map((v, j) => v - eye[j]))
    const facing = unit(below.target.map((v, j) => v - below.eye[j]))
    let ref
    let calls = 0
    const draw = (name, origin, forward, out, tall) => {
      aim(g, U, origin, forward, tall, r.aspect)
      gl.bindBuffer(gl.UNIFORM_BUFFER, r.frameBuffer)
      gl.bufferSubData(gl.UNIFORM_BUFFER, 0, u, 0, U.lamp + 8)
      gl.activeTexture(gl.TEXTURE18)
      gl.bindTexture(gl.TEXTURE_2D, name === 'lake' ? second.texture : null)
      gl.bindFramebuffer(gl.FRAMEBUFFER, out.target)
      gl.viewport(0, 0, w, h)
      gl.depthMask(true)
      gl.enable(gl.DEPTH_TEST)
      gl.depthFunc(gl.LEQUAL)
      gl.disable(gl.CULL_FACE)
      gl.disable(gl.BLEND)
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
      gl.depthMask(false)
      gl.bindVertexArray(r.bare)
      r.use('hillSky')
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      gl.depthMask(true)
      const loc = r.use(name)
      if (name === 'lake') {
        gl.uniform1i(loc.uLake, 18)
        gl.uniformMatrix4fv(loc.uGlass, false, ref)
        gl.uniform1f(loc.wave, s.wave ?? 1)
      }
      gl.uniform2f(loc.uRange, 1, 56000)
      if (loc.uLand) gl.uniform4f(loc.uLand, -15360, -15360, 1 / 30720, 1 / 512)
      gl.bindVertexArray(model)
      gl.drawElements(gl.TRIANGLES, ix.length, gl.UNSIGNED_INT, 0)
      calls += 2
      if (name === 'other') {
        ref = u.slice(U.view, U.view + 16)
        out.resolve()
        out.release()
      } else r.present()
    }
    if (index) draw('other', below.eye, below.target, second, s.tall * margin)
    draw(index ? 'lake' : 'land', eye, target, r.film, s.tall)
    const mark = [...u.slice(U.view, U.view + 16), ...u.slice(U.eye, U.eye + 20), ...u.slice(U.org, U.org + 3)]
    if (!mark.every(Number.isFinite)) throw Error('bad camera')
    if (facing.some((v, j) => Math.abs(v - (j === 1 ? -1 : 1) * direction[j]) > 1e-8))
      throw Error('Mismatched reflection angle')
    const image = canvas.toDataURL('image/png').split(',')[1]
    const floor = [target[0], 0, target[2]]
    const hit = project(mark, floor)
    const same = index ? project(ref, floor) : null
    const proof = index ? registration(eye, ox, oz, mark, ref) : null
    const still = index && s.wave === 0 ? calm(s.tall) : null
    const signal = (row) => scan(r.film, Math.floor(h * row)).reduce((a, b, i) => a + (i % 4 === 3 ? 0 : b), 0)
    const above = signal(0.79),
      water = signal(0.32)
    bag.push({
      id: s.id,
      mark,
      costs: [],
      image,
      details: [calls + 1, (ix.length / 3 + 1) * (index + 1) + 1, 0],
      survey: count,
      proof,
      still,
      above,
      water,
      hit,
      same,
      eye,
      target,
    })
  }
  for (const s of scenes) take(s)
  return { driver, w, h, bag }
}
