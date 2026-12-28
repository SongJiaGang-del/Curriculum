<template>
	<view v-if="show" class="sheet-wrap" @touchmove.self.prevent>
		<view class="sheet-mask" aria-hidden="true" @click="$emit('close')" />
		<view class="sheet" role="dialog" aria-modal="true" :aria-label="label">
			<view class="sheet-head">
				<text class="sheet-title ellipsis">{{ label }}</text>
				<view class="iconbtn" role="button" tabindex="0" aria-label="关闭" hover-class="press" @click="$emit('close')"><view class="ico i-close" /></view>
			</view>
			<scroll-view scroll-y class="sheet-scroll"><view class="sheet-body"><slot /></view></scroll-view>
			<view v-if="$slots.foot" class="sheet-foot"><slot name="foot" /></view>
		</view>
	</view>
</template>

<script setup>
defineProps({ show: Boolean, label: { type: String, default: '' } })
defineEmits(['close'])
</script>

<style lang="scss" scoped>
.sheet-wrap { position: fixed; z-index: 60; top: 0; right: 0; bottom: 0; left: 0; display: flex; align-items: flex-end; justify-content: center; }
.sheet-mask { position: absolute; top: 0; right: 0; bottom: 0; left: 0; background: var(--mask); animation: fade .18s ease-out; }
.sheet { position: relative; display: flex; flex-direction: column; width: 100%; max-width: 520px; max-height: 86vh; border-radius: 20px 20px 0 0; background: var(--bg); animation: up .24s cubic-bezier(.2, .8, .3, 1); }
.sheet-head { display: flex; align-items: center; flex-shrink: 0; padding: 8px 8px 0 20px; }
.sheet-title { flex: 1; min-width: 0; font-size: 17px; font-weight: 700; }
.sheet-scroll { max-height: 64vh; }
.sheet-body { padding: 8px 20px 20px; }
.sheet-foot { flex-shrink: 0; padding: 10px 20px 16px; padding-bottom: calc(16px + env(safe-area-inset-bottom)); }
@media (min-width: 760px) { .sheet-wrap { align-items: center; } .sheet { border-radius: 20px; } }
@keyframes fade { from { opacity: 0; } }
@keyframes up { from { transform: translateY(40px); opacity: 0; } }
@media (prefers-reduced-motion: reduce) { .sheet, .sheet-mask { animation: none; } }
</style>
