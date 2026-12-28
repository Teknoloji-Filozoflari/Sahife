<script setup lang="ts">
import { BRAND_MARK } from '@/lib/brand-mark'

withDefaults(defineProps<{ size?: number }>(), { size: 24 })
</script>

<template>
  <svg xmlns="http://www.w3.org/2000/svg" :width="size" :height="size" viewBox="0 0 24 24" aria-hidden="true">
    <!-- BRAND_COLORS spelled out, since Tailwind only finds whole class names. -->
    <path v-for="page in BRAND_MARK.pages" :key="page" :d="page" class="fill-[#0f766e] dark:fill-[#5eead4]" />
    <path :d="BRAND_MARK.turningPage" class="fill-[#d97706] dark:fill-[#fbbf24]" />
  </svg>
</template>
