<template>
	<view class="app" :class="{ dark: isDark }">
		<NavBar title="核对课表" />
		<view v-if="!result" class="body"><view class="lead">没有正在导入的课表。</view><view class="btn top" role="button" tabindex="0" hover-class="press" @click="redo">去导入</view></view>
		<view v-else class="body has-bar">
			<view class="sum"><text class="sum-main">读到 {{ names }} 门课，{{ result.courses.length }} 条安排</text><text class="muted small">来自{{ result.label }}{{ result.name ? '「' + result.name + '」' : '' }}</text></view>
			<view v-for="note in result.notices" :key="note" class="notice plain top"><view class="ico i-info" /><text>{{ note }}</text></view>

			<template v-if="problems.length">
				<view class="group-title red">有 {{ problems.length }} 条没读全，请补上</view>
				<view class="group">
					<view v-for="item in problems" :key="item.id" class="cell" role="button" tabindex="0" hover-class="press" @click="open('/pages/course/edit?draft=' + item.id)">
						<view class="cell-main"><text class="strong">{{ item.name || '没有名称的课程' }}</text><text class="small red">{{ item.issues.map(issue => issue.message).join('；') }}</text></view>
						<view class="textbtn" role="button" tabindex="0" hover-class="press" @click.stop="skip(item)">不导入</view><view class="ico i-right" />
					</view>
				</view>
			</template>

			<template v-if="targets.length">
				<view class="group-title">保存到</view>
				<picker :range="choices" :value="choiceIndex" @change="event => { choiceIndex = Number(event.detail.value) }"><view class="group"><view class="cell"><view class="ico i-stack" /><view class="cell-main strong">{{ choices[choiceIndex] }}</view><text class="cell-value">更改</text><view class="ico i-right" /></view></view></picker>
			</template>
			<view v-if="!target" class="group top"><view class="field"><text class="label">新课表名称</text><input class="input" v-model="name" maxlength="40" placeholder="例如：大三下学期" placeholder-class="placeholder" aria-label="新课表名称" /></view></view>

			<template v-if="needTerm"><view class="group-title">开学日期</view><TermPicker v-model:value="term" :now="state.now" /></template>
			<view v-else class="fact top"><view class="ico i-calendar" /><text>{{ result.termStart && term === result.termStart ? '学校校历：' : '' }}{{ termText }}</text><view class="textbtn" role="button" tabindex="0" hover-class="press" @click="changing = true">修改</view></view>
			<view v-if="result.classTimes.length && timesDiffer" class="group top"><view class="cell" role="switch" tabindex="0" :aria-checked="useTimes" @click="useTimes = !useTimes"><view class="ico i-clock" /><view class="cell-main">使用学校的上课时间<text class="small muted">共 {{ result.classTimes.length }} 节，{{ result.classTimes[0].start }} 到 {{ result.classTimes[result.classTimes.length - 1].end }}</text></view><view class="switch" :class="{ on: useTimes }" /></view></view>

			<template v-if="target">
				<template v-for="part in parts" :key="part.type">
					<view class="group-title">{{ part.title }}（{{ part.items.length }}）</view>
					<view v-if="part.type === 'same' && !showSame" class="group"><view class="cell" role="button" tabindex="0" hover-class="press" @click="showSame = true"><view class="cell-main muted">点开查看</view><view class="ico i-down" /></view></view>
					<view v-else class="group">
						<view v-for="item in part.items" :key="item.index" class="cell" :class="{ off: ignored.includes(item.index) }" :role="part.pick ? 'switch' : 'listitem'" :tabindex="part.pick ? 0 : -1" :aria-checked="!ignored.includes(item.index)" @click="part.pick && toggle(item.index)">
							<view class="cell-main"><text class="strong">{{ item.show.name }}</text><text class="small muted">{{ detail(item.show) }}</text>
								<text v-for="field in item.fields" :key="field.field" class="small change">{{ field.label }}：{{ show(item.before, field.field) }} → {{ show(item.after, field.field) }}</text></view>
							<view v-if="part.pick" class="switch" :class="{ on: !ignored.includes(item.index) }" />
						</view>
					</view>
				</template>
			</template>
			<template v-for="part in days" v-else :key="part.title"><view class="group-title">{{ part.title }}</view><view class="group"><view v-for="item in part.items" :key="item.id" class="cell" role="button" tabindex="0" hover-class="press" @click="open('/pages/course/edit?draft=' + item.id)"><view class="cell-main"><text class="strong">{{ item.name }}</text><text class="small muted">{{ detail(item) }}</text></view><view class="ico i-right" /></view></view></template>
		</view>
		<view v-if="result" class="bar"><view class="bar-inner"><view class="btn" :class="{ 'is-off': problems.length || !good.length }" role="button" tabindex="0" hover-class="press" @click="save">{{ problems.length ? '先补全上面 ' + problems.length + ' 条' : target ? '更新课表' : '保存课表' }}</view></view></view>
		<Snack raised />
	</view>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import NavBar from '@/components/kb/NavBar.vue'
