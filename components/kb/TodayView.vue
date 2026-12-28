<template>
	<scroll-view scroll-y class="today" :show-scrollbar="false">
		<view class="inner">
			<view class="date"><text class="date-day">{{ now.getMonth() + 1 }}月{{ now.getDate() }}日</text><text class="date-week">{{ WEEKDAYS[weekdayOf(now) - 1] }}{{ weekLabel }}</text></view>

			<template v-if="next">
				<text class="status" :class="{ live: next.state === 'now' }">{{ status }}</text>
				<view role="button" tabindex="0" :aria-label="next.course.name + '，' + next.course.room" hover-class="press" @click="$emit('open', [next.course.id])">
					<Plate :value="next.course.room">
						<view class="hero">
							<text class="hero-name">{{ next.course.name }}</text>
							<text class="hero-time">{{ next.clock ? next.clock.startText + '–' + next.clock.endText : '' }}　{{ sectionText(next.course) }}{{ next.course.teacher ? '　' + next.course.teacher : '' }}</text>
							<view v-if="next.state === 'now'" class="track"><view class="track-in" :style="{ width: progress + '%' }" /></view>
						</view>
					</Plate>
				</view>
			</template>
			<view v-else class="rest"><text class="rest-title">{{ termStart ? '后面没有课了' : '还不知道今天是第几周' }}</text>
				<text class="muted">{{ termStart ? '本学期的课已经全部上完。' : '设好开学日期，这里就会显示下一节课去哪间教室。' }}</text>
				<view v-if="!termStart" class="btn soft rest-btn" role="button" tabindex="0" hover-class="press" @click="$emit('term')">设置本周是第几周</view>
			</view>

			<view v-for="part in parts" :key="part.title">
				<view class="group-title">{{ part.title }}</view>
				<view v-if="part.items.length" class="list">
					<view v-for="item in part.items" :key="item.course.id" class="row" :class="[item.state, 'tone' + (colors[item.course.name] || 0)]" role="button" tabindex="0" hover-class="press" @click="$emit('open', [item.course.id])">
						<view class="row-time"><text class="row-start">{{ item.clock ? item.clock.startText : '第' + item.course.startSection + '节' }}</text><text class="row-end">{{ item.clock ? item.clock.endText : '' }}</text></view>
						<view class="row-mark" />
						<view class="row-main"><text class="row-name">{{ item.course.name }}</text><text class="small muted">{{ [item.course.room || '教室待定', item.course.teacher].filter(Boolean).join('　') }}</text></view>
						<text v-if="item.state === 'done'" class="row-tag">已下课</text><text v-else-if="item.state === 'now'" class="row-tag live">上课中</text>
					</view>
				</view>
				<view v-else class="none">{{ part.empty }}</view>
			</view>
		</view>
	</scroll-view>
</template>

<script setup>
import { computed } from 'vue'
import Plate from './Plate.vue'
import { dayAgenda, durationText, minutesOf, nextClass } from '@/utils/agenda.js'
import { sectionText } from '@/utils/courses.js'
import { addDays, WEEKDAYS, weekdayOf } from '@/utils/dates.js'
const props = defineProps({ schedule: { type: Object, required: true }, classTimes: { type: Array, required: true }, now: { type: Date, required: true }, week: { type: Number, default: null } })
defineEmits(['open', 'term'])
const colors = computed(() => props.schedule.colors), termStart = computed(() => props.schedule.termStart)
const weekLabel = computed(() => props.week === null ? '' : props.week < 1 ? '　还没开学' : '　第' + props.week + '周')
const next = computed(() => nextClass(props.schedule, props.classTimes, props.now))
const status = computed(() => {
	const item = next.value, minute = minutesOf(props.now)
	if (item.state === 'now') return '正在上课，还有 ' + durationText(item.clock.end - minute) + '下课'
	if (!item.offset) return '还有 ' + durationText(item.clock.start - minute) + '上课'
	const day = item.offset === 1 ? '明天' : item.offset === 2 ? '后天' : (item.offset < 7 ? '' : (item.date.getMonth() + 1) + '月' + item.date.getDate() + '日 ') + WEEKDAYS[weekdayOf(item.date) - 1]
	return '下一节课在' + day
})
const progress = computed(() => { const { clock } = next.value; return Math.round((minutesOf(props.now) - clock.start) / (clock.end - clock.start) * 100) })
const parts = computed(() => termStart.value ? [
	{ title: '今天', items: dayAgenda(props.schedule, props.classTimes, props.now, props.now), empty: '今天没有课' },
	{ title: '明天', items: dayAgenda(props.schedule, props.classTimes, addDays(props.now, 1)), empty: '明天没有课' }
] : [])
</script>

<style lang="scss" scoped>
.today { height: 100%; }
.inner { max-width: 600px; margin: 0 auto; padding: 10px 16px 32px; box-sizing: border-box; }
.date { display: flex; align-items: baseline; padding: 4px 4px 14px; }
.date-day { font-size: 24px; font-weight: 700; } .date-week { margin-left: 10px; color: var(--muted); }
.status { display: block; padding: 0 4px 9px; font-weight: 600; } .status.live { color: var(--now); }
.hero { margin-top: 12px; padding-top: 12px; border-top: 1px solid var(--plate-line); }
.hero-name, .hero-time { display: block; } .hero-name { font-size: 19px; font-weight: 600; line-height: 1.4; } .hero-time { margin-top: 3px; color: var(--plate-muted); font-size: 14px; }
.track { height: 4px; margin-top: 13px; overflow: hidden; border-radius: 2px; background: rgba(0, 0, 0, .25); } .track-in { height: 100%; border-radius: 2px; background: var(--plate-ink); }
.rest { padding: 26px 22px; border: 1.5px dashed var(--line-strong); border-radius: 12px; } .rest-title { display: block; margin-bottom: 4px; font-size: 19px; font-weight: 700; } .rest-btn { margin-top: 16px; }
.list { border-radius: 14px; background: var(--surface); }
.row { position: relative; display: flex; align-items: center; min-height: 66px; padding: 10px 14px; box-sizing: border-box; }
.row + .row::before { content: ''; position: absolute; top: 0; right: 0; left: 78px; height: 1px; background: var(--line); }
.row-time { width: 48px; flex-shrink: 0; } .row-start, .row-end { display: block; line-height: 1.35; } .row-start { font-weight: 600; } .row-end { color: var(--muted); font-size: 13px; }
.row-mark { flex-shrink: 0; align-self: stretch; width: 5px; margin: 3px 13px 3px 2px; border-radius: 3px; background: var(--text); opacity: .75; }
.row-main { flex: 1; min-width: 0; } .row-name { display: block; font-size: 16px; font-weight: 600; line-height: 1.4; }
.row-tag { flex-shrink: 0; margin-left: 10px; color: var(--muted); font-size: 13px; } .row-tag.live { color: var(--now); font-weight: 600; }
.row.done .row-start, .row.done .row-name { color: var(--muted); font-weight: 400; } .row.done .row-mark { background: var(--line-strong); }
.none { padding: 16px; border-radius: 14px; background: var(--surface); color: var(--muted); }
</style>
