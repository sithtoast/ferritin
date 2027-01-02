// What Ferritin needs of a browser. All else is Blood, in `src/web.blood`.

// By the numbers that `src/web.blood` gives them. The first three can be drawn on.
const FORMATS = ['bgra8unorm', 'bgra8unorm-srgb', 'rgba16float', 'r8unorm', 'rg8unorm'], DEPTH = 'depth32float'
// How many places of each pixel are looked at for smooth edges. WebGPU has no other number, besides 1.
const SAMPLES = 4
const blend = (srcFactor, dstFactor, one, rest) => ({ color: { srcFactor, dstFactor }, alpha: { srcFactor: one, dstFactor: rest } })
const MIXES = [undefined, blend('src-alpha', 'one-minus-src-alpha', 'one', 'one-minus-src-alpha'),
    blend('one', 'one-minus-src-alpha', 'one', 'one-minus-src-alpha'), blend('src-alpha', 'one', 'zero', 'one')]
// The numbers of `set_floats` have a place of their own for each draw, and for each run of a kernel. WebGPU wants those 256 bytes apart.
const PLACE = 256, PLACES = 256
// Where a kernel finds how many times it should run, and how many are in a row, or how wide and high that is: behind the 28 numbers of `Work.set_floats`.
const RUNS = 28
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
    let memory, chip, device, layout, nothing, samplers, context, deep, smooth, sheet, many, trouble = ''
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
    // Each pipeline has a copy of its shaders. Safari 27 makes them longer for each that it makes of the same one, until it can't compile them.
    const fresh = code => device.createShaderModule({ code })
    const write = (one, at, from) => device.queue.writeBuffer(all[one], at >>> 0, from)
    const put = size => (one, x, y, w, h, row, at, n) =>
        device.queue.writeTexture({ texture: all[one].one, origin: [x, y] }, bytes(at, n * size), { bytesPerRow: row }, [w, h])

    // Each frame fills places of its own, and they go to the chip right before it does.
    const places = [], spare = []
    // With `many`, it draws on that, and `view` gets the averages at the end.
    const begin = (view, sheet, many, r, g, b, a) => {
        const coder = device.createCommandEncoder()
        const pass = coder.beginRenderPass({
            colorAttachments: [{ ...many ? { view: many.createView(), resolveTarget: view, storeOp: 'discard' } : { view, storeOp: 'store' }, loadOp: 'clear', clearValue: { r, g, b, a } }],
            depthStencilAttachment: sheet && { view: sheet.createView(), depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'discard' },
        })
        return started(coder, pass, layout.one)
    }
    // A frame, or work, which is handed things in the same way.
    const started = (coder, pass, layout) => {
        open++
        return keep({ coder, pass, layout, takes: 0xff0f, buffers: Array(4).fill(nothing.buffer), textures: Array(8).fill(nothing), here: [], used: 0, last: null, changed: true })
    }
    // Where `ferritin.shading.wgsl` has everything, for shaders of these stages. `takes` says what a kernel writes to: a bit for each buffer from 4 on,
    // and for each of the first four textures from 16 on.
    const paints = (takes, i) => takes >> 16 & 15 & 1 << i
    const places_for = (visibility, takes = 0) => {
        const entries = [0, 1, 2, 3].map(binding => ({ binding, visibility, buffer: { type: takes >> 4 + binding & 1 ? 'storage' : 'read-only-storage' } }))
        entries.push({ binding: 4, visibility, buffer: { type: 'uniform', hasDynamicOffset: true, minBindingSize: 128 } })
        for (let i = 0; i < 8; i++) entries.push({ binding: 8 + i, visibility, ...paints(takes, i) ? { storageTexture: { format: 'rgba16float' } } : { texture: {} } })
        for (let i = 0; i < 4; i++) entries.push({ binding: 16 + i, visibility, sampler: {} })
        const one = device.createBindGroupLayout({ entries })
        return { one, all: device.createPipelineLayout({ bindGroupLayouts: [one] }) }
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
            // A kernel isn't given what it doesn't take, as it may be another one that it writes to.
            const entries = f.buffers.map((buffer, binding) => ({ binding, resource: { buffer: f.takes >> binding & 1 ? buffer : nothing.buffer } }))
            entries.push({ binding: 4, resource: { buffer: places[Math.floor((f.used - 1) / PLACES)], size: 128 } })
            f.textures.forEach(({ view, whole }, i) => entries.push({ binding: 8 + i, resource: paints(f.takes, i) ? whole : f.takes >> 8 + i & 1 ? view : nothing.view }))
            f.group = device.createBindGroup({ layout: f.layout, entries: entries.concat(samplers) })
            f.changed = false
        }
        f.pass.setBindGroup(0, f.group, [(f.used - 1) % PLACES * PLACE])
        return f.pass
    }

    // What's only there while the chip draws, `w` by `h` pixels: how far away they are, or several colours for each.
    const scratch = (w, h, format, smooth) => device.createTexture({ size: [w, h], format, sampleCount: smooth ? SAMPLES : 1, usage: GPUTextureUsage.RENDER_ATTACHMENT })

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

    // What was done with the keys and the mouse, by the numbers that `note_heard` has for it.
    const events = []
    let hearing, lock = false, refused = false
    const locked = () => document.pointerLockElement == canvas
    // A browser only locks the mouse after a key or a click, and lets go of it with escape. A click then locks it again.
    const take = () => {
        refused = false
        if (lock && !locked()) canvas.requestPointerLock()?.catch?.(() => { refused = true })
    }
    // Safari only does so while it handles the key or the click, or in a timer from there, and the program hears of those later.
    const take_soon = () => { for (const time of [40, 120, 400]) setTimeout(() => { if (refused) take() }, time) }
    const listen = () => {
        hearing = new AbortController()
        const on = (name, hear) => canvas.addEventListener(name, hear, { signal: hearing.signal, passive: false })
        const wide = () => canvas.width / canvas.clientWidth, high = () => canvas.height / canvas.clientHeight
        const at = e => [e.offsetX * wide(), e.offsetY * high()]
        const button = down => e => {
            if (e.button > 2) return
            if (down) { take(); if (!locked()) canvas.setPointerCapture(e.pointerId) }
            events.push([3, e.button, down, ...at(e)])
            if (down) take_soon()
        }
        const key = down => e => {
            // With these held, a key is for the browser.
            const its = e.ctrlKey || e.metaKey, own = /^(Control|Meta)/.test(e.code)
            if (down && its && !own) return
            if (!its && !/^(F\d+|Tab)$/.test(e.code)) e.preventDefault()
            events.push([1, e.code, down, e.repeat])
            if (down) take_soon()
            if (down && !its && [...e.key].length == 1) events.push([2, e.key])
        }
        canvas.tabIndex = 0
        canvas.style.touchAction = 'none'
        on('pointerdown', button(true))
        on('pointerup', button(false))
        on('pointercancel', button(false))
        on('pointermove', e => events.push(locked() ? [5, e.movementX * wide(), e.movementY * high()] : [4, ...at(e)]))
        on('contextmenu', e => e.preventDefault())
        on('wheel', e => {
            e.preventDefault()
            // By pixels, or by lines: one step is a hundred or three of them.
            const step = e.deltaMode ? 3 : 100
            events.push([6, -e.deltaX / step, -e.deltaY / step])
        })
        on('keydown', key(true))
        on('keyup', key(false))
        on('blur', () => events.push([7]))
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
            sheet = many = undefined

            layout = places_for(GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT)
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
            for (const part of [one.one, one.deep, one.many, one]) if (part?.destroy) gone.push(part)
            sweep()
        },

        async shaders(at, n) {
            const code = text(at, n), bad = (await fresh(code).getCompilationInfo()).messages.find(m => m.type == 'error')
            if (bad) { trouble = ''; return wrong(`the browser refuses line ${bad.lineNum} of the shaders: ${bad.message}`) }
            return keep({ code })
        },
        async pipeline(shaders, v, vn, f, fn, format, mix, depth, smooth) {
            const { code } = all[shaders], module = fresh(code)
            const find = (stage, name) => code.includes(`@${stage} fn main_${name}(`) ? { module, entryPoint: 'main_' + name } : wrong(`there is no ${stage} shader called ${name}`)
            const vertex = find('vertex', text(v, vn)), fragment = find('fragment', text(f, fn))
            if (!vertex || !fragment) return 0
            fragment.targets = [{ format: FORMATS[format], blend: MIXES[mix] }]
            const depthStencil = depth ? { format: DEPTH, depthCompare: depth & 2 ? 'less' : 'always', depthWriteEnabled: !!(depth & 4) } : undefined
            try { return keep(await device.createRenderPipelineAsync({ layout: layout.all, vertex, fragment, depthStencil, multisample: { count: smooth ? SAMPLES : 1 } })) } catch (e) { return wrong(e.message) }
        },

        buffer: size => keep(device.createBuffer({ size: size >>> 0, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC })),
        write: (one, to, at, n) => write(one, to, bytes(at, n)),
        write_floats: (one, to, at, n) => write(one, to, floats(at, n)),
        write_words: (one, to, at, n) => write(one, to, new Uint32Array(memory.buffer, at >>> 0, n >>> 0)),

        async read_buffer(one, from, at, n) {
            const buffer = device.createBuffer({ size: n, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ })
            const coder = device.createCommandEncoder()
            coder.copyBufferToBuffer(all[one], from >>> 0, buffer, 0, n)
            device.queue.submit([coder.finish()])
            try { await buffer.mapAsync(GPUMapMode.READ) } catch (e) { return wrong(e.message) }
            bytes(at, n).set(new Uint8Array(buffer.getMappedRange()))
            buffer.destroy()
            return trouble ? 0 : 1
        },
        read_words: async (one, from, at, n) => page.read_buffer(one, from, at, n * 4),

        async kernel(shaders, at, n, takes) {
            const { code } = all[shaders], name = text(at, n)
            if (!['64', '8, 8'].some(group => code.includes(`@compute @workgroup_size(${group}) fn main_${name}(`))) return wrong('there is no kernel called ' + name)
            const { one, all: every } = places_for(GPUShaderStage.COMPUTE, takes)
            try { return keep({ pipeline: await device.createComputePipelineAsync({ layout: every, compute: { module: fresh(code), entryPoint: 'main_' + name } }), layout: one, takes }) } catch (e) { return wrong(e.message) }
        },
        begin_work() {
            if (trouble) return 0
            const coder = device.createCommandEncoder()
            return started(coder, coder.beginComputePass())
        },
        use_kernel(w, one) {
            const { pipeline, layout, takes } = all[one]
            all[w].pass.setPipeline(pipeline)
            Object.assign(all[w], { layout, takes, changed: true })
        },
        run(i, a, b, wide, rows) {
            // Each has a place of its own, with the numbers that were handed over last.
            const w = all[i]
            w.numbers = w.last ?? w.numbers
            w.last = w.numbers ?? []
            const pass = ready(w), from = (w.used - 1) % PLACES * PLACE / 4 + RUNS
            new Uint32Array(w.here[w.here.length - 1].buffer).set([a, b], from)
            pass.dispatchWorkgroups(wide, rows)
        },

        texture(w, h, kind, depth, smaller, smooth, read, kernels) {
            const format = FORMATS[kind], { TEXTURE_BINDING, COPY_DST, COPY_SRC, RENDER_ATTACHMENT, STORAGE_BINDING } = GPUTextureUsage
            const usage = TEXTURE_BINDING | COPY_DST | (kind < 3 || smaller ? RENDER_ATTACHMENT : 0) | (read ? COPY_SRC : 0) | (kernels ? STORAGE_BINDING : 0)
            const mipLevelCount = smaller ? 32 - Math.clz32(Math.max(w, h)) : 1
            const one = device.createTexture({ size: [w, h], format, usage, mipLevelCount })
            // A kernel writes to the whole picture, and not to its smaller copies.
            return keep({ one, view: one.createView(), whole: kernels ? one.createView({ mipLevelCount: 1 }) : undefined, deep: depth ? scratch(w, h, DEPTH, smooth) : undefined, many: smooth ? scratch(w, h, format, true) : undefined })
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

        window(at, n, w, h, depth, edges) {
            context = canvas.getContext('webgpu')
            if (!context) return wrong('the page has no picture for WebGPU')
            context.configure({ device, format: FORMATS[0], alphaMode: 'opaque' })
            deep = depth
            smooth = edges
            for (const one of [sheet, many]) one?.destroy()
            sheet = many = undefined
            document.title = text(at, n)
            canvas.style.width = `min(${w}px, 100%)`
            canvas.style.aspectRatio = `${w} / ${h}`
            size()
            hearing?.abort()
            events.length = 0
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
            const fits = one => one?.width == width && one?.height == height
            if (deep && !fits(sheet)) { sheet?.destroy(); sheet = scratch(width, height, DEPTH, smooth) }
            if (smooth && !fits(many)) { many?.destroy(); many = scratch(width, height, FORMATS[0], true) }
            return begin(context.getCurrentTexture().createView(), sheet, many, r, g, b, a)
        },
        begin_on: (i, r, g, b, a) => trouble ? 0 : begin(all[i].one.createView({ mipLevelCount: 1 }), all[i].deep, all[i].many, r, g, b, a),
        use_pipeline: (f, one) => all[f].pass.setPipeline(all[one]),
        // A copy, as the program goes on with its memory.
        set_floats(f, at, n) { all[f].last = floats(at, n).slice() },
        set_buffer(f, index, one) { all[f].buffers[index] = all[one]; all[f].changed = true },
        set_texture(f, index, one) { all[f].textures[index] = all[one]; all[f].changed = true },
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
        close_window() {
            hearing?.abort()
            page.lock_mouse(0)
            page.hide_mouse(0)
        },
        event(at, n, name, most) {
            const next = events.shift()
            if (!next) return 0
            floats(at, n).set(next.slice(1).map(one => typeof one == 'string' ? give(one, name, most) : Number(one)))
            return next[0]
        },
        has_keys: () => document.hasFocus() && document.activeElement == canvas ? 1 : 0,
        lock_mouse(on) {
            lock = !!on
            if (lock) take()
            else if (locked()) document.exitPointerLock()
        },
        is_mouse_locked: () => locked() ? 1 : 0,
        hide_mouse(on) { canvas.style.cursor = on ? 'none' : '' },

        wall: () => Date.now(),
        zone: at => new Date(at).getTimezoneOffset() * -60,
        async wait(time) { await new Promise(done => setTimeout(done, time)) },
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
