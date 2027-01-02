# Ferritin

Draws with Metal from [Blood](https://github.com/anomalyco/blood), in Blood alone. There is no C or Objective-C in it: every call goes straight to the system. Shaders are written in Metal's own language.

It's at the start. It opens a window and draws triangles in it, with textures, buffers and depth, hears the keys and the mouse, or draws in a picture in memory that can be read back. macOS only, on Apple silicon, but for an experiment on Windows and Linux that draws triangles with Vulkan.

## Try it

It needs macOS 15 or later, Blood 0.0.22 and Apple's Command Line Tools.

```sh
blood build ferritin.examples.triangle.main -o triangle
./triangle
blood build ferritin.examples.cube.main -o cube
./cube
blood build ferritin.examples.fire.main -o fire
./fire
blood build ferritin.examples.glow.main -o glow
./glow
blood build ferritin.examples.swarm.main -o swarm
./swarm
blood build ferritin.examples.smoke.main -o smoke
./smoke
blood build ferritin.examples.lamps.main -o lamps
./lamps
blood build ferritin.examples.writing.main -o writing
./writing
```

The cube is two of them, one through the other, from corners in a buffer and with depth. Drag them or hold the arrow keys to turn them, use the wheel to come nearer, space to stop them, M to look around with the mouse locked, and escape to leave. The fire is 320 by 200 pixels in 256 colours, made by the processor. The chip looks the colours up and makes it as big as the window. The glow is triangles that are drawn on a texture first, and blurred there. The swarm is ten thousand small cubes, drawn with one call. The smoke can be seen through, and sparks light it up. The lamps are brighter than white, which only the right half of their window keeps. A screen for HDR shows them that bright. The last one shows in the terminal what you write in its window.

## Use it

Add it to your `package.blood`. Blood asks you to allow its calls to macOS, and the one function that macOS calls back:

```blood
deps: [Dep {
    name: "ferritin"
    source: .Git { url: "https://github.com/sithtoast/ferritin", tag: "v0.3.5" }
    allow_ffi: true
    allow_callbacks: ["ferritin_window_closing"]
}]
```

Then put `ferritin.Mac` in the `provide` of your `main`. A window that draws looks like this, and [the example](examples/src/triangle.blood) is all of it:

```blood
let device = ferritin.open()?
defer device.close()
let shaders = device.compile(SHADERS)?
defer shaders.close()
let pipeline = device.pipeline(shaders, "corner", "paint", .Bgra8)?
defer pipeline.close()
let surface = device.surface(.Bgra8)?
defer surface.close()
let window = ferritin.open_window(surface, "Triangle", 640, 480)?
defer window.close()

while window.poll() {
    let (w, h) = window.size()
    surface.resize(w, h)
    if surface.begin(ferritin.Color { b: 0.1 }) is .Some(frame) {
        frame.use_pipeline(pipeline)
        frame.set_floats(4, [turn, w.to_f32() / h.to_f32()])
        frame.draw(0, 3)
        frame.finish()?
    }
}
```

- `begin` waits for the display, so the loop runs at its rate.
- What has to be released is `linear`: the compiler refuses a program that forgets to.
- If your program has a window of its own, put `surface.layer()` in that instead. It's a `CAMetalLayer`.
- Other threads than the first can draw. There, `begin` also sends what the thread has changed about layers to the display, such as the size.
- `device.target(w, h, .Bgra8)` is a picture in memory. Draw on it the same way, and `read` gives its pixels.

### Keys and the mouse

`poll` collects what was done, and then there are two ways to go by it: what happened, in order, and what is held now.

```blood
for event in window.take_events() {
    match event {
        .Key { key: .Escape, down: true, .. } => done = true,
        .Text { text } => name.push(text),
        .Button { button: .Left, down: true, x, y } => shoot(x, y),
        .Wheel { y, .. } => zoom += y,
        _ => {}
    }
}
if window.is_down(.W) { ahead += passed }
if window.is_pressed(.Right) { look(window.mouse()) }
```

- Take the events after each `poll`. The next one drops those that are left.
- A key goes by its place, with the name that it has on an American keyboard, so `W`, `A`, `S` and `D` are together on all of them. For what someone writes, use `Text`.
- Places are in pixels from the top left, as in `window.size()`.
- When another window gets the keys, all that was held comes as let go. A click that brings the window to the front does only that.
- Keys with Command go to the menu first, and those that mean something there don't come here.

Accents that take two keys, and languages like Japanese, need to know where someone writes. Call `write_at` when they begin and whenever that place moves, and `stop_writing` when they're done:

```blood
window.write_at(x, y, 48.0f32)
for event in window.take_events() {
    match event {
        .Text { text } => line.push(text),
        .Draft { text } => draft = text.clone(),
        .Key { key: .Backspace, down: true, .. } => drop_last(mut line),
        _ => {}
    }
}
```

`.Draft` is what isn't finished yet. Show it after the line, such as underlined: it's all of the draft each time, and empty when there's none. macOS shows what there is to choose from next to the place, and the keys for that don't come as `.Key`. Leave it off while the keys do something else than write: `W` would begin a Japanese word instead of going ahead.

To look around with the mouse, as games do, lock it with `window.lock_mouse(true)`. The pointer is hidden and stays in the middle of the window, and `.MovedBy { x, y }` says how far the mouse went, with no edge of the screen to stop it. `window.lock_mouse(false)` puts the pointer back where it was. `window.hide_mouse(true)` only hides it while it's over the picture, for a program that draws its own.

Neither lasts while another window has the keys, so nobody is left without a pointer: it locks or hides again once yours has them back. `window.is_mouse_locked()` says how it is right now.

### Textures

```blood
let picture = device.texture(320, 200, .R8)?
defer picture.close()
picture.write(pixels)?
// ... and in a frame:
frame.set_texture(0, picture)
```

- The formats with 8 bits for each part are `R8`, `Rg8`, `Bgra8` and `Bgra8Srgb`. The last two also take a `u32` for each pixel, with `write_colors`. Those with 16 bits are below.
- `write_part` and `write_colors_part` replace a part, from rows that can be further apart than they are long.
- Write as often as you like: the pixels are copied, and frames that the chip still draws keep the old ones. On an M5 Pro that takes about 0.2 ms for 1280 by 400 colours, 0.4 ms for 1920 by 1080 and 2 ms for 3840 by 2160.
- How a texture is read is up to the shader, with a `constexpr sampler`.

Those of `Bgra8`, `Bgra8Srgb` and `Rgba16Float` can also be drawn on, for a glow, a mirror, or a game that's drawn small and made larger:

```blood
let small = device.texture(320, 200, .Bgra8)?
defer small.close()
// ... and for each picture, before the frame of the window is finished:
if small.begin(ferritin.Color {}) is .Some(f) {
    f.use_pipeline(game)
    f.draw(0, count)
    f.finish()?
}
frame.set_texture(0, small)
```

- `finish` doesn't wait for the chip here. Frames that are finished later show what was drawn, as with `write`.
- `begin` clears all of it. What's written after that stays on top.
- A frame can't read the texture that it draws on. To go over a picture again, as a blur does, draw from one texture on another and back.

### Smaller copies

A texture that's drawn much smaller than it is flickers when it moves, as the shader only looks at a few of its pixels. With smaller copies of itself, which others call mipmaps, it doesn't:

```blood
let wall = device.texture_with(1024, 1024, .Bgra8, ferritin.Extra { smaller: true })?
defer wall.close()
wall.write_colors(pixels)?
wall.fill_smaller()?
```

The sampler in the shader says whether they're used, and how:

```metal
constexpr sampler far(filter::linear, mip_filter::linear, address::repeat);
```

- `mip_filter::nearest` takes the copy that fits best, and `linear` mixes the two that are nearest, so that nobody sees where one ends. Without a `mip_filter` a shader only reads the whole picture, as it does with textures that have no copies.
- For a floor or a wall that's seen from the side, add `max_anisotropy(8)`. It stays sharper that way.
- Only `fill_smaller` changes the copies, and it makes all of them. After `write`, `write_part` or a frame that was drawn on the texture, they show what was there before, so call it once after the last of those. Before the first time, what's in them is not defined.
- It doesn't wait for the chip, and goes in turn with writing and drawing. On an M5 Pro, calling it takes about 0.02 ms.
- They take a third more memory. Textures without them are as they were, and cost the same.
- Each pixel of a copy is an average, as light with `Bgra8Srgb`. That has no meaning for places in a palette: look the colours up first, by drawing on a texture that has copies.
- Use sides that are powers of two if every pixel matters. With others, some count for more than the rest or not at all, as a side of 5 can't be halved, and one of 6 becomes 3. Of 3 pixels in a row, only the middle one is left.
- `Extra { depth: true, smaller: true }` has both, for one that's drawn on.

### More than 8 bits

`R16` and `Rg16` have finer steps, such as for films with 10 or 12 bits, and `Rgba16Float` can hold light that's brighter than white:

```blood
let film = device.texture(1920, 1080, .R16)?
defer film.close()
film.write_samples(brightness)?
let light = device.texture(1920, 1080, .Rgba16Float)?
defer light.close()
let pipeline = device.pipeline_with(shaders, "corner", "paint", .Rgba16Float, ferritin.How { mix: .Add })?
```

- `write_shorts` takes `u16` and `write_samples` `i16`, one number for each part of a pixel. With `_part`, rows can be further apart than they are long.
- In a shader, 1 is 65535 for `R16` and `Rg16`. Multiply by `65535.0 / 1023` for numbers of 10 bits, and by `65535.0 / 4095` for 12.
- `Rgba16Float` holds any number, also below 0, in steps that are finer near 0. Draw light on it as bright as it is, and make it fit the screen in the last shader, as [the lamps](examples/src/lamps.blood) do. It takes 8 bytes a pixel.
- On an M5 Pro, writing a film's picture of 3840 by 2160 with 10 bits takes about 1.3 ms, with its colours at half size.

### Films without copying

On a Mac, the video chip leaves its pictures in memory that Metal can read too. `video_picture` takes one from there, given the address of its `CVPixelBuffer`:

```blood
let picture = device.video_picture(buffer)?
defer picture.close()
frame.set_video_picture(0, picture)
```

- The shader gets two textures: how bright each pixel is, and after that one half as wide and high with two numbers for the colour, blue and then red.
- It takes 8 or 10 bits, with the usual or the full range, and colours at half the size. That's what macOS calls 420v, 420f, x420 and xf20. It fails for all others, and for pictures that weren't made for Metal to read.
- With 10 bits, multiply by `65535.0 / 64` to get the numbers, as they are the highest 10 of 16. `is_deep` and `is_full` say what a picture has.
- The picture stays for as long as the chip draws with it, so close it and release the `CVPixelBuffer` as soon as the frame is finished.
- [Angiogram](https://github.com/sithtoast/angiogram) gives such pictures with `take_raw`. [The program in `video`](video/src/hdr.blood) shows films in HDR that way, in H.265, VP9 and AV1: build it with `video/build`. On an M5 Pro, a picture of 3840 by 2160 takes the graphics chip 0.25 ms to bring down to a common screen and draw. With decoding, one took the processor 49 ms of its time in H.265 and 53 ms in VP9 when it did that and copied them, and about 1 ms this way. `hdr bright` shows them [brighter than white](#brighter-than-white) instead, as far as the screen goes.

### Brighter than white

A window with `Rgba16Float` shows light that's brighter than white, on a screen that can:

```blood
let surface = device.surface(.Rgba16Float)?
// ... and for each picture:
let (now, most) = window.brightness()
```

- What's drawn on it is light: 1 is white, and 4 is four times as bright. A half is half of the light, as with `Bgra8Srgb`, so colours from a picture of `Bgra8` have to be turned into light first.
- `brightness` says how many times brighter than white the screen goes now, and at most. What's more than that is cut off, so make it fit in the last shader. On a MacBook Pro it can be 16, and on a screen without HDR it's 1.
- macOS only raises it once there is such a window, over about two seconds, and changes it with the light in the room. Ask for each picture.
- It costs power, so use `Bgra8` for what's never brighter than white.

### Buffers

`set_floats` and `set_bytes` hand a shader up to 4 KB for each draw. What's bigger, or stays the same, goes in a buffer:

```blood
let corners = device.buffer(8 * 3 * 4)?
defer corners.close()
corners.write_floats(0, CORNERS)?
let sides = device.buffer(36 * 4)?
defer sides.close()
sides.write_indices(0, SIDES)?
// ... and in a frame:
frame.set_buffer(0, corners, 0)
frame.draw_indexed(sides, 0, 36)
```

- Sizes and places are in bytes, and multiples of 4. `write` takes bytes.
- The shader reads the corners itself, such as from a `const device packed_float3 *`, with its `[[vertex_id]]`. There, `draw_indexed` puts the numbers from the other buffer.
- Writing goes as with textures: what's written is copied, and frames that the chip still draws keep the old.

### Many copies

`draw_many` and `draw_indexed_many` draw the same thing many times at once, such as stars, tiles or letters:

```blood
frame.set_buffer(0, corners, 0)
frame.set_buffer(1, places, 0)
frame.draw_indexed_many(sides, 0, 36, 10_000)
```

- The vertex shader gets the number of each copy, from 0 on, as its `[[instance_id]]`. With that it finds where the copy goes, such as in a buffer that has a place for each.
- On an M5 Pro, handing over ten thousand cubes this way takes a microsecond, and with a `draw_indexed` for each more than a thousand.

### Kernels

The chip can also compute without drawing. A kernel is a function that runs as many times as you say, many at once, and writes to buffers and textures:

```blood
let kernel = device.kernel(shaders, "fall")?
defer kernel.close()
// ... and whenever there's something to do:
let work = device.begin_work()?
work.use_kernel(kernel)
work.set_buffer(0, grains, 0)
work.run(1_000_000)
work.finish()
```

- The kernel gets the number of each run, from 0 on, as its `[[thread_position_in_grid]]`. Here it's a `uint`: `kernel void fall(uint id [[thread_position_in_grid]], device Grain *all [[buffer(0)]])`.
- `work.run_over(960, 720)` runs it once for each pixel of a picture of that size, say. Then the number is a `uint2`, and says where that is.
- It can write to a texture that was made with `texture_with` and `Extra { kernels: true }`, and that it takes as `texture2d<float, access::write>`. `out.write(color, id)` does so. It can't read that one at the same time, so a blur goes from one texture to another and back: [the blur](examples/shared/src/blur.blood) is two runs, along the rows and along the columns. `blood build ferritin.examples.any_blur.main -o blur` builds it.
- Nobody knows which comes first, so none should read or write what another one writes. The next `run` starts when all are done, and sees what they wrote.
- Work goes in turn with writing and drawing, when it's finished. A frame that's finished after it draws what the kernel made, and nothing has to go through the processor in between.
- `buffer.read_floats(at, count)`, `read_indices` and `read` bring back what's in a buffer. They wait until the chip is done, so a program that draws should seldom do that.
- With [`ferritin.any`](#macos-windows-and-linux), the same kernel runs with Metal, Vulkan and WebGPU. [The dust](examples/shared/src/dust.blood) is a million grains that fall towards the mouse: `blood build ferritin.examples.any_dust.main -o dust`.
- On Windows, kernels pass their tests on an AMD Radeon RX 7900 XTX and on Intel's graphics, where the dust and the blur keep up with a screen of 120 Hz. NVIDIA wasn't tried, and on Linux only Vulkan that draws with the processor.
- With `ferritin.any`, Vulkan and browsers, kernels only write to textures of `Rgba16Float`, which is what all of them have to take, at places 0 to 3. With Metal alone they write to all but `Bgra8Srgb`.

### Depth

With depth, what's behind something else stays hidden, whichever is drawn first:

```blood
let surface = device.surface_with_depth(.Bgra8)?
let pipeline = device.pipeline_with_depth(shaders, "corner", "paint", .Bgra8, ferritin.Depth {})?
```

- How far away something is, is the `z` that the vertex shader gives, after it's divided by `w`: from 0 for near to 1 for far.
- `Depth { hide: false }` draws over everything, and `Depth { keep: false }` hides nothing that's drawn later.
- Frames with depth only take pipelines with depth, and others only those without. `target_with_depth` is the same for pictures in memory, and `texture_with_depth` for textures that are drawn on.

### Smooth edges

Without more, a pixel at the edge of a triangle has all of its colour or nothing of it, and a slanted edge looks like stairs. With `smooth`, the pixel has as much of the colour as the triangle covers, in steps of a quarter:

```blood
let surface = device.surface_with(.Bgra8, ferritin.Extra { depth: true, smooth: true })?
let pipeline = device.pipeline_with(shaders, "corner", "paint", .Bgra8, ferritin.How { depth: .Some(ferritin.Depth {}), smooth: true })?
```

- Frames with smooth edges only take pipelines with them, and others only those without.
- `target_with` is the same for pictures in memory, and `texture_with` for textures that are drawn on. With `ferritin.any`, windows and surfaces take `Showing { smooth: true }`.
- It does nothing for what a shader draws inside of a triangle, such as the picture of a texture, or a circle that it leaves pixels out for.
- The chip looks at four places in each pixel, and the shader still runs once for each triangle there. Other numbers aren't there, as browsers have none.
- On an M5 Pro, ten thousand cubes in a picture of 3840 by 2160 take 0.38 ms instead of 0.33, and half a million about 11 ms instead of 9.
- On Windows, it passes its tests on an AMD Radeon RX 7900 XTX and on Intel's graphics, with nothing wrong by Vulkan's validation layer. NVIDIA wasn't tried.
- An edge between something much brighter than white and something dark can still look like stairs, as the average of the two is also brighter than white.

### See-through

What's drawn takes the place of what was there, unless the pipeline mixes the two:

```blood
let smoke = device.pipeline_with(shaders, "corner", "paint", .Bgra8, ferritin.How { mix: .Over })?
```

- The fourth number that the fragment shader gives, alpha, says how much of the new colour is seen: from 0 for nothing to 1 for all of it.
- `.Over` is for glass, smoke and soft edges, and what's drawn later is on top. `.Add` is for light, in any order.
- A texture that was cleared with `Color { a: 0.0 }` and drawn on with `.Over` has colours that are multiplied by their alpha already. Draw it on something else with `.OverMultiplied`.
- With depth, draw what's solid first, and then what can be seen through, from far to near, with `How { mix: .Over, depth: .Some(ferritin.Depth { keep: false }) }`. Then it's hidden behind solid things, but hides nothing itself.

### macOS, Windows and Linux

With `ferritin.any`, the same program draws with Metal on macOS and with Vulkan on Windows, and [in a browser](#in-a-browser) with WebGPU. On Linux it does too, but only in a picture in memory or in a window that your program opened: [Linux](#linux) says how. It's as new as the Vulkan it uses, which is an experiment. Put `ferritin.any.Chip` in the `provide` of your `main`, in place of `ferritin.Mac`. [The cube](examples/shared/src/cube.blood) is there once for all:

```blood
let device = ferritin.any.open()?
defer device.close()
let shaders = device.compile_once(SHADERS)?
defer shaders.close()
let pipeline = device.pipeline(shaders, "corner", "paint", .Bgra8)?
defer pipeline.close()
let window = device.window("Triangle", 640, 480)?
defer window.close()

while window.poll() {
    if window.begin(ferritin.Color { b: 0.1 })? is .Some(frame) {
        let (w, h) = frame.size()
        frame.use_pipeline(pipeline)
        frame.set_floats([turn, w.to_f32() / h.to_f32()])
        frame.draw(0, 3)
        frame.finish()?
    }
}
```

- A program also starts on a PC without Vulkan. `open` fails there, and the program can draw in another way.
- Shaders are written once, in a part of Metal's language. `compile_once` makes what Vulkan needs of them while the program runs, with nothing to install. Its comment in [any.blood](src/any.blood) says what works: most of what small shaders need, matrices and pointers into buffers too, but no `half`, `switch`, `#define` or other pointers. What doesn't work is refused on every system, with its line, so that you also see it on a Mac.
- For anything else, `device.compile(METAL, SPIRV)` takes them twice, with the same names: in Metal's language, and in SPIR-V, as numbers. `ferritin.shading.spirv` makes such numbers without a graphics chip, also for `open_vulkan`.
- A shader finds the numbers of `set_floats` at `[[buffer(4)]]`, a buffer at `[[buffer(0)]]` to `[[buffer(3)]]` and a texture at `[[texture(0)]]` to `[[texture(7)]]`. If you write SPIR-V yourself, `Device.compile` says where they are there: from the fifth on, textures share theirs with the buffers.
- It has the smaller limits of the two: 32 numbers for each draw, four buffers of up to 128 MB, and eight textures.
- Textures can have 16 bits for each part, and `Rgba16Float` can be drawn on, as [above](#more-than-8-bits). Vulkan leaves it to a chip's maker whether it has `R16` and `Rg16`: where it hasn't, `texture` fails, and `Rg8` can hold the two halves of such a number.
- A window can show light that's [brighter than white](#brighter-than-white) with `window_with(title, w, h, ferritin.Showing { bright: true })`, and pipelines for `Rgba16Float`. On Windows, 1 is less than white if the screen shows HDR, by as much as someone chose in the settings. So multiply light by `window.white()` in the last shader, which is always 1 on macOS, and ask for it now and then. `window_with` fails if Windows or the driver can't, which can also be because HDR is off: open a usual window then. It always fails on Linux. If someone turns HDR off on Windows while the window is open, `begin` fails in the same way: open a usual window then, or try again now and then. `window.brightness()` says how many times brighter than white the screen can be, and that times `white()` is the most light that it shows. On Windows it takes longer than `white`, so ask seldom. [The blocks of light](examples/src/any_light.blood) show whether white is right.
- [Smaller copies](#smaller-copies) work the same, with `texture_with` and `fill_smaller`, but SPIR-V of your own chooses in another way than Metal's language. There, the smooth samplers mix the two copies that fit best, as `mip_filter::linear` does, and those for the nearest pixel only read the whole picture. A shader that wants another copy says which, with `textureLod` in GLSL. There's no `max_anisotropy` with Vulkan. The copies can differ a little between the two, as they don't round the same.
- Pictures and textures can be as wide and as high as `device.most_pixels()` says: 16384 on macOS and with nearly every chip elsewhere, and at least 4096.
- If your program has a window of its own, use `device.surface(window)` in place of `device.window`. On Windows `window` is its `HWND`, and on Linux the number of a window of X11. On macOS it isn't looked at: there, give `surface.layer()` to a view of yours with `setLayer:`, then send that `setWantsLayer:`, both in the program's first thread. Call `surface.resize(w, h)` before each frame, which only macOS needs, with the view's `bounds` times the window's `backingScaleFactor`, as it counts pixels and not points. Draw by the size that the frame says. Its messages, keys and mouse stay with your program.
- On Windows, give that a child window if your program may want to go back to drawing without the graphics chip, and hide it then. In a window that Vulkan has drawn in, `SetDIBitsToDevice` and the like can stop showing anything.
- `open` takes the first graphics chip. A PC can have several, such as a card and what's in the processor: `ferritin.any.find_chips()` gives them all, with the name, the kind and the maker of each, and `ferritin.any.open_on(chip)` opens the one you choose. `device.info()` says which one it is. macOS has one.
- Any thread can draw, but only one at a time with the same device and what's made from it. Blood doesn't lend them to a `fork`: make them in there, send them through a `std.sync.Channel`, or keep them in a `std.sync.Mutex`. Only `device.window` is for the program's first.
- [Kernels](#kernels) work with all three. `compile_once` takes them too, with a `uint` as their number, buffers and textures, but not with `atomic_uint`, `threadgroup` or textures that they write to. `work.set_buffer(0, grains)` and `work.set_floats(numbers)` go to the same places as in a frame, with 28 numbers in place of 32. `run` stops the program if a buffer is missing that the kernel writes to, or if it has that one at a second place too. No more than eight works can have begun without being finished.
- There's no `set_bytes` or `write_at`. For those, use `ferritin.Device` on macOS.

### Linux

This is the newest part of the experiment. With 0.3.4, all tests for Linux passed on a PC with Fedora 45, on an AMD Radeon RX 7900 XTX and on the graphics of an Intel Arrow Lake processor, with nothing to say from Vulkan's validation layer. Bloodamp, a player that draws with Ferritin, showed its films with both, under GNOME on Wayland. With an NVIDIA GeForce RTX 5070 Ti the tests haven't run, but Bloodamp and Blibbed did, on CachyOS with KDE on Wayland. On ARM64 it was only tried on Ubuntu 26.04 with Mesa's Vulkan that draws with the processor.

- `ferritin.any.open` and `open_vulkan` need a driver for Vulkan, and `libvulkan.so.1`. Without those they fail, and the program can draw in another way.
- A window that others cover, or that is minimized, may get only a picture a second, as it does under GNOME, and `surface.begin` then waits for up to a second. Nobody tells the program that its window is covered. If it's minimized, the desktop may say so with `_NET_WM_STATE_HIDDEN`, but Ferritin doesn't look at that. If your program has more to do than to draw, such as to play sound, say how many milliseconds it may take, as in `surface.begin(color, 100)`, and try again later if there's no picture. macOS doesn't go by that, and always takes up to a second.
- `surface(window)` draws in a window of X11 that your program opened, however it did that: all it needs is the window's number. Ferritin has a connection of its own to the X server, through `libxcb.so.1`, so the server has to have heard of the window first. It has once it answered your program something else, as `XSync` makes sure.
- The window needs the screen's usual colours, as one has that takes them from its parent. Give it a child window if your program may want to go back to drawing by itself.
- There is no picture before your program shows the window, while it has hidden it again, or once it's gone.
- If the window flashes while someone resizes it, that can be its own background, which the X server paints until the next picture is there. Open it without a background, and with a bit gravity of north-west, so that what's in it stays.
- `device.window` fails: Ferritin opens no windows on Linux yet, and hears no keys and no mouse. It doesn't draw in windows of Wayland itself either.
- Mesa's Vulkan that draws with the processor doesn't wait for the display, so a loop runs as fast as it can. `device.info().kind` is `.Processor` then, and your program may well draw faster by itself. `open` only takes such a driver if there's no chip.
- On ARM64 it takes GNU's linker, which says that it's `skipping incompatible` what is for x86-64. That's fine. LLVM's `lld` stops there instead, and `--lto full` needs that one. On x86-64 either should do.

[The example](examples/src/guest.blood) draws in a window that another program has. Its number is what `xwininfo -tree` says about the innermost one:

```sh
blood build ferritin.examples.guest.main -o guest
./guest 0x1c00007
```

[Another](examples/src/waits.blood) lists the graphics chips. Given a window's number in decimal, how many milliseconds to wait and the number of a chip, as in `./waits 29360135 100 0`, it also draws there for 40 seconds, and says how long `begin` and `finish` took.

### In a browser

A program that uses `ferritin.any` can also run in a page, where it draws with WebGPU. This is an experiment. The program is WebAssembly, and its shaders, its loop, its keys and its mouse stay as they are on a PC. It takes Chrome 137, Firefox 153, Safari 27 or later, and LLVM's `wasm-ld` to build it. The examples whose names start with `any_` run in both, except for `any_light`, which needs more than white. This builds a page with all six:

```sh
blood build ferritin.web.examples --target wasm32-unknown-unknown --emit cdylib -o web/examples.wasm
python3 -m http.server 8000 --bind 127.0.0.1 -d web
```

Then open `http://127.0.0.1:8000`. `tools/check-web --page DIR` puts that page in a folder together with [the tests](#check-a-change), to go online. The smoke, for example, is [this one](examples/shared/src/smoke.blood), with the same shaders as the example for the Mac alone. For a program of your own:

1. Blood lets nobody call a `main`, so put what it does in a function of its own, as the examples do with `run`. That goes in a package without a `main`, like [examples/shared](examples/shared/package.blood), which your program and the page both use: newer versions of Blood, such as 0.0.30, refuse a `main` in a package that another one uses.
2. Make a package for the page, like [web/examples](web/examples/package.blood), with its `Link`, and what the page starts as an `@export`. `PageSystem` gives the program a clock, and a place for its lines of text:

   ```blood
   @export("cube") pub fn cube() { provide { ferritin.any.Chip, ferritin.any.PageSystem } { let _ = my.program.run() } }
   ```

3. Put [ferritin.js](web/ferritin.js) next to your page, and call its `run` with the program, the name of that function and a `<canvas>`, as [index.html](web/index.html) does. A page can't do without JavaScript, but that's all there is.

What's different there:

- A page has one window, which is its `<canvas>`. It can't be brighter than white, and there are no surfaces. `window.poll()` is always true, as nobody closes a page's picture.
- While nobody can see the page, the loop stands still in `window.begin`.
- Textures of `R16` and `Rg16` fail, as browsers can't read them smoothly. `compile` only looks at the shaders in Metal's language, and takes what `compile_once` takes.
- A browser lets go of a locked mouse when someone presses escape, and the next click in the picture locks it again. It only locks it after a key or a click.
- The browser keeps what's typed with Control or Command. Keys that take two presses for an accent don't give text.
- There are no settings and no files, and Ferritin plays no sound anywhere.

On a Mac, the tests pass in Chromium, Firefox 162 and Safari's engine, and the pages were looked at in Chromium, Firefox 162 and Safari 27.3. On Windows, with an AMD chip, the tests pass in Edge 160 and Firefox 162, and the pages look right in both, where the mouse turns the cube. The tests of [smooth edges](#smooth-edges) and [kernels](#kernels) pass in all of these too, and the dust looks right in them. So does the blur in Chromium, and in Edge and Firefox on Windows. Firefox on Windows refused three tests of kernels that write to textures. That was fixed, and they pass in Firefox on a Mac, but weren't run again on Windows. Linux and phones weren't tried. On Linux, Chrome only has WebGPU turned on with some Intel and NVIDIA chips, and Firefox only in Nightly: [the page](web/index.html) says how to turn it on with others. `ferritin.shading.wgsl` makes what browsers need of shaders, without a graphics chip and on every system.

## What it can't do yet

- Read the depth back.
- Count in three directions, or read and write the same texture in a kernel that `compile_once` takes. Nor do those have `atomic_uint` or `threadgroup`.
- Fill smaller copies with pictures of your own. `fill_smaller` always makes them from the whole picture, as averages, and real ones only with sides that are powers of two.
- The accents that macOS shows for a key that's held: that key repeats instead. Accents that take two keys work.
- Say which part of a draft someone is changing.
- Keys and the mouse for more than one window at a time.
- Draw while someone drags the window's edge. macOS keeps the program busy until they let go, and stretches the last picture.
- Any system but macOS, except for experiments. The one for browsers is [above](#in-a-browser). A program that uses it compiles for Linux and Windows, and `ferritin.open` fails there. The other is with Vulkan, from `open_vulkan` on, or `ferritin.any`: it draws triangles, in a window or in a picture in memory, with shaders in SPIR-V, depth, smooth edges, colours that mix, many copies at once, kernels, and up to four buffers and eight textures, which can be drawn on too, and have smaller copies and 16 bits for each part. Its windows can be brighter than white on Windows. The examples are [a triangle that turns](examples/src/vulkan.blood), [a picture that moves](examples/src/vulkan_picture.blood), [a glow](examples/src/vulkan_glow.blood), [the cube](examples/src/vulkan_cube.blood) and [the smoke](examples/src/vulkan_smoke.blood). All of these open a window, so they're for Windows. It hears the keys and the mouse as on macOS, but has no `write_at`.

Blood has a package of its own, [`gpu`](https://github.com/anomalyco/blood/tree/dev/pkg/gpu), which says what a graphics interface should look like but has nothing behind it but a simulator. Ferritin goes the same way with what it calls things, and may one day stand behind that.

## Check a change

```sh
MTL_DEBUG_LAYER=1 blood test
blood lint
```

The tests draw with the real graphics chip and look at the pixels, but don't show a window. `FERRITIN_SECONDS=3 ./triangle` opens one and closes it by itself, and so do the others.

On Linux, only the tests for Vulkan and `ferritin.any` can pass, as the others need a Mac. They want an X server, which `xvfb-run` starts. With Vulkan's validation layer, `--show-output` shows what that has to say:

```sh
VK_INSTANCE_LAYERS=VK_LAYER_KHRONOS_validation xvfb-run blood test src/any*_tests.blood src/vulkan*_tests.blood --show-output
```

The layer only looks at what shaders do in buffers if `khronos_validation.validate_sync` and `khronos_validation.syncval_shader_accesses_heuristic` are `true` in its settings. Without the second it doesn't notice a kernel that doesn't wait for another. Older layers, like the 1.3.285 that comes with Steam, don't have it and say nothing about that.

GitHub does that with each push, on x86-64, where Mesa's Vulkan draws with the processor.

`tools/check` does more: it's for the Mac, and also builds the examples, compiles for Linux and Windows, and builds a project that fetches Ferritin as yours would. `BLOOD_TOOLCHAIN=X.Y.Z tools/check` does that with another version of Blood. GitHub runs it each day with the newest one, and opens an issue if something fails.

`tools/check-web` makes a page that runs the tests of `ferritin.any` in a browser, with the same pixels and numbers to come out as with Metal and Vulkan. It says which address to open, and then how it went. It needs `wasm-ld`. The page also has a text with the browser, the graphics chip and what failed, to copy.

## Versions

[CHANGELOG.md](CHANGELOG.md) says what changed. The version is in `package.blood`, and each release has a tag, such as `v0.1.0`. There are no build numbers: a program that uses this has the exact commit in its `package.lock`. Until 1.0, a new middle number can mean that something has to be called differently.

## Licence

[MIT](LICENSE).
