<template>
	<view class="nav">
		<view class="nav-status" />
		<view class="nav-row">
			<view class="iconbtn" role="button" tabindex="0" aria-label="返回" hover-class="press" @click="leave"><view class="ico i-back" /></view>
			<text class="nav-title ellipsis" role="heading" aria-level="1">{{ title }}</text>
			<view class="nav-side"><slot /></view>
		</view>
	</view>
</template>

<script setup>
import { back } from '@/utils/ui.js'
const props = defineProps({ title: { type: String, default: '' }, onLeave: { type: Function, default: null } })
const leave = () => props.onLeave ? props.onLeave() : back()
</script>

<style lang="scss" scoped>
.nav { position: sticky; z-index: 15; top: 0; background: var(--bg); }
.nav-status { height: var(--status-bar-height, 0px); }
.nav-row { display: flex; align-items: center; max-width: 640px; height: 52px; margin: 0 auto; padding: 0 6px; box-sizing: border-box; }
.nav-title { flex: 1; min-width: 0; margin-left: 2px; font-size: 19px; font-weight: 700; }
.nav-side { flex-shrink: 0; }
</style>
