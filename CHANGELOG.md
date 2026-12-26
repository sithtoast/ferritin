# Changelog

## Unreleased

- Draws triangles with Metal, in a window or in a picture in memory.
- Textures of one, two or four bytes a pixel, which can be replaced for each frame, whole or in part.
- Buffers for what is too big to hand over with each draw, which can be replaced for each frame, whole or in part, and triangles that share corners.
- Depth, so that what's behind something else stays hidden.
- Keys and the mouse: what was done with them, in order, and what is held. The mouse can be locked, to look around with it, or hidden.
- Text with accents that take two keys, and in languages like Japanese, with what isn't finished yet.
- Other threads than the first can draw, and what they draw shows without more work. Only windows are for the first.
- Examples: a triangle that turns, two cubes that go through each other and can be turned, fire in 256 colours, and one to write in.
- An experiment with Vulkan, on Windows only: `open_vulkan` draws triangles in a picture in memory, with shaders in SPIR-V, and `vulkan_clear` only clears one.
