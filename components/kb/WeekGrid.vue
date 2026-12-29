<template>
	<view class="week">
		<view class="head" :style="{ gridTemplateColumns: columns }">
			<text class="month">{{ dated ? dates[0].date.getMonth() + 1 + '月' : '' }}</text>
			<view v-for="day in dates" :key="day.day" class="day" :class="{ slim: slim(day.day) }">
				<text class="day-name">{{ slim(day.day) ? day.label.slice(1) : day.label }}</text>
				<text v-if="dated" class="day-date" :class="{ today: day.iso === todayIso }">{{ day.date.getDate() }}</text>
			</view>
		</view>
		<scroll-view scroll-y class="scroll" :show-scrollbar="false">
			<view class="grid" :style="{ gridTemplateColumns: columns, gridTemplateRows: rows }">
				<view v-for="n in sections" :key="'t' + n" class="time" :style="{ gridRow: line(n) }">
					<text class="time-no">{{ n }}</text>
					<text v-if="classTimes[n - 1]" class="time-at">{{ classTimes[n - 1].start }}</text>
					<text v-if="classTimes[n - 1]" class="time-at">{{ classTimes[n - 1].end }}</text>
				</view>
				<view v-for="n in sections" :key="'r' + n" class="rule" :class="{ last: breaks.includes(n) || n === sections }" :style="{ gridRow: line(n) }" />
				<view v-for="day in 7" :key="'c' + day" class="divider" :style="{ gridRow: '1 / -1', gridColumn: day + 1 }" />
				<template v-if="live">
					<template v-for="day in 7" :key="'d' + day">
						<view v-for="n in sections" :key="day + '-' + n" class="slot" :class="{ picked: picked === day + '-' + n }" :style="{ gridRow: line(n), gridColumn: day + 1 }" @click="pick(day, n)">
							<view v-if="picked === day + '-' + n" class="slot-add"><view class="ico i-plus" /></view>
						</view>
					</template>
				</template>
				<view v-for="block in blocks" :key="block.course.id + block.other" class="block" :class="['tone' + (colors[block.course.name] || 0), { other: block.other, tight: block.lanes > 1 }]"
					:style="{ gridRow: line(block.course.startSection) + ' / ' + (line(block.course.endSection) + 1), gridColumn: block.course.day + 1, width: block.lanes > 1 ? '50%' : '100%', marginLeft: block.lane ? '50%' : 0 }"
					role="button" :tabindex="live ? 0 : -1" :aria-label="describe(block)" hover-class="press" @click="$emit('open', block.ids)">
					<view class="block-in">
						<text class="block-name" :style="{ '-webkit-line-clamp': block.nameLines }">{{ block.course.name }}</text>
						<text v-if="block.room.main" class="block-room">{{ block.room.main }}</text>
						<text v-if="block.room.sub && block.span > 1 && block.lanes === 1" class="block-sub" :style="{ '-webkit-line-clamp': block.span === 2 ? 1 : 3 }">{{ block.room.sub }}</text>
						<text v-if="block.other" class="block-off">非本周</text>
						<text v-if="block.more" class="block-more">+{{ block.more }}</text>
					</view>
				</view>
				<view v-if="marker" class="now" aria-hidden="true" :style="{ gridRow: line(marker.section), gridColumn: marker.day + 1 }"><view class="now-line" :style="{ top: marker.at + '%' }" /></view>
			</view>
		</scroll-view>
	</view>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { layoutDay, slotText, splitRoom } from '@/utils/courses.js'
import { isoOf, weekDates, weekdayOf } from '@/utils/dates.js'
import { minutesOf } from '@/utils/agenda.js'
import { longBreaks, parseClock } from '@/utils/times.js'

const props = defineProps({ courses: { type: Array, required: true }, colors: { type: Object, required: true }, week: { type: Number, required: true }, termStart: { type: String, default: '' }, classTimes: { type: Array, required: true }, sections: { type: Number, required: true }, showOther: Boolean, now: { type: Date, required: true }, live: Boolean })
const emit = defineEmits(['open', 'add'])
const picked = ref('')
watch(() => [props.live, props.week], () => { picked.value = '' })

