# What Ferritin calls of Vulkan on Windows. ferritin-vulkan.lib beside this is made from it:
#   clang -c --target=x86_64-pc-windows-msvc -mno-incremental-linker-compatible ferritin-vulkan.s -o ferritin-vulkan.o
#   llvm-lib /out:ferritin-vulkan.lib ferritin-vulkan.o
# The long option leaves out the time, so that the same source gives the same library.
#
# Each function is one jump to an address in a table, as in a library for a DLL. But Windows fills that kind of table before
# a program starts, and doesn't start it if the DLL isn't there. This one is filled by `vk_find_all` in src/vulkan.blood.
# Until then each function only answers -3, Vulkan's "couldn't start".
#
# After those are four jumps for DXGI, which says how bright a screen can be. Its functions have no names: what it hands out
# starts with the address of a table of them, and each is known by its place there.

    .macro vk name
    .text
    .globl ferritin_\name
ferritin_\name:
    jmpq *at_\name(%rip)
    .section .rdata,"dr"
name_\name:
    .asciz "\name"
    .data
    .quad name_\name
at_\name:
    .quad none
    .endm

    .text
none:
    movl $-3, %eax
    ret
# Where the table is: for each function the address of its name, then its own. It ends with a 0.
    .globl ferritin_vulkan_table
ferritin_vulkan_table:
    leaq table(%rip), %rax
    ret
    .data
    .p2align 3
table:

    vk vkAcquireNextImageKHR
    vk vkAllocateCommandBuffers
    vk vkAllocateDescriptorSets
    vk vkAllocateMemory
    vk vkBeginCommandBuffer
    vk vkBindBufferMemory
    vk vkBindImageMemory
    vk vkCmdBeginRenderPass
    vk vkCmdBindDescriptorSets
    vk vkCmdBindIndexBuffer
    vk vkCmdBindPipeline
    vk vkCmdBlitImage
    vk vkCmdClearColorImage
    vk vkCmdCopyBuffer
    vk vkCmdCopyBufferToImage
    vk vkCmdCopyImageToBuffer
    vk vkCmdDispatch
    vk vkCmdDraw
    vk vkCmdDrawIndexed
    vk vkCmdEndRenderPass
    vk vkCmdFillBuffer
    vk vkCmdPipelineBarrier
    vk vkCmdPushConstants
    vk vkCmdSetScissor
    vk vkCmdSetViewport
    vk vkCreateBuffer
    vk vkCreateCommandPool
    vk vkCreateComputePipelines
    vk vkCreateDescriptorPool
    vk vkCreateDescriptorSetLayout
    vk vkCreateDevice
    vk vkCreateFence
    vk vkCreateFramebuffer
    vk vkCreateGraphicsPipelines
    vk vkCreateImage
    vk vkCreateImageView
    vk vkCreateInstance
    vk vkCreatePipelineLayout
    vk vkCreateRenderPass
    vk vkCreateSampler
    vk vkCreateSemaphore
    vk vkCreateShaderModule
    vk vkCreateSwapchainKHR
    vk vkCreateWin32SurfaceKHR
    vk vkDestroyBuffer
    vk vkDestroyCommandPool
    vk vkDestroyDescriptorPool
    vk vkDestroyDescriptorSetLayout
    vk vkDestroyDevice
    vk vkDestroyFence
    vk vkDestroyFramebuffer
    vk vkDestroyImage
    vk vkDestroyImageView
    vk vkDestroyInstance
    vk vkDestroyPipeline
    vk vkDestroyPipelineLayout
    vk vkDestroyRenderPass
    vk vkDestroySampler
    vk vkDestroySemaphore
    vk vkDestroyShaderModule
    vk vkDestroySurfaceKHR
    vk vkDestroySwapchainKHR
    vk vkEndCommandBuffer
    vk vkEnumeratePhysicalDevices
    vk vkFreeCommandBuffers
    vk vkFreeMemory
    vk vkGetBufferMemoryRequirements
    vk vkGetDeviceQueue
    vk vkGetFenceStatus
    vk vkGetImageMemoryRequirements
    vk vkGetPhysicalDeviceFormatProperties
    vk vkGetPhysicalDeviceMemoryProperties
    vk vkGetPhysicalDeviceProperties
    vk vkGetPhysicalDeviceQueueFamilyProperties
    vk vkGetPhysicalDeviceSurfaceCapabilitiesKHR
    vk vkGetPhysicalDeviceSurfaceFormatsKHR
    vk vkGetPhysicalDeviceSurfaceSupportKHR
    vk vkGetSwapchainImagesKHR
    vk vkMapMemory
    vk vkQueuePresentKHR
    vk vkQueueSubmit
    vk vkQueueWaitIdle
    vk vkResetDescriptorPool
    vk vkResetFences
    vk vkUpdateDescriptorSets
    vk vkWaitForFences

    .data
    .quad 0

    .macro com name place
    .text
    .globl ferritin_com_\name
ferritin_com_\name:
    movq (%rcx), %rax
    jmpq *8*\place(%rax)
    .endm

# IUnknown's QueryInterface and Release, what IDXGIFactory's EnumAdapters and IDXGIAdapter's EnumOutputs both are, and
# IDXGIOutput6's GetDesc1.
    com ask 0
    com release 2
    com next 7
    com about 27
