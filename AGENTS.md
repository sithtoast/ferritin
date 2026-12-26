`ichor`: Metal from Blood, with no C. See README.md for what it does. `blood guide` explains the language.

- There is no C or Objective-C here, and it stays that way.
- MIT. Don't copy code from GPL projects, also not from Blibbed (GPL-2.0) or Bloodamp (GPL-3.0).
- macOS draws with Metal. Vulkan is an experiment for Windows only, in `src/vulkan.blood`. No MoltenVK, and no Linux until asked.
- Only `src/mac.blood` declares calls to macOS. A new one is `priv`, marked `@target(os: "macos")`, and its symbol goes in `package.blood`. What calls it leaves first if `std.os.target()` isn't macOS, so that programs for other systems still compile: check with `blood build ichor.examples.triangle.main --target linux-x64 --emit ir -o DIR`.
- Only `src/vulkan.blood` declares calls to Windows, in the same way: `priv`, marked `@target(os: "windows")`, with the symbol in `package.blood`. One of Vulkan's also goes in `lib/vulkan-1.def`, which `lib/vulkan-1.lib` is made from: `llvm-lib /def:vulkan-1.def /machine:x64 /out:vulkan-1.lib`, in `lib`. Change and commit both together. The numbers in `src/vulkan_tests.blood` are `src/vulkan_tests.spvasm`, and also change together.
- A function that macOS calls says `needs { Mac }`. It can't have a `provide`: that works in this workspace, but Blood refuses it in a package that another project fetches. After a change to one, or to `package.blood`, build a project that fetches this with `.Git`. `BLOOD_PKG_ALLOW_LOCAL=1` lets that be a `file://` clone.
- What a caller has to release is a `linear struct` with a `close`. No autorelease pool stays open between two calls of a program: retain what has to last.
- After a change, run `MTL_DEBUG_LAYER=1 blood test` and `blood lint`, and before a push `tools/check`, which also builds the examples and a project that fetches this. After one to `src/window.blood` or `Surface`, also open an example, and check closing it, Quit, resizing, minimizing and hiding.
- After a change to how textures are written, also time it: a picture for each frame shouldn't cost more than copying it does.
- Add what a user would notice to CHANGELOG.md, under **Unreleased**, in the same commit.
- `.github/workflows/blood.yml` runs `tools/check` each day with the newest Blood and with the one that README.md names. When README.md names another, change `KNOWN` there too.
- To release: move Unreleased under a new version and date, set the same version in `package.blood` and in README.md's example, commit, and tag it `vX.Y.Z`. Until 1.0, the middle number goes up if a program that uses this has to change. There are no build numbers. Commit, push and release only when asked.
