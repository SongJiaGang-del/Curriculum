<template>
	<Sheet :show="!!course" :label="course ? course.name : ''" @close="$emit('close')">
		<template v-if="course">
			<view v-if="stack.length > 1" class="seg stack" role="tablist">
				<view v-for="item in stack" :key="item.id" class="seg-item ellipsis" :class="{ on: item.id === course.id }" role="tab" tabindex="0" :aria-selected="item.id === course.id" @click="chosen = item.id">{{ item.name }}</view>
			</view>
			<Plate :value="course.room" compact />
			<view class="facts">
				<view class="fact"><view class="ico i-clock" /><view><text class="fact-main">{{ slotText(course) }}</text><text class="muted">{{ clock ? '　' + clock.startText + '–' + clock.endText : '　作息表里没有这一节' }}</text></view></view>
				<view v-if="course.teacher" class="fact"><view class="ico i-mine" /><text class="fact-main">{{ course.teacher }}</text></view>
				<view class="fact"><view class="ico i-calendar" /><view class="fact-weeks"><text class="fact-main">{{ formatWeeks(course.weeks, '每周都上') }}</text>
					<view v-if="course.weeks.length" class="dots" aria-hidden="true"><view v-for="n in total" :key="n" class="dot" :class="{ on: course.weeks.includes(n), now: n === current }">{{ n }}</view></view>
				</view></view>
				<view v-if="course.note" class="fact"><view class="ico i-edit" /><text class="fact-main note">{{ course.note }}</text></view>
			</view>
			<view v-for="item in clashes" :key="item.course.id" class="notice bad clash"><view class="ico i-warn" /><text>和「{{ item.course.name }}」时间冲突（{{ formatWeeks(item.weeks, '每周') }}）</text></view>
			<template v-if="siblings.length">
				<view class="group-title">这门课的其他时间</view>
				<view class="group">
					<view v-for="item in siblings" :key="item.id" class="cell" role="button" tabindex="0" hover-class="press" @click="chosen = item.id">
						<view class="cell-main"><text>{{ slotText(item) }}</text><text class="small muted">{{ [formatWeeks(item.weeks, '每周'), item.room].filter(Boolean).join('　') }}</text></view><view class="ico i-right" />
					</view>
				</view>
			</template>
		</template>
		<template #foot>
			<view class="btn-row">
				<view class="btn danger" role="button" tabindex="0" hover-class="press" @click="$emit('remove', course)">删除</view>
				<view class="btn" role="button" tabindex="0" hover-class="press" @click="$emit('edit', course)">编辑</view>
			</view>
		</template>
	</Sheet>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import Sheet from './Sheet.vue'
import Plate from './Plate.vue'
import { clockOf } from '@/utils/agenda.js'
import { conflictsOf, slotText } from '@/utils/courses.js'
import { formatWeeks } from '@/utils/weeks.js'
const props = defineProps({ ids: { type: Array, default: () => [] }, courses: { type: Array, default: () => [] }, classTimes: { type: Array, default: () => [] }, total: { type: Number, default: 16 }, current: { type: Number, default: 0 } })
defineEmits(['close', 'edit', 'remove'])
const chosen = ref('')
watch(() => props.ids, ids => { chosen.value = ids[0] || '' }, { immediate: true })
const course = computed(() => props.ids.length ? props.courses.find(item => item.id === chosen.value) : null)
const stack = computed(() => props.ids.includes(chosen.value) ? props.courses.filter(item => props.ids.includes(item.id)) : [])
const clock = computed(() => course.value && clockOf(course.value, props.classTimes))
const clashes = computed(() => course.value ? conflictsOf(props.courses, course.value) : [])
const siblings = computed(() => course.value ? props.courses.filter(item => item.name === course.value.name && item.id !== course.value.id) : [])
</script>

<style lang="scss" scoped>
.stack { margin-bottom: 14px; }
.facts { margin-top: 16px; }
.fact { display: flex; align-items: flex-start; padding: 8px 2px; }
.fact .ico { width: 20px; height: 20px; margin: 1px 13px 0 0; color: var(--brand); }
.fact-main { font-size: 16px; } .note { white-space: pre-wrap; }
.fact-weeks { flex: 1; min-width: 0; }
.dots { display: grid; grid-template-columns: repeat(auto-fill, minmax(26px, 1fr)); grid-gap: 5px; margin-top: 9px; }
.dot { height: 26px; border-radius: 7px; background: var(--sunken); color: var(--muted); font-size: 12px; line-height: 26px; text-align: center; opacity: .65; }
.dot.on { background: var(--brand); color: var(--on-brand); font-weight: 600; opacity: 1; }
.dot.now { box-shadow: 0 0 0 2px var(--bg), 0 0 0 3.5px var(--now); opacity: 1; }
.clash { margin-top: 10px; }
</style>
