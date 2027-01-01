// What `ferritin.web` needs of a browser. All else is Blood.

// By the numbers that `ferritin.web` gives them. The first three can be drawn on.
const FORMATS = ['bgra8unorm', 'bgra8unorm-srgb', 'rgba16float', 'r8unorm', 'rg8unorm'], DEPTH = 'depth32float'
const blend = (srcFactor, dstFactor, one, rest) => ({ color: { srcFactor, dstFactor }, alpha: { srcFactor: one, dstFactor: rest } })
const MIXES = [undefined, blend('src-alpha', 'one-minus-src-alpha', 'one', 'one-minus-src-alpha'),
    blend('one', 'one-minus-src-alpha', 'one', 'one-minus-src-alpha'), blend('src-alpha', 'one', 'zero', 'one')]
// The numbers of `set_floats` have a place of their own for each draw. WebGPU wants those 256 bytes apart.
const PLACE = 256, PLACES = 256
const KEYS = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map(c => 'Key' + c)
    .concat(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Enter', 'Escape'])
// Draws a texture half as large, which WebGPU can't do by itself.
const HALVE = `@group(0) @binding(0) var whole: texture_2d<f32>;
@group(0) @binding(1) var smooth_one: sampler;
struct Corner { @builtin(position) at: vec4f, @location(0) place: vec2f }
@vertex fn corner(@builtin(vertex_index) i: u32) -> Corner {
    let place = vec2f(f32(i & 1), f32(i >> 1)) * 2;
    return Corner(vec4f(place.x * 2 - 1, 1 - place.y * 2, 0, 1), place);
}
@fragment fn halve(in: Corner) -> @location(0) vec4f { return textureSampleLevel(whole, smooth_one, in.place, 0); }`

// Runs the function `name` of the program at `url`, which draws on `canvas`. `say` takes its lines of text.
export async function run(url, name, canvas, say = console.log) {
    if (!WebAssembly.Suspending) throw new Error("This browser can't halt WebAssembly. Chrome 137, Firefox 153 and Safari 27 can.")
    let memory, chip, device, layout, nothing, samplers, context, deep, sheet, trouble = ''
    // What the program has made, by number. 0 and 1 say something else.
    const all = [null, null], free = []
    const keep = one => { const i = free.pop() ?? all.length; all[i] = one; return i }
    const drop = i => { const one = all[i]; all[i] = null; free.push(i); return one }
    // What is closed while a frame has begun goes after it, as that may still draw with it.
    let open = 0, gone = []
    const sweep = () => { if (!open) { for (const one of gone) one.destroy(); gone = [] } }

    const bytes = (at, n) => new Uint8Array(memory.buffer, at >>> 0, n >>> 0)
    const floats = (at, n) => new Float32Array(memory.buffer, at >>> 0, n >>> 0)
    const text = (at, n) => new TextDecoder().decode(bytes(at, n))
    const give = (what, at, n) => new TextEncoder().encodeInto(what, bytes(at, n)).written
    const wrong = what => { trouble ||= what; return 0 }
    const write = (one, at, from) => device.queue.writeBuffer(all[one], at >>> 0, from)
    const put = size => (one, x, y, w, h, row, at, n) =>
        device.queue.writeTexture({ texture: all[one].one, origin: [x, y] }, bytes(at, n * size), { bytesPerRow: row }, [w, h])

    // Each frame fills places of its own, and they go to the chip right before it does.
    const places = [], spare = []
    const begin = (view, sheet, r, g, b, a) => {
        const coder = device.createCommandEncoder()
        const pass = coder.beginRenderPass({
            colorAttachments: [{ view, loadOp: 'clear', storeOp: 'store', clearValue: { r, g, b, a } }],
            depthStencilAttachment: sheet && { view: sheet.createView(), depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'discard' },
        })
        open++
        return keep({ coder, pass, buffers: Array(4).fill(nothing.buffer), textures: Array(8).fill(nothing.view), here: [], used: 0, last: null, changed: true })
    }
    const ready = f => {
        // A draw without numbers of its own has those of the one before.
        if (f.last || !f.used) {
            const i = f.used++, part = Math.floor(i / PLACES), at = i % PLACES * PLACE / 4
            places[part] ??= device.createBuffer({ size: PLACES * PLACE, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST })
            f.here[part] ??= spare.pop() ?? new Float32Array(PLACES * PLACE / 4)
            f.here[part].fill(0, at, at + PLACE / 4)
            f.here[part].set(f.last ?? [], at)
            f.last = null
            f.changed ||= i % PLACES == 0
        }
        if (f.changed) {
            const entries = f.buffers.map((buffer, binding) => ({ binding, resource: { buffer } }))
            entries.push({ binding: 4, resource: { buffer: places[Math.floor((f.used - 1) / PLACES)], size: 128 } })
            f.textures.forEach((resource, i) => entries.push({ binding: 8 + i, resource }))
            f.group = device.createBindGroup({ layout: layout.one, entries: entries.concat(samplers) })
            f.changed = false
        }
        f.pass.setBindGroup(0, f.group, [(f.used - 1) % PLACES * PLACE])
        return f.pass
    }

    const halves = {}
    const halve = format => {
        const module = device.createShaderModule({ code: HALVE })
        return device.createRenderPipeline({ layout: 'auto', vertex: { module }, fragment: { module, targets: [{ format }] } })
    }
    const size = () => {
        const [w, h] = [canvas.clientWidth, canvas.clientHeight].map(n => Math.round(n * devicePixelRatio))
        if (canvas.width != w) canvas.width = w
        if (canvas.height != h) canvas.height = h
    }

    // What was done with the keys and the mouse.
    const events = [], held = new Set()
    const listen = () => {
        const at = e => [e.offsetX * canvas.width / canvas.clientWidth, e.offsetY * canvas.height / canvas.clientHeight]
        const button = down => e => {
            if (e.button > 2) return
            if (down) canvas.setPointerCapture(e.pointerId)
            events.push([2, e.button, down, ...at(e)])
        }
        const key = down => e => {
            const k = KEYS.indexOf(e.code)
            if (k < 0 || (down && (e.ctrlKey || e.metaKey || e.altKey))) return
            e.preventDefault()
            down ? held.add(k) : held.delete(k)
            events.push([1, k, down, e.repeat])
        }
        canvas.tabIndex = 0
        canvas.style.touchAction = 'none'
        canvas.onpointerdown = button(true)
        canvas.onpointerup = canvas.onpointercancel = button(false)
        canvas.onpointermove = e => events.push([3, ...at(e)])
        canvas.oncontextmenu = e => e.preventDefault()
        canvas.addEventListener('wheel', e => {
            e.preventDefault()
            // By pixels, or by lines: one step is a hundred or three of them.
            const step = e.deltaMode ? 3 : 100
            events.push([4, -e.deltaX / step, -e.deltaY / step])
        }, { passive: false })
        canvas.onkeydown = key(true)
        canvas.onkeyup = key(false)
        canvas.onblur = () => { for (const k of held) events.push([1, k, false, false]); held.clear() }
        canvas.focus()
    }

    const page = {
        async open() {
            chip = await navigator.gpu?.requestAdapter()
            if (!chip) return wrong('this browser has no WebGPU, or no graphics chip for it')
            const maxTextureDimension2D = Math.min(chip.limits.maxTextureDimension2D, 16384)
            try { device = await chip.requestDevice({ requiredLimits: { maxTextureDimension2D } }) } catch (e) { return wrong(e.message) }
            device.onuncapturederror = e => wrong(e.error.message)
            device.lost.then(e => { if (e.reason != 'destroyed') wrong('the graphics chip is gone: ' + e.message) })

            // A program can close its device and open another, but not have two.
            places.length = 0
            for (const format in halves) delete halves[format]
            sheet = undefined

            // Where `ferritin.shading.wgsl` has everything.
            const visibility = GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT
            const entries = [0, 1, 2, 3].map(binding => ({ binding, visibility, buffer: { type: 'read-only-storage' } }))
            entries.push({ binding: 4, visibility, buffer: { type: 'uniform', hasDynamicOffset: true, minBindingSize: 128 } })
            for (let i = 0; i < 8; i++) entries.push({ binding: 8 + i, visibility, texture: {} })
            for (let i = 0; i < 4; i++) entries.push({ binding: 16 + i, visibility, sampler: {} })
            const one = device.createBindGroupLayout({ entries })
            layout = { one, all: device.createPipelineLayout({ bindGroupLayouts: [one] }) }
            samplers = [0, 1, 2, 3].map(i => {
                const filter = i % 2 ? 'linear' : 'nearest', address = i > 1 ? 'repeat' : 'clamp-to-edge'
                return { binding: 16 + i, resource: device.createSampler({ minFilter: filter, magFilter: filter, mipmapFilter: filter, addressModeU: address, addressModeV: address }) }
            })
            nothing = {
                buffer: device.createBuffer({ size: 256, usage: GPUBufferUsage.STORAGE }),
                view: device.createTexture({ size: [1, 1], format: FORMATS[0], usage: GPUTextureUsage.TEXTURE_BINDING }).createView(),
            }
            return keep(device)
        },
        most_pixels: () => device.limits.maxTextureDimension2D,
        name: (at, n) => give(chip.info.description || [chip.info.vendor, chip.info.architecture].join(' ').trim() || 'a graphics chip', at, n),
        trouble(at, n) { const what = trouble; trouble = ''; return give(what, at, n) },
        say: (at, n) => say(text(at, n)),
        now: () => performance.now(),
        close(i) {
            const one = drop(i)
            for (const part of [one.one, one.deep, one]) if (part?.destroy) gone.push(part)
            sweep()
        },

        async shaders(at, n) {
            const code = text(at, n), module = device.createShaderModule({ code })
            const bad = (await module.getCompilationInfo()).messages.find(m => m.type == 'error')
            if (bad) { trouble = ''; return wrong(`the browser refuses line ${bad.lineNum} of the shaders: ${bad.message}`) }
            return keep({ module, code })
        },
        async pipeline(shaders, v, vn, f, fn, format, mix, depth) {
            const { module, code } = all[shaders]
            const find = (stage, name) => code.includes(`@${stage} fn main_${name}(`) ? { module, entryPoint: 'main_' + name } : wrong(`there is no ${stage} shader called ${name}`)
            const vertex = find('vertex', text(v, vn)), fragment = find('fragment', text(f, fn))
            if (!vertex || !fragment) return 0
            // What the shader gives stands right before it.
            if (!depth && code.slice(0, code.indexOf(`@fragment fn ${fragment.entryPoint}(`)).trimEnd().split('\n').pop().includes('@builtin(frag_depth)')) {
                return wrong(`${text(f, fn)} says how far its pixels are, which takes a pipeline with depth`)
            }
            fragment.targets = [{ format: FORMATS[format], blend: MIXES[mix] }]
            const depthStencil = depth ? { format: DEPTH, depthCompare: depth & 2 ? 'less' : 'always', depthWriteEnabled: !!(depth & 4) } : undefined
            try { return keep(await device.createRenderPipelineAsync({ layout: layout.all, vertex, fragment, depthStencil })) } catch (e) { return wrong(e.message) }
        },

        buffer: size => keep(device.createBuffer({ size: size >>> 0, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST })),
        write: (one, to, at, n) => write(one, to, bytes(at, n)),
        write_floats: (one, to, at, n) => write(one, to, floats(at, n)),
        write_words: (one, to, at, n) => write(one, to, new Uint32Array(memory.buffer, at >>> 0, n >>> 0)),

        texture(w, h, kind, depth, smaller, read) {
            const format = FORMATS[kind], { TEXTURE_BINDING, COPY_DST, COPY_SRC, RENDER_ATTACHMENT } = GPUTextureUsage
            const usage = TEXTURE_BINDING | COPY_DST | (kind < 3 || smaller ? RENDER_ATTACHMENT : 0) | (read ? COPY_SRC : 0)
            const mipLevelCount = smaller ? 32 - Math.clz32(Math.max(w, h)) : 1
            const one = device.createTexture({ size: [w, h], format, usage, mipLevelCount })
            return keep({ one, view: one.createView(), deep: depth ? device.createTexture({ size: [w, h], format: DEPTH, usage: RENDER_ATTACHMENT }) : undefined })
        },
        put_bytes: put(1),
        put_shorts: put(2),
        put_samples: put(2),
        put_colors: put(4),
        fill_smaller(i) {
            const { one } = all[i], pipeline = halves[one.format] ??= halve(one.format), coder = device.createCommandEncoder()
            const level = baseMipLevel => one.createView({ baseMipLevel, mipLevelCount: 1 })
            for (let k = 1; k < one.mipLevelCount; k++) {
                const pass = coder.beginRenderPass({ colorAttachments: [{ view: level(k), loadOp: 'clear', storeOp: 'store' }] })
                pass.setPipeline(pipeline)
                pass.setBindGroup(0, device.createBindGroup({
                    layout: pipeline.getBindGroupLayout(0),
                    entries: [{ binding: 0, resource: level(k - 1) }, { binding: 1, resource: samplers[1].resource }],
                }))
                pass.draw(3)
                pass.end()
            }
            device.queue.submit([coder.finish()])
            return trouble ? 0 : 1
        },
        async read(i, at, n) {
            const { one } = all[i], wide = one.width * 4, bytesPerRow = Math.ceil(wide / 256) * 256
            const buffer = device.createBuffer({ size: bytesPerRow * one.height, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ })
            const coder = device.createCommandEncoder()
            coder.copyTextureToBuffer({ texture: one }, { buffer, bytesPerRow }, [one.width, one.height])
            device.queue.submit([coder.finish()])
            try { await buffer.mapAsync(GPUMapMode.READ) } catch (e) { wrong(e.message); return }
            const from = new Uint8Array(buffer.getMappedRange()), to = bytes(at, n)
            for (let y = 0; y < one.height; y++) to.set(from.subarray(y * bytesPerRow, y * bytesPerRow + wide), y * wide)
            buffer.destroy()
        },

        window(at, n, w, h, depth) {
            context = canvas.getContext('webgpu')
            if (!context) return wrong('the page has no picture for WebGPU')
            context.configure({ device, format: FORMATS[0], alphaMode: 'opaque' })
            deep = depth
            document.title = text(at, n)
            canvas.style.width = `min(${w}px, 100%)`
            canvas.style.aspectRatio = `${w} / ${h}`
            size()
            listen()
            return 1
        },
        width: () => canvas.width,
        height: () => canvas.height,

        async begin(r, g, b, a) {
            await new Promise(requestAnimationFrame)
            if (trouble) return 0
            size()
            const { width, height } = canvas
            if (!width || !height) return 1
            if (deep && (sheet?.width != width || sheet?.height != height)) {
                sheet?.destroy()
                sheet = device.createTexture({ size: [width, height], format: DEPTH, usage: GPUTextureUsage.RENDER_ATTACHMENT })
            }
            return begin(context.getCurrentTexture().createView(), sheet, r, g, b, a)
        },
        begin_on: (i, r, g, b, a) => trouble ? 0 : begin(all[i].one.createView({ mipLevelCount: 1 }), all[i].deep, r, g, b, a),
        use_pipeline: (f, one) => all[f].pass.setPipeline(all[one]),
        // A copy, as the program goes on with its memory.
        set_floats(f, at, n) { all[f].last = floats(at, n).slice() },
        set_buffer(f, index, one) { all[f].buffers[index] = all[one]; all[f].changed = true },
        set_texture(f, index, one) { all[f].textures[index] = all[one].view; all[f].changed = true },
        draw: (f, first, count, copies) => ready(all[f]).draw(count, copies, first),
        draw_indexed(f, indices, first, count, copies) {
            const pass = ready(all[f])
            pass.setIndexBuffer(all[indices], 'uint32')
            pass.drawIndexed(count, copies, first)
        },
        finish(i) {
            const f = drop(i)
            f.pass.end()
            f.here.forEach((here, part) => {
                device.queue.writeBuffer(places[part], 0, here, 0, Math.min(f.used - part * PLACES, PLACES) * PLACE / 4)
                spare.push(here)
            })
            device.queue.submit([f.coder.finish()])
            open--
            sweep()
            return trouble ? 0 : 1
        },
        event(at, n) {
            const next = events.shift()
            if (!next) return 0
            floats(at, n).set(next.slice(1).map(Number))
            return next[0]
        },
    }
    const env = {}
    for (const [name, what] of Object.entries(page)) env['ferritin_web_' + name] = what.constructor.name == 'AsyncFunction' ? new WebAssembly.Suspending(what) : what
    const file = await fetch(url)
    if (!file.ok) throw new Error(`${url} can't be loaded: the server says ${file.status}`)
    const { instance } = await WebAssembly.instantiateStreaming(file, { env })
    memory = instance.exports.memory
    instance.exports.__wasm_call_ctors?.()
    try { return await WebAssembly.promising(instance.exports[name])() } catch (e) {
        throw e instanceof WebAssembly.RuntimeError ? new Error(`The program broke a rule and was stopped (${e.message}).`) : e
    }
}
