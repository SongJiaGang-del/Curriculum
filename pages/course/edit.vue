<template>
	<view class="app" :class="{ dark: isDark }">
		<NavBar :title="heading" />
		<view class="body has-bar">
			<view v-for="issue in issues" :key="issue.field" class="notice issue"><view class="ico i-warn" /><text>{{ issue.message }}{{ issue.raw ? '：' + issue.raw : '' }}</text></view>
			<view class="group">
				<view class="field"><text class="label">课程名称</text><input class="input" v-model="form.name" maxlength="80" placeholder="例如：高等数学" placeholder-class="placeholder" aria-label="课程名称" /></view>
				<view class="field"><text class="label">教室</text><input class="input" v-model="form.room" maxlength="80" placeholder="例如：教学楼 101" placeholder-class="placeholder" aria-label="教室" /></view>
				<view class="field"><text class="label">教师</text><input class="input" v-model="form.teacher" maxlength="80" placeholder="选填" placeholder-class="placeholder" aria-label="教师" /></view>
			</view>
			<view v-if="suggestions.length" class="chips suggest"><view v-for="item in suggestions" :key="item.id" class="chip" role="button" tabindex="0" hover-class="press" @click="fill(item)">{{ item.name }}</view></view>

			<view class="group-title">星期</view>
			<view class="days" role="radiogroup" aria-label="星期"><view v-for="(label, i) in WEEKDAYS" :key="label" class="chip tight" :class="{ on: form.day === i + 1 }" role="radio" tabindex="0" :aria-label="label" :aria-checked="form.day === i + 1" @click="form.day = i + 1">{{ label.slice(1) }}</view></view>

			<view class="group-title row-title"><text>节次</text><text class="strong ink">{{ sectionSummary }}</text></view>
			<view class="cells" role="group" aria-label="节次"><view v-for="n in sections" :key="n" class="chip tight" :class="{ on: n >= form.startSection && n <= form.endSection }" role="checkbox" tabindex="0" :aria-label="'第' + n + '节'" :aria-checked="n >= form.startSection && n <= form.endSection" @click="pickSection(n)">{{ n }}</view></view>
			<view class="hint under">先点第一节，再点最后一节</view>

			<view class="group-title row-title"><text>周次</text><text class="strong ink">{{ weekSummary }}</text></view>
			<view class="chips quick"><view v-for="item in QUICK" :key="item.label" class="chip" :class="{ on: isQuick(item) }" role="button" tabindex="0" hover-class="press" @click="form.every = false; form.weeks = item.make(maxWeek)">{{ item.label }}</view><view class="chip" :class="{ on: form.every }" role="button" tabindex="0" hover-class="press" @click="form.every = true; form.weeks = []">不限周次</view></view>
			<view v-if="!form.every" class="cells" role="group" aria-label="周次"><view v-for="n in maxWeek" :key="n" class="chip tight" :class="{ on: form.weeks.includes(n) }" role="checkbox" tabindex="0" :aria-label="'第' + n + '周'" :aria-checked="form.weeks.includes(n)" @click="toggleWeek(n)">{{ n }}</view></view>
			<view v-if="!form.every && maxWeek < 30" class="textbtn" role="button" tabindex="0" hover-class="press" @click="maxWeek = 30">显示到第 30 周</view>

			<view v-for="item in clashes" :key="item.course.id" class="notice clash"><view class="ico i-warn" /><text>和「{{ item.course.name }}」撞在同一时间（{{ formatWeeks(item.weeks, '每周') }}）。仍然可以保存。</text></view>

			<template v-if="!isDraft">
				<view class="group-title">颜色</view>
				<view class="colors" role="radiogroup" aria-label="颜色"><view v-for="n in COLOR_COUNT" :key="n" class="color" :class="['tone' + (n - 1), { on: color === n - 1 }]" role="radio" tabindex="0" :aria-label="'颜色 ' + n" :aria-checked="color === n - 1" @click="picked = n - 1"><view v-if="color === n - 1" class="ico i-check" /></view></view>
				<view class="group-title">备注</view>
				<view class="group"><view class="field"><textarea class="area" v-model="form.note" maxlength="200" auto-height placeholder="例如：带计算器，周三前交作业" placeholder-class="placeholder" aria-label="备注" /></view></view>
			</template>
			<view v-if="editing && !isDraft" class="btn danger remove" role="button" tabindex="0" hover-class="press" @click="remove">删除这个时间</view>
		</view>
		<view class="bar"><view class="bar-inner btn-row">
			<view v-if="!editing && !isDraft" class="btn soft" role="button" tabindex="0" hover-class="press" @click="save(true)">保存并再加一个时间</view>
			<view class="btn" role="button" tabindex="0" hover-class="press" @click="save(false)">{{ isDraft ? '改好了' : '保存' }}</view>
		</view></view>
		<Snack raised />
	</view>
</template>

<script setup>
import { computed, reactive, ref } from 'vue'
import { onBackPress, onLoad } from '@dcloudio/uni-app'
import NavBar from '@/components/kb/NavBar.vue'
import Snack from '@/components/kb/Snack.vue'
import { assignColors, cleanCourse, COLOR_COUNT, conflictsOf, sectionText } from '@/utils/courses.js'
import { WEEKDAYS } from '@/utils/dates.js'
import { draft } from '@/utils/importing.js'
import store, { schedule, sectionCount, state, totalWeeks } from '@/utils/store.js'
import { ask, attempt, back, say, sayUndo, usePage } from '@/utils/ui.js'
import { formatWeeks } from '@/utils/weeks.js'

