// The sky, the mountain and the snow in the air all share the same
// exposure. Keep their light until the last sample has been added.
export class Exposure {
  readonly target: WebGLFramebuffer
  readonly image: WebGLFramebuffer
  readonly depth: WebGLRenderbuffer
  readonly format: number
  readonly samples: number
  readonly scale: number
  private readonly colour: WebGLRenderbuffer
  private texture: WebGLTexture | null = null
  private w = 0
  private h = 0
  private readonly discard: number[]

  constructor(private readonly gl: WebGL2RenderingContext) {
    // Match the usual four samples per pixel. The packed float buffer
    // needs no alpha channel. Blend factors use the incoming alpha only.
    const options = [gl.SRGB8_ALPHA8] as number[]
    if (gl.getExtension('EXT_color_buffer_float')) options.unshift(gl.R11F_G11F_B10F, gl.RGBA16F)
    else if (gl.getExtension('EXT_color_buffer_half_float')) options.unshift(gl.RGBA16F)
    const counts = (format: number) => gl.getInternalformatParameter(gl.RENDERBUFFER, format, gl.SAMPLES) as Int32Array
    const depths = counts(gl.DEPTH_COMPONENT24)
    let samples = 0,
      format: number = gl.SRGB8_ALPHA8
    for (const f of options) {
      for (const n of counts(f)) {
        if (n <= 4 && n > samples && depths.includes(n)) {
          samples = n
          format = f
        }
      }
      if (samples === 4) break
    }
    this.format = format
    this.samples = samples
    // Without a float target the hardware encodes sRGB on write and
    // decodes it for blending and sampling. Keep two stops for highlights.
    this.scale = format === gl.SRGB8_ALPHA8 ? 0.25 : 1
    this.target = gl.createFramebuffer()
    this.image = gl.createFramebuffer()
    this.colour = gl.createRenderbuffer()
    this.depth = gl.createRenderbuffer()
    this.discard = [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]
  }

  resize(w: number, h: number) {
    if (this.w === w && this.h === h) return
    const { gl, samples, format } = this
    const attach = (where: number, type: number, buffer: WebGLRenderbuffer) => {
      gl.bindRenderbuffer(gl.RENDERBUFFER, buffer)
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, type, w, h)
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, where, gl.RENDERBUFFER, buffer)
    }
    const check = () => {
      if (!gl.isContextLost() && gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
        throw new Error('The browser could not draw this size of picture.')
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.target)
    attach(gl.COLOR_ATTACHMENT0, format, this.colour)
    attach(gl.DEPTH_ATTACHMENT, gl.DEPTH_COMPONENT24, this.depth)
    gl.bindRenderbuffer(gl.RENDERBUFFER, null)
    check()

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.image)
    gl.activeTexture(gl.TEXTURE11)
    gl.deleteTexture(this.texture)
    this.texture = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, this.texture)
    gl.texStorage2D(gl.TEXTURE_2D, 1, format, w, h)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.texture, 0)
    check()
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    this.w = w
    this.h = h
  }

  resolve() {
    const { gl, w, h } = this
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.image)
    gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST)
  }

  release() {
    const { gl } = this
    gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, this.discard)
  }
}
