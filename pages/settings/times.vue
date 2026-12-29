<template>
	<view class="app" :class="{ dark: isDark }">
		<NavBar title="上课时间" />
		<view class="body has-bar">
			<view class="group">
				<view v-for="period in PERIODS" :key="period.id" class="cell">
					<view class="cell-main strong">{{ period.label }}</view>
					<picker mode="time" :value="rule[period.startKey]" :disabled="!Number(rule[period.countKey])" @change="event => setRule(period.startKey, event.detail.value)"><view class="time" :class="{ off: !Number(rule[period.countKey]) }">{{ Number(rule[period.countKey]) ? rule[period.startKey] : '没有课' }}</view></picker>
					<view class="mini"><view class="mini-btn" role="button" tabindex="0" :aria-label="period.label + '减少一节'" hover-class="press" @click="step(period.countKey, -1, 0, 12)"><view class="ico i-minus" /></view><text class="mini-value">{{ rule[period.countKey] }} 节</text><view class="mini-btn" role="button" tabindex="0" :aria-label="period.label + '增加一节'" hover-class="press" @click="step(period.countKey, 1, 0, 12)"><view class="ico i-plus" /></view></view>
				</view>
				<view class="cell"><view class="cell-main strong">每节课</view><view class="mini"><view class="mini-btn" role="button" tabindex="0" aria-label="每节课减少 5 分钟" hover-class="press" @click="step('classMin', -5, 5, 240)"><view class="ico i-minus" /></view><text class="mini-value">{{ rule.classMin }} 分</text><view class="mini-btn" role="button" tabindex="0" aria-label="每节课增加 5 分钟" hover-class="press" @click="step('classMin', 5, 5, 240)"><view class="ico i-plus" /></view></view></view>
				<view class="cell"><view class="cell-main strong">课间</view><view class="mini"><view class="mini-btn" role="button" tabindex="0" aria-label="课间减少 5 分钟" hover-class="press" @click="step('breakMin', -5, 0, 120)"><view class="ico i-minus" /></view><text class="mini-value">{{ rule.breakMin }} 分</text><view class="mini-btn" role="button" tabindex="0" aria-label="课间增加 5 分钟" hover-class="press" @click="step('breakMin', 5, 0, 120)"><view class="ico i-plus" /></view></view></view>
			</view>
			<view class="group-title">每一节</view>
			<view class="hint tip">和学校不一样就点时间单独改。改上课时间，后面连着的课会一起往后挪；大课间就这样调。</view>
			<view v-if="error" class="notice bad tip"><view class="ico i-warn" /><text>{{ error }}</text></view>
			<view class="group">
				<view v-for="(slot, i) in list" :key="i" class="cell slot" :class="{ gap: breaks.includes(i) }">
					<text class="no">第 {{ i + 1 }} 节</text>
					<picker mode="time" :value="slot.start" @change="event => setStart(i, event.detail.value)"><view class="time">{{ slot.start }}</view></picker><text class="muted dash">–</text>
					<picker mode="time" :value="slot.end" @change="event => setEnd(i, event.detail.value)"><view class="time">{{ slot.end }}</view></picker>
				</view>
			</view>
		</view>
		<view class="bar"><view class="bar-inner"><view class="btn" :class="{ 'is-off': !dirty || !!error }" role="button" tabindex="0" :aria-disabled="!dirty || !!error" hover-class="press" @click="save">{{ dirty ? '保存' : '已保存' }}</view></view></view>
		<Snack raised />
	</view>
</template>

<script setup>
import { computed, reactive, ref } from 'vue'
import { onBackPress } from '@dcloudio/uni-app'
import NavBar from '@/components/kb/NavBar.vue'
import Snack from '@/components/kb/Snack.vue'
import store, { state } from '@/utils/store.js'
import { formatClock, generateClassTimes, longBreaks, parseClock, PERIODS, ruleFor, shiftFrom, validateClassTimes } from '@/utils/times.js'
import { ask, attempt, back, say, usePage } from '@/utils/ui.js'
const { isDark } = usePage()
const copy = value => JSON.parse(JSON.stringify(value))
const rule = reactive(copy(state.rule)), list = ref(copy(state.classTimes)), problem = ref('')
const error = computed(() => problem.value || validateClassTimes(list.value))
const breaks = computed(() => longBreaks(list.value))
const dirty = computed(() => JSON.stringify([list.value, rule]) !== JSON.stringify([state.classTimes, state.rule]))
function setRule(key, value) {
	rule[key] = value
	try { list.value = generateClassTimes(rule); problem.value = '' } catch (reason) { problem.value = reason.message }
}
function step(key, delta, min, max) { const value = Number(rule[key]) + delta; if (value >= min && value <= max) setRule(key, value) }
// 逐节改过之后，上面的开始时间、每节时长也跟着变，保证和下面的列表一致。
function syncRule() { if (!validateClassTimes(list.value)) Object.assign(rule, ruleFor(list.value, rule, true)) }
function setStart(index, value) {
	problem.value = ''
	const moved = shiftFrom(list.value, index, value)
	if (moved.some(slot => !slot.start || !slot.end)) problem.value = '这样会排到第二天，请重新选择'
	else { list.value = moved; syncRule() }
}
function setEnd(index, value) {
	problem.value = ''
	const delta = parseClock(value) - parseClock(list.value[index].end), next = list.value[index + 1]
	const follows = next && parseClock(next.start) - parseClock(list.value[index].end) < 40
	// 下课晚了，后面连着的课跟着往后挪。
	const moved = follows && delta > 0 ? shiftFrom(list.value, index + 1, formatClock(parseClock(next.start) + delta) || next.start) : list.value
	list.value = moved.map((slot, i) => i === index ? { ...slot, end: value } : slot)
	syncRule()
}
function save() {
	if (!dirty.value || error.value) return
	attempt(() => { store.setClassTimes(copy(list.value), copy(rule)); back(); say('上课时间已保存') })
}
onBackPress(() => {
	if (!dirty.value) return false
	ask({ title: '放弃修改？', content: '上课时间还没有保存。', confirm: '放弃', cancel: '继续编辑', danger: true }).then(yes => { if (yes) { list.value = copy(state.classTimes); Object.assign(rule, copy(state.rule)); back() } })
	return true
})
</script>

<style lang="scss" scoped>
.time { min-width: 62px; padding: 0 10px; border-radius: 9px; background: var(--sunken); font-size: 16px; font-weight: 600; line-height: 40px; text-align: center; } .time.off { background: transparent; color: var(--muted); font-weight: 400; }
.mini { display: flex; align-items: center; flex-shrink: 0; margin-left: 10px; } .mini-btn { display: flex; align-items: center; justify-content: center; width: 40px; height: 40px; border-radius: 10px; background: var(--sunken); } .mini-btn .ico { width: 18px; height: 18px; } .mini-value { min-width: 58px; text-align: center; }
.tip { margin: 0 4px 10px; } .slot .no { flex: 1; } .dash { margin: 0 8px; } .slot.gap { margin-top: 10px; } .slot.gap::before { top: -10px; left: 0; height: 10px; background: var(--bg); }
</style>
