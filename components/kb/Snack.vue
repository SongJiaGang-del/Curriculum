<template>
	<view v-if="snack.text" :key="snack.key" class="snack" :class="{ raised }" role="status" aria-live="polite">
		<text class="snack-text">{{ snack.text }}</text>
		<view v-if="snack.action" class="snack-action" role="button" tabindex="0" hover-class="press" @click="act">{{ snack.action }}</view>
	</view>
</template>

<script setup>
import { attempt, hush, snack } from '@/utils/ui.js'
defineProps({ raised: Boolean })
function act() { const run = snack.run; hush(); if (run) attempt(run) }
</script>

<style lang="scss" scoped>
.snack { position: fixed; z-index: 90; right: 16px; bottom: 24px; bottom: calc(24px + env(safe-area-inset-bottom)); left: 16px; display: flex; align-items: center; max-width: 520px; min-height: 48px; margin: 0 auto; padding: 4px 8px 4px 16px; box-sizing: border-box; border-radius: 12px; background: #1d2b26; color: #eef5f1; box-shadow: var(--shadow); animation: rise .2s ease-out; }
.snack.raised { bottom: 84px; bottom: calc(84px + env(safe-area-inset-bottom)); }
.dark .snack { background: #e6eee9; color: #18231f; }
.snack-text { flex: 1; padding: 8px 8px 8px 0; font-size: 14px; line-height: 1.5; }
.snack-action { flex-shrink: 0; min-width: 44px; padding: 0 12px; color: #8fdcbf; font-size: 15px; font-weight: 600; line-height: 44px; text-align: center; }
.dark .snack-action { color: #0f5b45; }
@keyframes rise { from { opacity: 0; transform: translateY(12px); } }
@media (prefers-reduced-motion: reduce) { .snack { animation: none; } }
</style>
