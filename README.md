# Ichor

Draws with Metal from [Blood](https://github.com/anomalyco/blood), in Blood alone. There is no C or Objective-C in it: every call goes straight to macOS. Shaders are written in Metal's own language.

It's at the start. It opens a window and draws triangles in it, with textures, or draws in a picture in memory that can be read back. macOS only, on Apple silicon.

## Try it

It needs macOS 15 or later, Blood 0.0.22 and Apple's Command Line Tools.

```sh
blood build ichor.examples.triangle.main -o triangle
./triangle
blood build ichor.examples.fire.main -o fire
./fire
```

The fire is 320 by 200 pixels in 256 colours, made by the processor. The chip looks the colours up and makes it as big as the window.

## Use it

Add it to your `package.blood`. Blood asks you to allow its calls to macOS, and the one function that macOS calls back:

```blood
deps: [Dep {
    name: "ichor"
    source: .Git { url: "https://github.com/sithtoast/ichor", rev: "bd809614039e92d09ffe6533daecb29762d50d7d" }
    allow_ffi: true
    allow_callbacks: ["ichor_window_closing"]
}]
```

There's no release yet, so that names a commit. Then put `ichor.Mac` in the `provide` of your `main`. A window that draws looks like this, and [the example](examples/src/triangle.blood) is all of it:

```blood
let device = ichor.open()?
defer device.close()
let shaders = device.compile(SHADERS)?
defer shaders.close()
let pipeline = device.pipeline(shaders, "corner", "paint", .Bgra8)?
defer pipeline.close()
let surface = device.surface(.Bgra8)?
defer surface.close()
let window = ichor.open_window(surface, "Triangle", 640, 480)?
defer window.close()

while window.poll() {
    let (w, h) = window.size()
    surface.resize(w, h)
    if surface.begin(ichor.Color { b: 0.1 }) is .Some(frame) {
        frame.use_pipeline(pipeline)
        frame.set_floats(0, [turn, w.to_f32() / h.to_f32()])
        frame.draw(0, 3)
        frame.finish()?
    }
}
```

- `begin` waits for the display, so the loop runs at its rate.
- What has to be released is `linear`: the compiler refuses a program that forgets to.
- If your program has a window of its own, put `surface.layer()` in that instead. It's a `CAMetalLayer`.
- Other threads than the first can draw. If one doesn't handle events, it has to send `flush` to macOS's `CATransaction` class after the first `resize` and each that changes the size, or the window shows nothing.
- `device.target(w, h, .Bgra8)` is a picture in memory. Draw on it the same way, and `read` gives its pixels.

### Textures

```blood
let picture = device.texture(320, 200, .R8)?
defer picture.close()
picture.write(pixels)?
// ... and in a frame:
frame.set_texture(0, picture)
```

- The formats are `R8`, `Rg8`, `Bgra8` and `Bgra8Srgb`. Those of four bytes also take a `u32` for each pixel, with `write_colors`.
- `write_part` and `write_colors_part` replace a part, from rows that can be further apart than they are long.
- Write as often as you like: the pixels are copied, and frames that the chip still draws keep the old ones. On an M5 Pro that takes about 0.2 ms for 1280 by 400 colours, 0.4 ms for 1920 by 1080 and 2 ms for 3840 by 2160.
- How a texture is read is up to the shader, with a `constexpr sampler`.

## What it can't do yet

- Buffers and depth. Besides textures, a shader gets up to 4 KB for each draw, with `set_floats` or `set_bytes`.
- Textures with more than 8 bits for a colour, with smaller copies of themselves for the distance, or that were drawn on.
- Keys and the mouse.
- Draw while someone drags the window's edge. macOS keeps the program busy until they let go, and stretches the last picture.
- Any system but macOS. A program that uses it compiles for Linux, and `open` fails there. Vulkan may come later.

Blood has a package of its own, [`gpu`](https://github.com/anomalyco/blood/tree/dev/pkg/gpu), which says what a graphics interface should look like but has nothing behind it but a simulator. Ichor goes the same way with what it calls things, and may one day stand behind that.

## Check a change

```sh
MTL_DEBUG_LAYER=1 blood test
blood lint
```

The tests draw with the real graphics chip and look at the pixels, but don't open a window. `ICHOR_SECONDS=3 ./triangle` opens one and closes it by itself, and so does the fire.

## Versions

[CHANGELOG.md](CHANGELOG.md) says what changed. The version is in `package.blood`, and each release will have a tag, such as `v0.1.0`. There are no build numbers: a program that uses this has the exact commit in its `package.lock`. Until 1.0, a new middle number can mean that something has to be called differently.

## Licence

[MIT](LICENSE).
