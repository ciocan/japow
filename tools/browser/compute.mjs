// Compare WebGPU with Blood in a development page. Read back once for this check only.
async (page) => {
  const origin = 'http://localhost:' + (globalThis.JAPOW_PORT ?? 4173)
  const client = await fetch(origin + '/@vite/client')
  if (!client.ok || !client.headers.get('content-type')?.includes('javascript')) throw new Error('Use bun dev.')
  await page.goto(origin + '/rusutsu')
  await page.waitForSelector('#app[data-screen=above]', { timeout: 40000 })
  await page.click('#drop')
  await page.waitForFunction(() => window.japow.game.hud.speed > 1)
  return page.evaluate(async () => {
    const { renderer, game, U } = window.japow
    const webgl = () => {
      if (renderer.gl.getError() || renderer.gl.isContextLost()) throw new Error('WebGL failed')
      return 'WebGL2'
    }
    const adapter = await navigator.gpu?.requestAdapter()
    if (!adapter) return { compute: 'no adapter', drawing: webgl() }
    const device = await adapter.requestDevice()
    try {
      device.pushErrorScope('validation')
      const module = device.createShaderModule({ code: await (await fetch('/tools/browser/cull.wgsl')).text() })
      const pipeline = await device.createComputePipelineAsync({ layout: 'auto', compute: { module, entryPoint: 'cull' } })

      // Snapshot the camera and a sample of the actual forest before the next animation callback.
      const scene = renderer.hill.scenery, f = game.uni, trees = scene.wood
      scene.look(f)
      const n = Math.min(4096, trees.length / 8), count = n + 1100
      const input = new Float32Array(24 + count * 8), expected = new Uint32Array(count)
      for (let i = 0; i < 4; i++) {
        for (let j = 0; j < 4; j++) {
          const at = U.view + j * 4
          input[i * 4 + j] = f[at + 3] + (i % 2 ? -1 : 1) * f[at + (i >> 1)]
        }
      }
      input.set(f.subarray(U.eye, U.eye + 3), 16)
      input.set(f.subarray(U.basis + 8, U.basis + 11), 20)
      for (let i = 0; i < n; i++) {
        const a = 8 * Math.floor(i * (trees.length / 8) / n), o = 24 + i * 8, scale = trees[a + 3]
        input[o] = trees[a] - f[U.org]
        input[o + 1] = trees[a + 1] + 4.5 * scale - f[U.org + 1]
        input[o + 2] = trees[a + 2] - f[U.org + 2]
        input[o + 3] = 5.75 * scale + 0.1
        input[o + 5] = -1
        expected[i] = scene.e.jp_seen(scene.scene, input[o], input[o + 1], input[o + 2], input[o + 3])
      }
      // Known positions on either side of the eye, including expired and expiring bursts.
      for (let i = n; i < count; i++) {
        const o = 24 + i * 8, distance = (i % 9) - 4
        for (let j = 0; j < 3; j++) input[o + j] = input[16 + j] + input[20 + j] * distance
        const age = (i % 16) / 16
        input.set([age, 0.75, 0.0625], o + 4)
        expected[i] = Number(distance > 0 && age + 0.0625 < 0.75)
      }
      const size = expected.byteLength
      const source = device.createBuffer({ size: input.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST })
      device.queue.writeBuffer(source, 0, input)
      const output = device.createBuffer({ size, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC })
      const read = device.createBuffer({ size, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST })
      const group = device.createBindGroup({
        layout: pipeline.getBindGroupLayout(0),
        entries: [source, output].map((buffer, binding) => ({ binding, resource: { buffer } })),
      })
      const encoder = device.createCommandEncoder()
      const pass = encoder.beginComputePass()
      pass.setPipeline(pipeline)
      pass.setBindGroup(0, group)
      pass.dispatchWorkgroups(Math.ceil(count / 64))
      pass.end()
      encoder.copyBufferToBuffer(output, 0, read, 0, size)
      device.queue.submit([encoder.finish()])
      const error = await device.popErrorScope()
      if (error) throw new Error(error.message)
      await read.mapAsync(GPUMapMode.READ)
      const out = new Uint32Array(read.getMappedRange())
      const different = out.findIndex((value, i) => value !== expected[i])
      if (different >= 0) throw new Error('WebGPU visibility differs at sample ' + different)
      const seen = out.slice(0, n).reduce((a, b) => a + b, 0)
      if (!seen || seen === n) throw new Error('Need trees both inside and outside the view')
      read.unmap()
      return { trees: n, seen, particles: count - n, drawing: webgl() }
    } finally {
      device.destroy()
    }
  })
}
