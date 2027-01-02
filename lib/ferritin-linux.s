# What Ferritin calls of Vulkan and of libxcb on Linux. Each libferritin-vulkan.a below this folder is made from it:
#   clang -c --target=x86_64-linux-gnu ferritin-linux.s -o ferritin-linux.o
#   llvm-ar rcsD linux-x64/libferritin-vulkan.a ferritin-linux.o
#   clang -c --target=aarch64-linux-gnu -Wa,-defsym,ARM64=1 ferritin-linux.s -o ferritin-linux.o
#   llvm-ar rcsD linux-arm64/libferritin-vulkan.a ferritin-linux.o
#
# It does what ferritin-vulkan.s does on Windows: each function is one jump to an address in a table. A program that is linked
# with libvulkan.so.1 itself doesn't start without it. These tables are filled by `vk_find_all` and `vk_find_xcb` in
# src/vulkan.blood. Until then each function only answers -3, Vulkan's "couldn't start".

    .macro to name
    .text
    .p2align 2
    .globl ferritin_\name
    .hidden ferritin_\name
    .type ferritin_\name, %function
ferritin_\name:
    .ifdef ARM64
    adrp x16, at_\name
    ldr x16, [x16, :lo12:at_\name]
    br x16
    .else
    jmpq *at_\name(%rip)
    .endif
    .size ferritin_\name, . - ferritin_\name
    .section .rodata
name_\name:
    .asciz "\name"
    .data
    .quad name_\name
at_\name:
    .quad none
    .endm

# Where a table is: for each function the address of its name, then its own. It ends with a 0.
    .macro table name
    .text
    .p2align 2
    .globl ferritin_\name
    .hidden ferritin_\name
    .type ferritin_\name, %function
ferritin_\name:
    .ifdef ARM64
    adrp x0, \name
    add x0, x0, :lo12:\name
    .else
    leaq \name(%rip), %rax
    .endif
    ret
    .size ferritin_\name, . - ferritin_\name
    .data
    .p2align 3
\name:
    .endm

    .text
    .p2align 2
none:
    .ifdef ARM64
    mov w0, #-3
    .else
    movl $-3, %eax
    .endif
    ret

    table vulkan_table

    to vkAcquireNextImageKHR
    to vkAllocateCommandBuffers
    to vkAllocateDescriptorSets
    to vkAllocateMemory
    to vkBeginCommandBuffer
    to vkBindBufferMemory
    to vkBindImageMemory
    to vkCmdBeginRenderPass
    to vkCmdBindDescriptorSets
    to vkCmdBindIndexBuffer
    to vkCmdBindPipeline
    to vkCmdBlitImage
    to vkCmdClearColorImage
    to vkCmdCopyBuffer
    to vkCmdCopyBufferToImage
    to vkCmdCopyImageToBuffer
    to vkCmdDispatch
    to vkCmdDraw
    to vkCmdDrawIndexed
    to vkCmdEndRenderPass
    to vkCmdFillBuffer
    to vkCmdPipelineBarrier
    to vkCmdPushConstants
    to vkCmdSetScissor
    to vkCmdSetViewport
    to vkCreateBuffer
    to vkCreateCommandPool
    to vkCreateComputePipelines
    to vkCreateDescriptorPool
    to vkCreateDescriptorSetLayout
    to vkCreateDevice
    to vkCreateFence
    to vkCreateFramebuffer
    to vkCreateGraphicsPipelines
    to vkCreateImage
    to vkCreateImageView
    to vkCreateInstance
    to vkCreatePipelineLayout
    to vkCreateRenderPass
    to vkCreateSampler
    to vkCreateSemaphore
    to vkCreateShaderModule
    to vkCreateSwapchainKHR
    to vkCreateXcbSurfaceKHR
    to vkDestroyBuffer
    to vkDestroyCommandPool
    to vkDestroyDescriptorPool
    to vkDestroyDescriptorSetLayout
    to vkDestroyDevice
    to vkDestroyFence
    to vkDestroyFramebuffer
    to vkDestroyImage
    to vkDestroyImageView
    to vkDestroyInstance
    to vkDestroyPipeline
    to vkDestroyPipelineLayout
    to vkDestroyRenderPass
    to vkDestroySampler
    to vkDestroySemaphore
    to vkDestroyShaderModule
    to vkDestroySurfaceKHR
    to vkDestroySwapchainKHR
    to vkEndCommandBuffer
    to vkEnumeratePhysicalDevices
    to vkFreeCommandBuffers
    to vkFreeMemory
    to vkGetBufferMemoryRequirements
    to vkGetDeviceQueue
    to vkGetFenceStatus
    to vkGetImageMemoryRequirements
    to vkGetPhysicalDeviceFormatProperties
    to vkGetPhysicalDeviceMemoryProperties
    to vkGetPhysicalDeviceProperties
    to vkGetPhysicalDeviceQueueFamilyProperties
    to vkGetPhysicalDeviceSurfaceCapabilitiesKHR
    to vkGetPhysicalDeviceSurfaceFormatsKHR
    to vkGetPhysicalDeviceSurfaceSupportKHR
    to vkGetSwapchainImagesKHR
    to vkMapMemory
    to vkQueuePresentKHR
    to vkQueueSubmit
    to vkQueueWaitIdle
    to vkResetDescriptorPool
    to vkResetFences
    to vkUpdateDescriptorSets
    to vkWaitForFences

    .data
    .quad 0

    table xcb_table

    to xcb_configure_window
    to xcb_connect
    to xcb_connection_has_error
    to xcb_create_window
    to xcb_destroy_window
    to xcb_disconnect
    to xcb_generate_id
    to xcb_get_geometry
    to xcb_get_geometry_reply
    to xcb_get_setup
    to xcb_get_window_attributes
    to xcb_get_window_attributes_reply
    to xcb_map_window
    to xcb_setup_roots_iterator
    to xcb_unmap_window

    .data
    .quad 0

# Nothing here runs from the stack.
    .section .note.GNU-stack,"",%progbits
