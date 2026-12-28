<template>
	<view>
		<view class="ask">今天是{{ now.getMonth() + 1 }}月{{ now.getDate() }}日{{ WEEKDAYS[weekdayOf(now) - 1] }}，学校里是第几周？</view>
		<view class="grid" role="radiogroup" aria-label="今天是第几周">
			<view v-for="n in 20" :key="n" class="chip num" :class="{ on: week === n }" role="radio" tabindex="0" :aria-checked="week === n" :aria-label="'第' + n + '周'" hover-class="press" @click="$emit('update:value', termStartFor(now, n))">{{ n }}</view>
		</view>
		<picker mode="date" :value="value || isoOf(now)" @change="event => $emit('update:value', isoOf(mondayOf(parseIso(event.detail.value) || now)))">
			<view class="group"><view class="cell"><view class="cell-main">第 1 周的周一<text class="small muted">还没开学，或者记得开学日期，就从这里选</text></view><text class="cell-value strong">{{ value ? monday : '选择日期' }}</text><view class="ico i-right" /></view></view>
		</picker>
	</view>
</template>

<script setup>
import { computed } from 'vue'
import { isoOf, mondayOf, parseIso, termStartFor, weekNumber, WEEKDAYS, weekdayOf } from '@/utils/dates.js'
const props = defineProps({ value: { type: String, default: '' }, now: { type: Date, required: true } })
defineEmits(['update:value'])
const week = computed(() => weekNumber(props.now, props.value))
const monday = computed(() => { const date = mondayOf(parseIso(props.value)); return date.getFullYear() + '年' + (date.getMonth() + 1) + '月' + date.getDate() + '日' })
</script>

<style lang="scss" scoped>
.ask { padding: 0 4px 12px; font-size: 17px; font-weight: 600; }
.grid { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); grid-gap: 8px; margin-bottom: 14px; }
.num { min-width: 0; min-height: 46px; margin: 0; padding: 0; background: var(--surface); font-weight: 600; }
.num.on { background: var(--brand); }
</style>
