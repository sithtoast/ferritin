# Changelog

## Unreleased

- Kernels: functions that compute on the graphics chip without drawing, and write to buffers that shaders can read after that. `Device.kernel` gets one ready, and `begin_work`, `use_kernel`, `run` and `finish` run it, with Metal, Vulkan and in browsers. `compile_once` takes `kernel` functions too, so one that's written once runs with all three. The example `any_dust` moves a million grains that way, and is on the page in `web`.
- Kernels can write to textures that are made with `Extra { kernels: true }`, and count in two directions with `run_over`, such as once for each pixel. `compile_once` takes `access::write` and a `uint2` for both. With Vulkan, `ferritin.any` and in browsers, they only write to `Rgba16Float`. The example `any_blur` blurs a picture that way, and is on the page too.
- What's in a buffer can be read back, with `Buffer.read`, `read_floats` and `read_indices`.
- Smooth edges: with `smooth: true` in `How`, and in `Showing` or `Extra` for what's drawn on, a pixel at the edge of a triangle has as much of its colour as the triangle covers, and not all or nothing. It works with Metal, Vulkan and in browsers, in windows, on textures and in pictures in memory, with depth or without. `surface_with` and `target_with` are new for it. The cubes and the swarm have it.
- Programs that use `ferritin.any` can run in browsers, with WebGPU: the same program, with the same shaders and loop as on macOS and Windows. It's an experiment, and has textures, pictures in memory, depth, colours that mix, the keys, the mouse and what's typed. `ferritin.any.PageSystem` gives a program the time and a place for text there. Nothing changes for programs on other systems.
- The examples `any_triangle`, `any_swarm`, `any_smoke` and `any_glow` are those four once for all systems. The page in `web` shows them and the cube.
- `ferritin.shading.wgsl` makes WGSL of shaders that are written once, as `spirv` makes SPIR-V.
- On macOS, shaders can read a film's pictures where the system's video decoder made them, without copying: `Device.video_picture` takes a `CVPixelBuffer` with 8 or 10 bits, and `Frame.set_video_picture` hands it to the shaders. It's only for Metal, and not in `ferritin.any`.
- `video/` has a program that shows films in HDR that way, in H.265, VP9 and AV1, and compares it with doing the same on the processor. On a screen that can, `hdr bright` shows them in HDR. It isn't among the examples, as it also needs Angiogram and Cannula.

## 0.3.5 - 2026-12-30

- On a PC with several graphics chips, a program can choose: `ferritin.any.find_chips` gives them all, with the name, kind and maker of each, and `open_on` opens one. `Device.info` says which one a device is. With Vulkan by itself, these are `find_vulkan_chips`, `open_vulkan_on` and `VkDevice.info`.
- `open` and `open_vulkan` pass over chips that can't draw, and only take a driver that draws with the processor if there's no chip. Until now they took the first that Vulkan had, whatever it was.
- With Vulkan, `Surface.begin` takes how many milliseconds it may wait for the display, as in `surface.begin(color, 100)`. On Linux, a window that nobody can see could hold up a program for a second each time. Without that number it waits up to a second as before, and on macOS always.
- Real graphics chips have drawn on Linux: all tests passed on one from AMD and one from Intel.
- The example `waits` lists the graphics chips, and measures how long a window's pictures keep a program waiting.

## 0.3.4 - 2026-12-28

- Shaders that are written once can do more, with `compile_once` and `ferritin.shading.spirv`:
  - Buffers can be handed to functions, and read from any place and as another type, as in `(const device Thing *)(buffer + 8)`.
  - A fragment function can give a struct with a `[[color(0)]]`, and say how far its pixel is with `[[depth(any)]]`, `greater` or `less`. `ferritin.any` refuses a pipeline without depth for that on every system, as Metal does.
  - `ushort`, also in buffers, `typedef`, and textures with `access::read`.

## 0.3.3 - 2026-12-28

- Shaders for `ferritin.any` can be written once: `compile_once` takes them in a part of Metal's language, matrices too, and makes the SPIR-V for Vulkan itself while the program runs. What doesn't work is refused on every system, with its line. `compile` still takes both.
- `ferritin.shading.spirv` makes SPIR-V of such shaders without a graphics chip, for programs that use Vulkan by itself.
- On macOS, when Metal has a lot to say about shaders that don't compile, the error of `Device.compile` has all of it. Until now, if that was more than 8 KB, the error only said that Metal gave no reason. A `*` between a matrix and a whole number was enough for that.

## 0.3.2 - 2026-12-28

- The experiment with Vulkan also draws on Linux, on x86-64 and ARM64, and so does `ferritin.any`: in a picture in memory, and with `surface` in a window of X11 that the program opened by itself, also with Wayland if Xwayland shows it. Ferritin opens no windows there yet, so `window` fails, and there are no keys and no mouse. A program also starts on a PC without Vulkan, where `open` fails. So far it was only tried with Vulkan that draws with the processor, and on x86-64 only by the tests.
- The example `guest` draws in a window of another program, on Linux and Windows.
- Textures can have 16 bits for each part with Vulkan and `ferritin.any` too, as they can on macOS: `R16` and `Rg16` for films with 10 bits or more, and `Rgba16Float`, which can be drawn on and holds light brighter than white. `write_shorts` and `write_samples` fill them. With Vulkan, `R16` and `Rg16` depend on the chip, and making one fails if it has none.
- Windows can show light brighter than white with `ferritin.any` and with Vulkan on Windows, on screens for HDR: `window_with` and `surface_with` take `Showing { bright: true }`. `white` says how much light white is there, to multiply by, as Windows lets people choose that. It's always 1 on macOS. `brightness` says how many times brighter than white the screen can be, as `ferritin.Window` does. On Windows `window_with` fails where the screen or the driver can't, and on Linux always. If HDR is turned off on Windows while such a window is open, `begin` fails until it's on again. The example `any_light` shows it.