const { isDark } = usePage()
const range = (from, to, step = 1) => { const list = []; for (let n = from; n <= to; n += step) list.push(n); return list }
const QUICK = [{ label: '全选', make: max => range(1, max) }, { label: '单周', make: max => range(1, max, 2) }, { label: '双周', make: max => range(2, max, 2) }, { label: '清空', make: () => [] }]
const form = reactive({ id: '', name: '', room: '', teacher: '', day: 1, startSection: 1, endSection: 2, weeks: [], every: false, note: '', source: 'manual' })
const editing = ref(false), isDraft = ref(false), picked = ref(null), maxWeek = ref(totalWeeks.value), issues = ref([]), half = ref(false)
let original = ''
const courses = computed(() => isDraft.value ? [] : schedule.value ? schedule.value.courses : [])
const heading = computed(() => isDraft.value ? '补全课程' : editing.value ? '编辑课程' : '添加课程')
const sections = computed(() => Math.max(sectionCount.value, form.endSection || 0, 12))
const sectionSummary = computed(() => {
	if (!form.startSection) return '还没选'
	const start = state.classTimes[form.startSection - 1], end = state.classTimes[form.endSection - 1]
	return sectionText(form) + (start && end ? '　' + start.start + '–' + end.end : '')
})
const weekSummary = computed(() => form.every ? '每周都上' : form.weeks.length ? formatWeeks(form.weeks) : '还没选')
const isQuick = item => !form.every && form.weeks.length > 0 && form.weeks.join() === item.make(maxWeek.value).join()
const color = computed(() => {
	if (picked.value !== null) return picked.value
	const name = form.name.trim(), saved = schedule.value ? schedule.value.colors : {}
	return assignColors([...courses.value, { name }], saved)[name]
})
const clashes = computed(() => form.day && form.startSection && (form.every || form.weeks.length) ? conflictsOf(courses.value, form) : [])
const suggestions = computed(() => {
	const word = form.name.trim(), seen = new Set()
	if (editing.value || isDraft.value || !courses.value.length) return []
	return courses.value.filter(course => course.name !== word && (!word || course.name.includes(word)) && !seen.has(course.name) && seen.add(course.name)).slice(0, 6)
})

const snapshot = () => JSON.stringify([form, picked.value])
onLoad(query => {
	const source = query.draft ? draft.result && draft.result.courses.find(item => item.id === query.draft) : query.id && courses.value.find(item => item.id === query.id)
	isDraft.value = !!query.draft
	if (source) {
		editing.value = true
		issues.value = source.issues || []
		const bad = issues.value.some(issue => issue.field === 'weeks')
		Object.assign(form, { note: '', ...JSON.parse(JSON.stringify({ ...source, issues: undefined })), every: !source.weeks.length && !bad })
		maxWeek.value = Math.max(maxWeek.value, ...source.weeks, 1)
	} else {
		Object.assign(form, { day: Number(query.day) || 1, startSection: Number(query.section) || 1, endSection: Math.min(sectionCount.value || 30, (Number(query.section) || 1) + 1), weeks: range(1, maxWeek.value) })
	}
	original = snapshot()
})

function fill(course) { form.name = course.name; form.teacher = course.teacher; form.room = course.room }
function pickSection(n) {
	// 第一下定起点，第二下定终点；点在起点之前就重新开始。
	if (half.value && n >= form.startSection) { form.endSection = n; half.value = false }
	else { form.startSection = form.endSection = n; half.value = true }
}
function toggleWeek(n) { form.weeks = form.weeks.includes(n) ? form.weeks.filter(week => week !== n) : [...form.weeks, n].sort((a, b) => a - b) }

function save(again) {
	attempt(() => {
		if (!form.every && !form.weeks.length) throw new Error('请选择在哪几周上课')
		const course = cleanCourse({ ...form, id: form.id || undefined })
		if (isDraft.value) {
			const index = draft.result.courses.findIndex(item => item.id === form.id)
			draft.result.courses[index] = { ...course, issues: [] }
			original = snapshot()
			return back()
		}
		store.saveCourse(course, picked.value === null ? undefined : picked.value)
		if (again) {
			say('已保存，继续添加「' + course.name + '」的下一个时间')
			Object.assign(form, { id: '', day: Math.min(7, form.day + 1) })
			original = snapshot()
		} else { original = snapshot(); back(); say(editing.value ? '已保存' : '已添加「' + course.name + '」') }
	})
}
function remove() {
	attempt(() => { const undo = store.removeCourse(form.id); original = snapshot(); back(); sayUndo('已删除「' + form.name + '」的这个时间', undo) })
}
onBackPress(() => {
	if (snapshot() === original) return false
	ask({ title: '放弃修改？', content: '刚才填的内容还没有保存。', confirm: '放弃', cancel: '继续编辑', danger: true }).then(yes => { if (yes) { original = snapshot(); back() } })
	return true
})
</script>

<style lang="scss" scoped>
.issue { margin-bottom: 10px; } .suggest { margin-top: 8px; } .suggest .chip { min-height: 36px; font-size: 14px; }
.row-title { display: flex; justify-content: space-between; } .ink { color: var(--ink); }
.days { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); grid-gap: 7px; }
.cells { display: grid; grid-template-columns: repeat(auto-fill, minmax(44px, 1fr)); grid-gap: 7px; }
.tight { min-width: 0; min-height: 44px; margin: 0; padding: 0; background: var(--surface); } .tight.on { background: var(--brand); }
.under { margin: 8px 4px 0; } .quick { margin-bottom: 7px; } .clash { margin-top: 16px; }
.colors { display: grid; grid-template-columns: repeat(8, minmax(0, 1fr)); grid-gap: 8px; } .color { display: flex; align-items: center; justify-content: center; height: 44px; border: 2px solid transparent; border-radius: 10px; background: var(--fill); color: var(--text); } .color.on { border-color: var(--text); }
.remove { margin-top: 28px; }
</style>
