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
      // The first pass lets every tree through. The second restores the actual view.
      // Only the camera and the count change between passes. The forest stays on the GPU.
      const source = device.createBuffer({ size: input.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST })
      const camera = input.slice(0, 24)
      input.fill(0, 0, 16)
      for (let i = 3; i < 16; i += 4) input[i] = 1
      device.queue.writeBuffer(source, 0, input)
      const flags = device.createBuffer({ size: expected.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC })
      const usage = GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC |
        GPUBufferUsage.INDIRECT | GPUBufferUsage.VERTEX
      // drawIndirect takes vertex count, instance count, first vertex and first instance.
      // The compact list of tree indices follows the command in the same buffer.
      const list = device.createBuffer({ size: 16 + n * 4, usage })
      device.queue.writeBuffer(list, 0, new Uint32Array([1, 0, 0, 0]))
      const group = device.createBindGroup({
        layout: pipeline.getBindGroupLayout(0),
        entries: [source, flags, list].map((buffer, binding) => ({ binding, resource: { buffer } })),
      })

      // Give each tree one pixel of its own. This checks which indices reached the draw,
      // regardless of the order in which the workgroups finished.
      const draw = await device.createRenderPipelineAsync({
        layout: 'auto',
        vertex: {
          module, entryPoint: 'mark',
          buffers: [{ arrayStride: 4, stepMode: 'instance', attributes: [{ shaderLocation: 0, format: 'uint32', offset: 0 }] }],
        },
        fragment: { module, entryPoint: 'ink', targets: [{ format: 'r32uint' }] },
        primitive: { topology: 'point-list' },
      })
      const size = [64, 64]
      const target = device.createTexture({
        size, format: 'r32uint', usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
      })
      const pixels = size[0] * size[1]
      const words = 1 + count + pixels
      const read = device.createBuffer({ size: 2 * words * 4, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST })
      for (const frame of [0, 1]) {
        if (frame) device.queue.writeBuffer(source, 0, camera)
        const encoder = device.createCommandEncoder()
        encoder.clearBuffer(list, 4, 4)
        const pass = encoder.beginComputePass()
        pass.setPipeline(pipeline)
        pass.setBindGroup(0, group)
        pass.dispatchWorkgroups(Math.ceil(count / 64))
        pass.end()
        const image = encoder.beginRenderPass({
          colorAttachments: [{ view: target.createView(), loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 0] }],
        })
        image.setPipeline(draw)
        image.setVertexBuffer(0, list, 16)
        image.drawIndirect(list, 0)
        image.end()

        // Only the test takes these copies. Both draws finish before the CPU reads any results.
        const offset = frame * words * 4
        encoder.copyBufferToBuffer(list, 4, read, offset, 4)
        encoder.copyBufferToBuffer(flags, 0, read, offset + 4, expected.byteLength)
        encoder.copyTextureToBuffer({ texture: target },
          { buffer: read, offset: offset + 4 + expected.byteLength, bytesPerRow: size[0] * 4 }, size)
        device.queue.submit([encoder.finish()])
      }
      const error = await device.popErrorScope()
      if (error) throw new Error(error.message)
      await read.mapAsync(GPUMapMode.READ)
      const out = new Uint32Array(read.getMappedRange())
      const seen = expected.subarray(0, n).reduce((a, b) => a + b, 0)
      if (!seen || seen === n) throw new Error('Need trees both inside and outside the view')
      for (const frame of [0, 1]) {
        const at = frame * words
        if (out[at] !== (frame ? seen : n)) throw new Error('Incorrect indirect instance count')
        for (let i = 0; i < count; i++) {
          const want = !frame && i < n ? 1 : expected[i]
          if (out[at + 1 + i] !== want) throw new Error('WebGPU visibility differs at sample ' + i)
        }
        for (let i = 0; i < pixels; i++) {
          const want = i >= n ? 0 : frame ? expected[i] : 1
          if (out[at + 1 + count + i] !== want) throw new Error('Wrong tree in the indirect draw at ' + i)
        }
      }
      read.unmap()
      return { trees: n, seen, particles: count - n, indirect: [n, seen], drawing: webgl() }
    } finally {
      device.destroy()
    }
  })
}
