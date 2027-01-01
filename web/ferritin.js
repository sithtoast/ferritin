// What `ferritin.web` needs of a browser. All else is Blood.

const COLOR = 'bgra8unorm', DEPTH = 'depth32float'
// The numbers of `set_floats` have a place of their own for each draw. WebGPU wants those 256 bytes apart.
const PLACE = 256, PLACES = 256
const KEYS = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map(c => 'Key' + c)
    .concat(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Enter', 'Escape'])

// Runs the function `name` of the program at `url`, which draws on `canvas`. `say` takes its lines of text.
export async function run(url, name, canvas, say = console.log) {
    if (!WebAssembly.Suspending) throw new Error("This browser can't halt WebAssembly. Chrome 137, Firefox 153 and Safari 27 can.")
    let memory, device, layout, context, deep, sheet, trouble = ''
    // What the program has made, by number.
    const all = [null], keep = one => all.push(one) - 1
    const bytes = (at, n) => new Uint8Array(memory.buffer, at >>> 0, n >>> 0)
    const floats = (at, n) => new Float32Array(memory.buffer, at >>> 0, n >>> 0)
    const text = (at, n) => new TextDecoder().decode(bytes(at, n))
    const wrong = what => { trouble ||= what; return 0 }
    const write = (one, at, from) => device.queue.writeBuffer(all[one], at >>> 0, from)

    // The picture that's being drawn.
    let coder, pass, buffers, group, changed
    const places = []
    let used = 0, last = null
    const size = () => {
        const dots = devicePixelRatio
        canvas.width = Math.round(canvas.clientWidth * dots)
        canvas.height = Math.round(canvas.clientHeight * dots)
    }
    const ready = () => {
        // A draw without numbers of its own has those of the one before.
        if (last || !used) {
            const i = used++, part = places[Math.floor(i / PLACES)] ??= {
                here: new Float32Array(PLACES * PLACE / 4),
                there: device.createBuffer({ size: PLACES * PLACE, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }),
            }
            part.here.fill(0, i % PLACES * PLACE / 4, (i % PLACES + 1) * PLACE / 4)
            part.here.set(last ?? [], i % PLACES * PLACE / 4)
            last = null
            changed ||= i % PLACES == 0
        }
        if (changed) {
            const entries = buffers.map((buffer, binding) => ({ binding, resource: { buffer } }))
            entries.push({ binding: 4, resource: { buffer: places[Math.floor((used - 1) / PLACES)].there, size: 128 } })
            group = device.createBindGroup({ layout: layout.one, entries })
            changed = false
        }
        pass.setBindGroup(0, group, [(used - 1) % PLACES * PLACE])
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
            const chip = await navigator.gpu?.requestAdapter()
            if (!chip) return wrong('this browser has no WebGPU, or no graphics chip for it')
            try { device = await chip.requestDevice() } catch (e) { return wrong(e.message) }
            device.onuncapturederror = e => wrong(e.error.message)
            device.lost.then(e => { if (e.reason != 'destroyed') wrong('the graphics chip is gone: ' + e.message) })
            const visibility = GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT
            const entries = [0, 1, 2, 3].map(binding => ({ binding, visibility, buffer: { type: 'read-only-storage' } }))
            entries.push({ binding: 4, visibility, buffer: { type: 'uniform', hasDynamicOffset: true, minBindingSize: 128 } })
            const one = device.createBindGroupLayout({ entries })
            layout = { one, all: device.createPipelineLayout({ bindGroupLayouts: [one] }) }
            layout.nothing = device.createBuffer({ size: 256, usage: GPUBufferUsage.STORAGE })
            return keep(device)
        },
        trouble(at, n) {
            const { written } = new TextEncoder().encodeInto(trouble, bytes(at, n))
            trouble = ''
            return written
        },
        say: (at, n) => say(text(at, n)),
        now: () => performance.now(),
        close(one) { all[one]?.destroy?.(); all[one] = null },

        async shaders(at, n) {
            const code = text(at, n), module = device.createShaderModule({ code })
            const bad = (await module.getCompilationInfo()).messages.find(m => m.type == 'error')
            if (bad) { trouble = ''; return wrong(`the browser refuses line ${bad.lineNum} of the shaders: ${bad.message}`) }
            return keep({ module, code })
        },
        async pipeline(shaders, v, vn, f, fn, how) {
            const { module, code } = all[shaders]
            const find = (stage, name) => code.includes(`@${stage} fn main_${name}(`) ? { module, entryPoint: 'main_' + name } : wrong(`there is no ${stage} shader called ${name}`)
            const vertex = find('vertex', text(v, vn)), fragment = find('fragment', text(f, fn))
            if (!vertex || !fragment) return 0
            fragment.targets = [{ format: COLOR }]
            const depthStencil = how ? { format: DEPTH, depthCompare: how & 2 ? 'less' : 'always', depthWriteEnabled: !!(how & 4) } : undefined
            try { return keep(await device.createRenderPipelineAsync({ layout: layout.all, vertex, fragment, depthStencil })) } catch (e) { return wrong(e.message) }
        },
        buffer: size => keep(device.createBuffer({ size: size >>> 0, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST })),
        write: (one, to, at, n) => write(one, to, bytes(at, n)),
        write_floats: (one, to, at, n) => write(one, to, floats(at, n)),
        write_words: (one, to, at, n) => write(one, to, new Uint32Array(memory.buffer, at >>> 0, n >>> 0)),

        window(at, n, w, h, depth) {
            context = canvas.getContext('webgpu')
            if (!context) return wrong('the page has no picture for WebGPU')
            context.configure({ device, format: COLOR, alphaMode: 'opaque' })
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
            if (canvas.width != Math.round(canvas.clientWidth * devicePixelRatio) || canvas.height != Math.round(canvas.clientHeight * devicePixelRatio)) size()
            if (!canvas.width || !canvas.height) return 2
            const view = context.getCurrentTexture().createView()
            const colorAttachments = [{ view, loadOp: 'clear', storeOp: 'store', clearValue: { r, g, b, a } }]
            let depthStencilAttachment
            if (deep) {
                if (sheet?.width != canvas.width || sheet?.height != canvas.height) {
                    sheet?.destroy()
                    sheet = device.createTexture({ size: [canvas.width, canvas.height], format: DEPTH, usage: GPUTextureUsage.RENDER_ATTACHMENT })
                }
                depthStencilAttachment = { view: sheet.createView(), depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'discard' }
            }
            coder = device.createCommandEncoder()
            pass = coder.beginRenderPass({ colorAttachments, depthStencilAttachment })
            buffers = [0, 1, 2, 3].map(() => layout.nothing)
            changed = true
            used = 0
            last = null
            return 1
        },
        use_pipeline: one => pass.setPipeline(all[one]),
        // A copy, as the program goes on with its memory.
        set_floats(at, n) { last = floats(at, n).slice() },
        set_buffer(index, one) { buffers[index] = all[one]; changed = true },
        draw(first, count, copies) { ready(); pass.draw(count, copies, first) },
        draw_indexed(indices, first, count, copies) {
            ready()
            pass.setIndexBuffer(all[indices], 'uint32')
            pass.drawIndexed(count, copies, first)
        },
        finish() {
            pass.end()
            for (let i = 0; i * PLACES < used; i++) device.queue.writeBuffer(places[i].there, 0, places[i].here, 0, Math.min(used - i * PLACES, PLACES) * PLACE / 4)
            device.queue.submit([coder.finish()])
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
    return await WebAssembly.promising(instance.exports[name])()
}
