<template>
	<Sheet :show="show" label="选择周次" @close="$emit('close')">
		<view class="weeks">
			<view v-for="n in total" :key="n" class="week" :class="{ on: n === value, now: n === current }" role="button" tabindex="0" :aria-label="'第' + n + '周，' + (load[n] ? load[n] + ' 节课' : '没有课') + (n === current ? '，本周' : '')" hover-class="press" @click="$emit('pick', n)">
				<text class="week-no">{{ n }}</text>
				<text class="week-load">{{ n === current ? '本周' : load[n] ? load[n] + '节' : '无课' }}</text>
			</view>
		</view>
		<template #foot>
			<view class="btn soft" role="button" tabindex="0" hover-class="press" @click="$emit('term')">本周不是第 {{ current && current > 0 ? current : 1 }} 周？去修改</view>
		</template>
	</Sheet>
</template>

<script setup>
import { computed } from 'vue'
import Sheet from './Sheet.vue'
import { runsInWeek } from '@/utils/courses.js'
const props = defineProps({ show: Boolean, total: { type: Number, default: 16 }, value: { type: Number, default: 1 }, current: { type: Number, default: 0 }, courses: { type: Array, default: () => [] } })
defineEmits(['close', 'pick', 'term'])
const load = computed(() => {
	const result = {}
	for (let week = 1; week <= props.total; week++) result[week] = props.courses.filter(course => runsInWeek(course, week)).reduce((sum, course) => sum + course.endSection - course.startSection + 1, 0)
	return result
})
</script>

<style lang="scss" scoped>
.weeks { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); grid-gap: 8px; }
.week { display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: 56px; border: 1.5px solid transparent; border-radius: 12px; background: var(--surface); }
.week-no { font-size: 18px; font-weight: 700; line-height: 1.2; }
.week-load { color: var(--muted); font-size: 12px; }
.week.now { border-color: var(--now); } .week.now .week-load { color: var(--now); font-weight: 600; }
.week.on { background: var(--brand); color: var(--on-brand); } .week.on .week-load { color: inherit; opacity: .85; }
</style>
