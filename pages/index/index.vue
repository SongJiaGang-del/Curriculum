<template>
	<view class="app shell" :class="{ dark: isDark }">
		<view class="status" />
		<view class="stage">
			<!-- 课表 -->
			<view v-show="tab === 'week'" class="pane">
				<view class="top">
					<view class="title" role="button" tabindex="0" :aria-label="title + '，选择周次'" hover-class="press" @click="schedule && (picking = true)">
						<view class="title-row"><text class="title-main">{{ title }}</text><view v-if="schedule" class="ico i-down" /></view>
						<text class="title-sub ellipsis">{{ subtitle }}</text>
					</view>
					<view v-if="away" class="textbtn" role="button" tabindex="0" hover-class="press" @click="goWeek(homeWeek)">回到本周</view>
					<view v-if="schedule" class="iconbtn turn" :class="{ faint: week <= 1 }" role="button" tabindex="0" aria-label="上一周" hover-class="press" @click="goWeek(week - 1)"><view class="ico i-left" /></view>
					<view v-if="schedule" class="iconbtn turn" :class="{ faint: week >= totalWeeks }" role="button" tabindex="0" aria-label="下一周" hover-class="press" @click="goWeek(week + 1)"><view class="ico i-right" /></view>
					<view class="iconbtn" role="button" tabindex="0" aria-label="添加" hover-class="press" @click="adding = true"><view class="ico i-plus" /></view>
				</view>
				<view v-if="banner" class="banner"><text class="banner-text">{{ banner.text }}</text><view v-for="item in banner.actions" :key="item.label" class="banner-btn" role="button" tabindex="0" hover-class="press" @click="item.run">{{ item.label }}</view></view>
				<view v-if="!schedule || !schedule.courses.length" class="empty">
					<Plate value="这里还没有课" compact><text class="empty-sub">登录学校教务系统，就能直接读取</text></Plate>
					<view class="btn empty-btn" role="button" tabindex="0" hover-class="press" @click="open('/pages/import/import')"><view class="ico i-school" />导入课表</view>
					<view class="btn quiet empty-btn" role="button" tabindex="0" hover-class="press" @click="open('/pages/course/edit')"><view class="ico i-plus" />手动添加一门课</view>
				</view>
				<swiper v-else class="swiper" :current="week - 1" :duration="260" @change="turned">
					<swiper-item v-for="n in totalWeeks" :key="n">
						<WeekGrid v-if="Math.abs(n - week) <= 1" :courses="schedule.courses" :colors="schedule.colors" :week="n" :term-start="schedule.termStart" :class-times="state.classTimes" :sections="sectionCount" :show-other="state.settings.showOther" :now="state.now" :live="n === week" @open="show" @add="add" />
					</swiper-item>
				</swiper>
			</view>
			<!-- 今日 -->
			<view v-if="tab === 'today'" class="pane">
				<TodayView v-if="schedule && schedule.courses.length" :schedule="schedule" :class-times="state.classTimes" :now="state.now" :week="currentWeek" @open="show" @term="open('/pages/settings/term')" />
				<view v-else class="empty"><Plate value="今天没有安排" compact><text class="empty-sub">有了课表，这里会告诉你下一节去哪间教室</text></Plate><view class="btn empty-btn" role="button" tabindex="0" hover-class="press" @click="open('/pages/import/import')"><view class="ico i-school" />导入课表</view></view>
			</view>
			<!-- 我的 -->
			<view v-if="tab === 'mine'" class="pane"><MineView @share="share" /></view>
		</view>

		<view class="tabs" role="tablist">
			<view v-for="item in TABS" :key="item.id" class="tab" :class="{ on: tab === item.id }" role="tab" tabindex="0" :aria-selected="tab === item.id" @click="choose(item.id)"><view class="ico" :class="'i-' + item.id" /><text class="tab-text">{{ item.label }}</text></view>
		</view>

		<WeekPicker :show="picking" :total="totalWeeks" :value="week" :current="currentWeek || 0" :courses="schedule ? schedule.courses : []" @close="picking = false" @pick="n => { picking = false; goWeek(n) }" @term="picking = false; open('/pages/settings/term')" />
		<Sheet :show="adding" label="添加" @close="adding = false">
			<view class="group">
				<view class="cell" role="button" tabindex="0" hover-class="press" @click="leave('/pages/import/import')"><view class="ico i-school" /><view class="cell-main">导入课表<text class="small muted">教务系统、Excel 或同学分享的课表</text></view><view class="ico i-right" /></view>
				<view class="cell" role="button" tabindex="0" hover-class="press" @click="leave('/pages/course/edit')"><view class="ico i-edit" /><view class="cell-main">手动添加一门课<text class="small muted">也可以在课表的空格上点两下</text></view><view class="ico i-right" /></view>
			</view>
		</Sheet>
		<CourseSheet :ids="opened" :courses="schedule ? schedule.courses : []" :class-times="state.classTimes" :total="totalWeeks" :current="currentWeek || 0" @close="opened = []" @edit="edit" @remove="remove" />
		<Snack raised />
	</view>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { onBackPress, onLoad } from '@dcloudio/uni-app'