const dated = computed(() => !!props.termStart)
const dates = computed(() => weekDates(props.termStart, props.week, props.now))
const todayIso = computed(() => isoOf(props.now))
const breaks = computed(() => longBreaks(props.classTimes).filter(n => n < props.sections))
// 每个长间隔（午休、晚饭）占一条窄轨道，所以行号要错开。
const line = section => section + breaks.value.filter(n => n < section).length
const rows = computed(() => {
	const tracks = []
	for (let n = 1; n <= props.sections; n++) { tracks.push('minmax(46px, 1fr)'); if (breaks.value.includes(n)) tracks.push('9px') }
	return tracks.join(' ')
})
const blocks = computed(() => {
	const list = []
	for (let day = 1; day <= 7; day++) list.push(...layoutDay(props.courses, day, props.week, props.showOther))
	return list.map(block => {
		const span = block.course.endSection - block.course.startSection + 1
		return { ...block, span, room: splitRoom(block.course.room), nameLines: span === 1 ? 1 : span === 2 ? 3 : 4 + (span - 3) * 2 }
	})
})
const busy = computed(() => new Set(blocks.value.map(block => block.course.day)))
// 没课的周末收窄，把宽度让给有课的日子。
const slim = day => day > 5 && !busy.value.has(day) && !picked.value.startsWith(day + '-')
const columns = computed(() => '34px ' + [1, 2, 3, 4, 5, 6, 7].map(day => slim(day) ? '24px' : 'minmax(0, 1fr)').join(' '))
const marker = computed(() => {
	const day = weekdayOf(props.now), date = dates.value[day - 1]
	if (!dated.value || date.iso !== todayIso.value) return null
	const minute = minutesOf(props.now), times = props.classTimes
	const index = times.findIndex(slot => minute < parseClock(slot.end))
	if (index < 0 || !times.length || minute < parseClock(times[0].start)) return null
	const start = parseClock(times[index].start), end = parseClock(times[index].end)
	return { day, section: index + 1, at: Math.max(0, (minute - start) / (end - start) * 100) }
})
const describe = block => [block.course.name, slotText(block.course), block.course.room, block.other ? '非本周' : '', block.ids.length > 1 ? '同一时间有 ' + block.ids.length + ' 门课' : ''].filter(Boolean).join('，')
function pick(day, section) {
	const key = day + '-' + section
	if (picked.value === key) { picked.value = ''; emit('add', { day, section }) } else picked.value = key
}
</script>

<style lang="scss" scoped>
.week { display: flex; flex-direction: column; height: 100%; }
.head { display: grid; flex-shrink: 0; align-items: center; height: 50px; padding-right: 4px; border-bottom: 1px solid var(--line-strong); }
.month { color: var(--muted); font-size: 12px; text-align: center; }
.day { min-width: 0; text-align: center; }
.day-name, .day-date { display: block; line-height: 1.2; }
.day-name { color: var(--muted); font-size: 12px; }
.day-date { position: relative; width: 26px; height: 24px; margin: 1px auto 0; font-size: 15px; font-weight: 600; line-height: 24px; }
.slim .day-date { width: 24px; font-size: 13px; font-weight: 400; color: var(--muted); }
/* 今天：红笔圈一下 */
.day-date.today { color: var(--now); font-weight: 700; }
.day-date.today::after { content: ''; position: absolute; top: -1px; right: -4px; bottom: -1px; left: -4px; border: 1.8px solid var(--now); border-radius: 52% 46% 55% 44% / 58% 50% 52% 46%; transform: rotate(-7deg); }
.scroll { flex: 1; height: 0; }
.grid { position: relative; display: grid; height: 100%; padding-right: 4px; box-sizing: border-box; }
.time { grid-column: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; }
.time-no { font-size: 13px; font-weight: 600; line-height: 1.2; }
.time-at { color: var(--muted); font-size: 10px; line-height: 1.3; }
.rule { grid-column: 1 / -1; border-bottom: 1px solid var(--line); }
.rule.last { border-bottom-color: var(--line-strong); }
.divider { border-left: 1px solid var(--line); pointer-events: none; }
.slot { padding: 2px; box-sizing: border-box; }
.slot-add { display: flex; align-items: center; justify-content: center; height: 100%; border: 1.5px dashed var(--brand); border-radius: 7px; box-sizing: border-box; background: var(--brand-soft); color: var(--brand); }
.block { position: relative; min-width: 0; padding: 1.5px; box-sizing: border-box; }
.block-in { position: relative; height: 100%; padding: 5px 4px 4px 5px; overflow: hidden; border-radius: 7px; box-sizing: border-box; background: var(--fill); color: var(--text); }
.block-name { display: -webkit-box; overflow: hidden; font-size: 12px; font-weight: 600; line-height: 1.28; word-break: break-all; -webkit-box-orient: vertical; }
.block-room { display: block; margin-top: 3px; font-size: 12px; font-weight: 700; line-height: 1.2; word-break: break-all; }
.block-sub { display: -webkit-box; overflow: hidden; -webkit-box-orient: vertical; margin-top: 1px; font-size: 10px; line-height: 1.25; opacity: .86; word-break: break-all; }
.tight .block-in { padding: 4px 2px 2px 3px; }
.tight .block-name, .tight .block-room { font-size: 10px; }
.block-more { position: absolute; right: 2px; bottom: 2px; padding: 0 4px; border-radius: 6px; background: var(--now); color: #fff; font-size: 10px; font-weight: 600; }
.dark .block-more { color: #2b0f0a; }
.other .block-in { background: var(--bg); border: 1px dashed var(--line-strong); color: var(--muted); }
.other .block-name { font-weight: 400; }
.other .block-room { font-weight: 400; }
.block-off { display: block; margin-top: 2px; font-size: 10px; }
.now { position: relative; pointer-events: none; }
.now-line { position: absolute; right: 0; left: 0; height: 2px; margin-top: -1px; background: var(--now); }
.now-line::before { content: ''; position: absolute; top: -3px; left: -3px; width: 8px; height: 8px; border-radius: 50%; background: var(--now); }
@media (min-width: 760px) {
	.head, .grid { padding-right: 0; }
	.block-in { padding: 8px 10px; }
	.block-name { font-size: 14px; } .block-room { font-size: 14px; } .block-sub, .block-off { font-size: 12px; }
	.time-at { font-size: 11px; }
	.tight .block-in { padding: 6px 7px; } .tight .block-name, .tight .block-room { font-size: 12px; }
}
</style>
