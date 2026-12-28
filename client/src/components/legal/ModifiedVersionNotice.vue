<script setup lang="ts">
import { MODIFIED_ON, MODIFIED_VERSION_NOTICE, UPSTREAM_REPOSITORY_URL } from '@/lib/brand'
</script>

<!-- Required by ADDITIONAL_TERMS.md, which fixes the wording, so it stays in English in every language. -->
<template>
  <div class="space-y-1 rounded-md border border-border bg-muted p-3 text-foreground" lang="en" dir="ltr">
    <p class="font-medium">{{ MODIFIED_VERSION_NOTICE }}</p>
    <p>
      Last modified: <time :datetime="MODIFIED_ON">{{ MODIFIED_ON }}</time>
    </p>
    <p>
      Original project:
      <a
        :href="UPSTREAM_REPOSITORY_URL"
        target="_blank"
        rel="noopener noreferrer"
        class="break-all text-primary underline-offset-4 hover:underline focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >{{ UPSTREAM_REPOSITORY_URL }}</a
      >
    </p>
  </div>
</template>