import CourseSheet from '@/components/kb/CourseSheet.vue'
import MineView from '@/components/kb/MineView.vue'
import Plate from '@/components/kb/Plate.vue'
import Sheet from '@/components/kb/Sheet.vue'
import Snack from '@/components/kb/Snack.vue'
import TodayView from '@/components/kb/TodayView.vue'
import WeekGrid from '@/components/kb/WeekGrid.vue'
import WeekPicker from '@/components/kb/WeekPicker.vue'
import store, { currentWeek, schedule, sectionCount, state, totalWeeks } from '@/utils/store.js'
import { shareSchedule } from '@/utils/share.js'
import { attempt, open, say, sayUndo, usePage } from '@/utils/ui.js'

const { isDark } = usePage()
const TABS = [{ id: 'week', label: '课表' }, { id: 'today', label: '今日' }, { id: 'mine', label: '我的' }]
const tab = ref(TABS.some(item => item.id === state.settings.tab) ? state.settings.tab : 'week')
const picking = ref(false), adding = ref(false), opened = ref([])
// 本周；还没开学看第 1 周，学期结束后停在最后一周。
const homeWeek = computed(() => Math.min(totalWeeks.value, Math.max(1, currentWeek.value || 1)))
const week = ref(homeWeek.value)
watch([() => state.activeId, homeWeek], () => { week.value = homeWeek.value })
watch(totalWeeks, total => { if (week.value > total) week.value = total })
const away = computed(() => currentWeek.value !== null && week.value !== homeWeek.value)

const title = computed(() => schedule.value ? '第 ' + week.value + ' 周' : '课表')
const subtitle = computed(() => {
	if (!schedule.value) return '还没有课表'
	const now = currentWeek.value
	const when = now === null ? '' : now < 1 ? '还没开学' : now > totalWeeks.value ? '课程已结束' : week.value === now ? '本周' : week.value > now ? week.value - now + ' 周后' : now - week.value + ' 周前'
	return [when, schedule.value.name].filter(Boolean).join('　')
})
const banner = computed(() => {
	const now = schedule.value
	if (!now || !now.courses.length) return null
	const fix = { label: '去设置', run: () => open('/pages/settings/term') }
	if (!now.termStart) return { text: '还不知道本周是第几周，日期暂时不显示', actions: [fix] }
	if (now.termGuess) return { text: currentWeek.value > 0 ? '本周是第 ' + currentWeek.value + ' 周，对吗？' : '按现在的设置还没开学，对吗？', actions: [{ label: '对', run: () => attempt(() => store.confirmTerm(now.id)) }, { ...fix, label: '不对' }] }
	if (state.dropped) return { text: '有 ' + state.dropped + ' 条旧课程信息不完整，没有显示', actions: [{ label: '知道了', run: () => { state.dropped = 0 } }] }
	return null
})