import Snack from '@/components/kb/Snack.vue'
import TermPicker from '@/components/kb/TermPicker.vue'
import { cleanCourse, diffCourses, sectionText, slotText } from '@/utils/courses.js'
import { parseIso, WEEKDAYS, weekNumber } from '@/utils/dates.js'
import { draft } from '@/utils/importing.js'
import store, { state } from '@/utils/store.js'
import { attempt, home, open, sayUndo, usePage } from '@/utils/ui.js'
import { formatWeeks } from '@/utils/weeks.js'
const { isDark } = usePage()
const result = computed(() => draft.result)
const list = computed(() => result.value ? result.value.courses : [])
const names = computed(() => new Set(list.value.map(item => item.name)).size)
const problems = computed(() => list.value.filter(item => item.issues.length)), good = computed(() => list.value.filter(item => !item.issues.length))

// 有同名课程的课表多半是同一学期，默认更新它；否则默认新建，不动原来的。
const targets = computed(() => state.schedules.filter(item => item.courses.length))
const choices = computed(() => [...targets.value.map(item => '更新「' + item.name + '」'), '新建一份课表'])
const alike = targets.value.map(item => { const known = new Set(item.courses.map(course => course.name)); return list.value.filter(course => known.has(course.name)).length })
const best = alike.indexOf(Math.max(0, ...alike))
const choiceIndex = ref(best >= 0 && alike[best] > 0 && draft.result.source !== 'share' ? best : targets.value.length)
const target = computed(() => targets.value[choiceIndex.value] || null)
const name = ref(draft.result && draft.result.name || '我的课表')

const term = ref(''), changing = ref(false)
watch(target, () => { term.value = result.value && result.value.termStart || target.value && !target.value.termGuess && target.value.termStart || ''; changing.value = false }, { immediate: true })
const asked = ref(!term.value)
const needTerm = computed(() => changing.value || asked.value || !term.value)
const termText = computed(() => {
	const date = parseIso(term.value), week = weekNumber(state.now, term.value)
	return date ? (date.getMonth() + 1) + '月' + date.getDate() + '日开学，' + (week > 0 ? '本周第 ' + week + ' 周' : '还没开学') : ''
})
const timesDiffer = computed(() => JSON.stringify(result.value.classTimes.map(slot => [slot.start, slot.end])) !== JSON.stringify(state.classTimes.map(slot => [slot.start, slot.end])))
const useTimes = ref(true)

const entries = computed(() => target.value ? diffCourses(target.value.courses, good.value.map(item => cleanCourse(item))) : [])
const ignored = ref([]), showSame = ref(false)
watch(entries, () => { ignored.value = [] })
const TITLES = { changed: '有变化', added: '新增', removed: '学校课表里没有了，将删除', kept: '你自己添加的，保留', same: '没有变化' }
const parts = computed(() => Object.keys(TITLES).map(type => ({ type, title: TITLES[type], pick: ['changed', 'added', 'removed'].includes(type), items: entries.value.map((entry, index) => ({ ...entry, index, show: entry.after || entry.before })).filter(entry => entry.type === type) })).filter(part => part.items.length))
const days = computed(() => WEEKDAYS.map((title, i) => ({ title, items: good.value.filter(item => item.day === i + 1) })).filter(part => part.items.length))
const detail = item => [slotText(item), formatWeeks(item.weeks, '每周'), item.room, item.teacher].filter(Boolean).join('　')
const show = (item, field) => (field === 'section' ? sectionText(item) : field === 'weeks' ? formatWeeks(item.weeks, '每周') : field === 'day' ? WEEKDAYS[item.day - 1] : item[field]) || '无'
function toggle(index) { ignored.value = ignored.value.includes(index) ? ignored.value.filter(item => item !== index) : [...ignored.value, index] }
function skip(item) { draft.result.courses = list.value.filter(course => course.id !== item.id) }
const redo = () => uni.redirectTo({ url: '/pages/import/import' })

function save() {
	if (problems.value.length || !good.value.length) return
	attempt(() => {
		const text = target.value ? '「' + target.value.name + '」已更新' : '已保存为新课表'
		const undo = store.importCourses({ id: target.value ? target.value.id : '', entries: entries.value, ignored: ignored.value, name: name.value.trim() || '我的课表', courses: good.value, termStart: term.value, classTimes: useTimes.value && timesDiffer.value ? result.value.classTimes : [] })
		attempt(() => store.setSettings({ tab: 'week' }))
		draft.result = null
		home()
		sayUndo(text, undo)
	})
}
</script>

<style lang="scss" scoped>
.sum { padding: 0 4px; } .sum-main { display: block; font-size: 21px; font-weight: 700; } .top { margin-top: 12px; } .red { color: var(--now); }
.fact { display: flex; align-items: center; padding-left: 4px; } .fact .ico { width: 20px; height: 20px; margin-right: 9px; color: var(--brand); } .fact text { flex: 1; }
.change { color: var(--warn); } .off .cell-main { opacity: .45; }
</style>
