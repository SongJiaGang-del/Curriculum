<template>
	<view class="app" :class="{ dark: isDark }">
		<NavBar title="上课提醒" />
		<view class="body">
			<!-- #ifdef APP-PLUS -->
			<view class="group">
				<view class="cell main" role="switch" tabindex="0" :aria-checked="state.remind.on" @click="toggle"><view class="cell-main"><text class="strong">上课提醒</text><text class="small muted">{{ busy ? '正在处理…' : state.remind.on ? '已安排 ' + state.remind.count + ' 次，到' + state.remind.until + '为止' : '上课前由手机日历通知你' }}</text></view><view class="switch" :class="{ on: state.remind.on }" /></view>
			</view>
			<view v-if="state.remindError" class="notice bad gap"><view class="ico i-warn" /><text>课表改动后，日历没有更新：{{ state.remindError }}</text></view>
			<!-- #endif -->

			<view class="group-title">提前多久</view>
			<view class="chips" role="radiogroup" aria-label="提前多久"><view v-for="n in LEADS" :key="n" class="chip lead-chip" :class="{ on: options.lead === n }" role="radio" tabindex="0" :aria-checked="options.lead === n" hover-class="press" @click="change({ lead: n })">{{ n }} 分钟</view></view>
			<view class="group gap"><view class="cell" role="switch" tabindex="0" :aria-checked="options.firstOnly" @click="change({ firstOnly: !options.firstOnly })"><view class="cell-main">每天只提醒第一节<text class="small muted">适合只怕起晚的人</text></view><view class="switch" :class="{ on: options.firstOnly }" /></view></view>

			<!-- #ifdef APP-PLUS -->
			<view class="group-title">不想用了</view>
			<view class="hint">提醒单独放在手机日历的「课表提醒」里，和你自己的日程分开。关掉上面的开关，或点下面的按钮，就会把它整个删掉，再检查一遍确认没有剩余。</view>
			<view class="btn danger gap" :class="{ 'is-off': busy }" role="button" tabindex="0" hover-class="press" @click="clear"><view class="ico i-belloff" />清除日历里的全部课表提醒</view>
			<!-- #endif -->

			<!-- #ifndef APP-PLUS -->
			<view class="btn gap" role="button" tabindex="0" hover-class="press" @click="download(false)"><view class="ico i-download" />下载日历文件</view>
			<view class="hint gap">打开下载的 .ics 文件，把课程加进手机或电脑的日历。建议新建一个单独的日历来放，不想用时直接删掉那个日历。</view>
			<view class="group-title">不想用了</view>
			<view class="btn danger" role="button" tabindex="0" hover-class="press" @click="download(true)"><view class="ico i-belloff" />下载取消文件</view>
			<view class="hint gap">导入取消文件，支持它的日历会撤掉之前的课程；不支持的，请删除那个单独的日历。安卓版可以直接一键清除。</view>
			<!-- #endif -->
		</view>
		<Snack />
	</view>
</template>

<script setup>
import { computed, ref } from 'vue'
import NavBar from '@/components/kb/NavBar.vue'
import Snack from '@/components/kb/Snack.vue'
import { saveFile } from '@/utils/files.js'
import { LEADS, plan, turnOff, turnOn } from '@/utils/reminders.js'
import store, { state } from '@/utils/store.js'
import { toIcs } from '@/utils/transfer.js'
import { attempt, say, usePage } from '@/utils/ui.js'
const { isDark } = usePage()
const busy = ref(false)
const options = computed(() => ({ lead: state.remind.lead, firstOnly: state.remind.firstOnly }))
async function run(action, done) {
	if (busy.value) return
	busy.value = true
	try { const result = await action(); state.remindError = ''; say(typeof done === 'function' ? done(result) : done) } catch (error) { say(error && error.message || '没有成功，请重试') }
	busy.value = false
}
const enable = patch => run(() => turnOn(patch), count => '已安排 ' + count + ' 次上课提醒')
const clear = () => run(turnOff, '课表提醒已全部从日历删除')
const toggle = () => state.remind.on ? clear() : enable({})
function change(patch) { state.remind.on ? enable(patch) : attempt(() => store.setRemind(patch)) }
async function download(cancelled) {
	try {
		if (!state.schedules.length) throw new Error('请先导入课表')
		await turnOn({})
		const items = plan()
		await saveFile(cancelled ? '取消课表提醒.ics' : '课表提醒.ics', toIcs(items, state.remind.lead, { cancelled }), 'text/calendar')
		say(cancelled ? '取消文件已下载，请用日历打开' : '已下载 ' + items.length + ' 次课，请用日历打开')
	} catch (error) { say(error && error.message || '没有下载成功，请重试') }
}
</script>

<style lang="scss" scoped>.gap { margin-top: 12px; } .lead-chip { background: var(--surface); } .lead-chip.on { background: var(--brand); } .main { min-height: 68px; }</style>