## 0.3.1 - 2026-12-27

- Textures can have smaller copies of themselves, or mipmaps, on macOS, so that they don't flicker where they're drawn small. `texture_with` makes such a texture, with `Extra { smaller: true }`, and `fill_smaller` fills the copies after the texture was written or drawn on. A shader reads them if its sampler has a `mip_filter`. Other textures stay as they were.
- The same on Windows, with Vulkan, and with `ferritin.any` on macOS and Windows. With Vulkan, the smooth samplers read the copies and mix the two that fit best, and those for the nearest pixel don't. `Device.compile` in `ferritin.any` says how a shader chooses on each system.
- On macOS, a program that writes to several buffers and textures for each picture takes less of the processor. Writes of less than 1 MB now wait for the next frame that is finished, and go to the chip together with it. What a frame shows stays the same.
- The same on Windows, with Vulkan and `ferritin.any`: there, five small writes for each picture took about as much of the processor as the rest of a small program, and now nearly nothing.

## 0.3.0 - 2026-12-27

- A program for Windows that uses Vulkan or `ferritin.any` now also starts on a PC without Vulkan. There, `open` and `open_vulkan` fail with an `Error`, so that the program can draw in another way. Until now Windows didn't even start it.
- `ferritin.any` can draw in a window that the program opened by itself, with `Device.surface` and `Surface`: in a `HWND` on Windows, and with a layer on macOS. That and everything else but its own windows can be done in any thread, one at a time.
- A frame can have eight textures at a time with Vulkan and `ferritin.any`, where it had four, next to its four buffers. Shaders for 0.2.0 stay as they are: only textures 4 to 7 are new, and `Device.compile` says where SPIR-V finds them. `ferritin.any.MOST` is now two constants, `MOST_TEXTURES` and `MOST_BUFFERS`, and a program that uses it has to change to one of those.
- Pictures and textures with Vulkan and `ferritin.any` can be as big as the chip takes, up to 16384 pixels wide and high, where 4096 was the most. `most_pixels` says how many that is: 4096 with a few old chips, so ask before making a bigger one.
- On macOS, a surface that was resized while a window showed it no longer keeps its memory after `close`.

## 0.2.0 - 2026-12-26

- The package is called `ferritin` now. Until now it was `ichor`, as are other projects in Blood. A program that uses it has to change the name in its `package.blood`, in its code, and in `allow_callbacks`, where it's `ferritin_window_closing`. It's at https://github.com/sithtoast/ferritin.
- `draw_many` and `draw_indexed_many` draw the same thing many times with one call, and there's an example with ten thousand cubes.
- `pipeline_with` makes pipelines that mix a colour with what's there, for glass, smoke, soft edges and light, with depth or without. There's an example with smoke and sparks.
- Textures with 16 bits: `R16` and `Rg16`, for films with 10 bits or more, and `Rgba16Float`, which can be drawn on and holds light brighter than white. `write_shorts` and `write_samples` fill them. There's an example with lamps.
- Windows can show light brighter than white on screens for HDR, with a surface of `Rgba16Float`. `Window.brightness` says how bright that can be.
- The experiment with Vulkan, on Windows only, also draws: `open_vulkan` draws triangles in a window or in a picture in memory, with shaders in SPIR-V. The window hears the keys and the mouse, with the same events as on macOS. Shaders can read up to four textures, which are written and drawn on as with Metal, and up to four buffers. Depth, mixing colours and drawing many copies work as with Metal too. The examples are `vulkan`, `vulkan_picture`, `vulkan_glow`, `vulkan_cube` and `vulkan_smoke`.
- `ferritin.any` has one set of names for macOS and Windows, over Metal and that experiment, so that a program is the same for both, but for its shaders. The example `any_cube` is the cube.

## 0.1.0 - 2026-12-26

The first release, for macOS.

- Draws triangles with Metal, in a window or in a picture in memory.
- Textures of one, two or four bytes a pixel, which can be replaced for each frame, whole or in part.
- Textures can be drawn on, with depth or without, and then used like any other.
- Buffers for what is too big to hand over with each draw, which can be replaced for each frame, whole or in part, and triangles that share corners.
- Depth, so that what's behind something else stays hidden.
- Keys and the mouse: what was done with them, in order, and what is held. The mouse can be locked, to look around with it, or hidden.
- Text with accents that take two keys, and in languages like Japanese, with what isn't finished yet.
- Other threads than the first can draw, and what they draw shows without more work. Only windows are for the first.
- Examples: a triangle that turns, two cubes that go through each other and can be turned, fire in 256 colours, triangles that glow, and one to write in.
- An experiment with Vulkan, on Windows only: `vulkan_clear` clears a picture in memory and gives its pixels.
