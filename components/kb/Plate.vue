<template>
	<!-- 教室门牌：整个软件里唯一的“大字”，只用来回答“去哪间教室”。 -->
	<view class="plate" :class="{ compact }">
		<view class="plate-frame">
			<view class="screw s1" /><view class="screw s2" /><view class="screw s3" /><view class="screw s4" />
			<text v-if="room.sub" class="plate-sub">{{ room.sub }}</text>
			<text class="plate-main" :class="size">{{ room.main || '教室待定' }}</text>
			<slot />
		</view>
	</view>
</template>

<script setup>
import { computed } from 'vue'
import { splitRoom } from '@/utils/courses.js'
const props = defineProps({ value: { type: String, default: '' }, compact: Boolean })
const room = computed(() => splitRoom(props.value))
const size = computed(() => {
	const length = Array.from(room.value.main || '教室待定').reduce((sum, ch) => sum + (ch.charCodeAt(0) > 255 ? 1.8 : 1), 0)
	return length <= 6 ? 'big' : length <= 11 ? 'mid' : 'long'
})
</script>

<style lang="scss" scoped>
.plate { padding: 7px; border-radius: 12px; background: var(--plate); color: var(--plate-ink); box-shadow: inset 0 1px 0 rgba(255, 255, 255, .2), inset 0 -2px 0 rgba(0, 0, 0, .16), 0 5px 14px rgba(10, 50, 36, .2); }
.plate-frame { position: relative; padding: 18px 22px 17px; border: 1.5px solid var(--plate-line); border-radius: 7px; }
.compact .plate-frame { padding: 12px 20px 13px; }
.screw { position: absolute; width: 6px; height: 6px; border-radius: 50%; background: var(--plate-line); }
.s1 { top: 6px; left: 6px; } .s2 { top: 6px; right: 6px; } .s3 { bottom: 6px; left: 6px; } .s4 { right: 6px; bottom: 6px; }
.plate-sub { display: block; color: var(--plate-muted); font-size: 15px; font-weight: 500; letter-spacing: .04em; }
.plate-main { display: block; font-weight: 700; letter-spacing: .01em; line-height: 1.12; overflow-wrap: anywhere; }
.big { font-size: 62px; } .mid { font-size: 40px; } .long { font-size: 27px; line-height: 1.25; }
.compact .plate-sub { font-size: 13px; }
.compact .big { font-size: 42px; } .compact .mid { font-size: 30px; } .compact .long { font-size: 22px; }
</style>