function choose(id) {
	if (id === tab.value && id === 'week') return goWeek(homeWeek.value)
	tab.value = id
	attempt(() => store.setSettings({ tab: id === 'mine' ? state.settings.tab : id }))
}
function goWeek(n) { if (n >= 1 && n <= totalWeeks.value) week.value = n }
function turned(event) { week.value = event.detail.current + 1 }
const show = ids => { opened.value = ids }
const add = ({ day, section }) => open('/pages/course/edit?day=' + day + '&section=' + section)
function leave(url) { adding.value = false; open(url) }
function edit(course) { opened.value = []; open('/pages/course/edit?id=' + encodeURIComponent(course.id)) }
function remove(course) {
	opened.value = []
	attempt(() => sayUndo('已删除「' + course.name + '」的这个时间', store.removeCourse(course.id)))
}
function share() { schedule.value && schedule.value.courses.length ? shareSchedule(schedule.value) : say('课表里还没有课程') }

onLoad(query => { if (query && TABS.some(item => item.id === query.tab)) tab.value = query.tab })
// 返回键先关掉弹层。
onBackPress(() => {
	if (opened.value.length || picking.value || adding.value) { opened.value = []; picking.value = false; adding.value = false; return true }
	return false
})
</script>

<style lang="scss" scoped>
.shell { display: flex; flex-direction: column; height: 100vh; overflow: hidden; }
.status { flex-shrink: 0; height: var(--status-bar-height, 0px); }
.stage { flex: 1; min-height: 0; } .pane { display: flex; flex-direction: column; height: 100%; }
.top { display: flex; align-items: center; flex-shrink: 0; height: 56px; padding: 0 6px 0 14px; }
.title { flex: 1; min-width: 0; } .title-row { display: flex; align-items: center; } .title-main { font-size: 22px; font-weight: 700; line-height: 1.25; white-space: nowrap; } .title-row .ico { width: 16px; height: 16px; margin-left: 4px; color: var(--muted); }
.title-sub { display: block; color: var(--muted); font-size: 13px; line-height: 1.35; }
.turn { width: 40px; } .turn.faint { opacity: .3; }
.banner { display: flex; align-items: center; flex-shrink: 0; min-height: 44px; margin: 0 10px 6px; padding: 0 4px 0 14px; border-radius: 11px; background: var(--warn-soft); color: var(--warn); font-size: 14px; }
.banner-text { flex: 1; padding: 6px 0; line-height: 1.45; } .banner-btn { min-width: 32px; padding: 0 10px; font-weight: 700; line-height: 44px; text-align: center; }
.swiper { flex: 1; height: 0; }
.empty { width: 100%; max-width: 420px; margin: auto; padding: 0 24px 40px; box-sizing: border-box; } .empty-sub { display: block; margin-top: 8px; color: var(--plate-muted); font-size: 14px; } .empty-btn { margin-top: 12px; } .plate + .empty-btn { margin-top: 24px; }
.tabs { display: flex; flex-shrink: 0; padding-bottom: env(safe-area-inset-bottom); border-top: 1px solid var(--line); background: var(--surface); }
.tab { display: flex; flex: 1; flex-direction: column; align-items: center; justify-content: center; height: 56px; color: var(--muted); } .tab .ico { width: 23px; height: 23px; } .tab-text { margin-top: 2px; font-size: 12px; line-height: 1.3; }
.tab.on { color: var(--brand); } .tab.on .tab-text { font-weight: 700; }
@media (min-width: 760px) {
	.shell { flex-direction: row; }
	.status { display: none; }
	.tabs { flex-direction: column; order: -1; width: 88px; padding-top: 14px; border-top: 0; border-right: 1px solid var(--line); } .tab { flex: none; height: 70px; }
	.stage { min-width: 0; padding: 6px 20px 14px; }
}
</style>
