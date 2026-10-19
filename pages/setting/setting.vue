<template>
	<view class="settings-page">
		<view class="page-heading">
			<text class="eyebrow">课表偏好</text>
			<view class="page-title">设置</view>
			<view class="page-description">安排每日上课时间，校准周次，管理不同学期的课表。</view>
		</view>

		<view class="settings-tabs" role="tablist" aria-label="设置分类">
			<button tabindex="0" v-for="item in tabs" :key="item.id" :id="'settings-tab-' + item.id" class="settings-tab" :class="{ selected: tab === item.id }" role="tab" :aria-selected="tab === item.id" :aria-controls="'settings-panel-' + item.id" @click="selectTab(item.id)" @keydown.enter.prevent.stop="selectTab(item.id)" @keydown.space.prevent.stop="selectTab(item.id)">{{ item.label }}</button>
		</view>

		<view v-if="tab === 'times'" id="settings-panel-times" class="settings-panel" role="tabpanel" aria-labelledby="settings-tab-times">
			<view class="section-heading">
				<view><view class="section-title">每日上课时间</view><view class="section-description">所有课表共用这份时间表。生成后，也可以逐节微调。</view></view>
				<text class="tag">共 {{ times.length }} 节</text>
			</view>

			<view class="generator">
				<view class="subsection-title">按时段快速生成</view>
				<view v-for="period in periods" :key="period.id" class="period-row">
					<view class="period-name">{{ period.label }}</view>
					<view class="field"><label :for="'period-' + period.id + '-start'">开始时间</label><input :id="'period-' + period.id + '-start'" class="input" v-model="gen[period.startKey]" :aria-label="period.label + '开始时间'" placeholder="08:00" :maxlength="5" /></view>
					<view class="field"><label :for="'period-' + period.id + '-count'">节数</label><input :id="'period-' + period.id + '-count'" class="input" type="number" v-model="gen[period.countKey]" :aria-label="period.label + '节数'" placeholder="0" /></view>
				</view>
				<view class="duration-grid">
					<view class="field"><label for="class-duration">每节时长（分钟）</label><input id="class-duration" class="input" type="number" v-model="gen.classMin" aria-label="每节时长，分钟" placeholder="40" /></view>
					<view class="field"><label for="break-duration">课间时长（分钟）</label><input id="break-duration" class="input" type="number" v-model="gen.breakMin" aria-label="课间时长，分钟，可以为0" placeholder="10" /></view>
					<button tabindex="0" role="button" class="btn btn-ghost generate-button" @click="applyGenerate" @keydown.enter.prevent.stop="applyGenerate($event)" @keydown.space.prevent.stop="applyGenerate($event)">生成时间表</button>
				</view>
				<view class="field-hint">节数填 0 可关闭该时段，每天共 1 至 30 节。课间可以为 0 分钟。</view>
				<view v-if="generationPending" class="form-message" role="status">生成参数已修改，请先点击「生成时间表」查看结果，再逐节调整并保存。当前逐节修改不会被自动替换。</view>
			</view>

			<view class="subsection-heading"><view class="subsection-title">逐节调整</view><text class="field-hint">修改开始时间，会顺延同一时段的后续课程</text></view>
			<view class="time-table">
				<view class="time-row table-heading"><text>节次</text><text>开始时间</text><text></text><text>结束时间</text></view>
				<view class="time-row" v-for="(time, index) in times" :key="time.section">
					<text class="section-number">{{ index + 1 }}</text>
					<input :id="'time-start-' + index" class="input time-input" v-model="time.start" :aria-label="'第' + (index + 1) + '节开始时间'" placeholder="08:00" :maxlength="5" @focus="rememberStartTime(time)" @blur="handleStartTimeChange(time)" />
					<text class="time-separator">至</text>
					<input :id="'time-end-' + index" class="input time-input" v-model="time.end" :aria-label="'第' + (index + 1) + '节结束时间'" placeholder="08:40" :maxlength="5" />
				</view>
			</view>
			<view v-if="timesError" class="form-message error" role="alert">{{ timesError }}</view>
			<view v-else class="form-message" :class="{ success: !timesDirty }" role="status">{{ timesDirty ? '有未保存的更改，保存后才会更新课表。' : timesNotice }}</view>
			<view class="actions"><button tabindex="0" role="button" class="btn btn-ghost" @click="resetTimes" @keydown.enter.prevent.stop="resetTimes($event)" @keydown.space.prevent.stop="resetTimes($event)">恢复默认预览</button><button tabindex="0" role="button" class="btn btn-primary" @click="saveTimes" @keydown.enter.prevent.stop="saveTimes($event)" @keydown.space.prevent.stop="saveTimes($event)">保存上课时间</button></view>
		</view>

		<view v-else-if="tab === 'date'" id="settings-panel-date" class="settings-panel" role="tabpanel" aria-labelledby="settings-tab-date">
			<view class="section-heading"><view><view class="section-title">日期与周次</view><view class="section-description">每张课表单独保存开学日期，日期校准影响所有课表。</view></view></view>
			<view v-if="!editingScheduleId" class="empty-state"><view class="empty-title">先创建一张课表</view><view class="section-description">有了课表，就可以设置这个学期的开始日期。</view><button tabindex="0" role="button" class="btn btn-primary" @click="tab = 'manage'; openAdd()" @keydown.enter.prevent.stop="tab = 'manage'; openAdd()" @keydown.space.prevent.stop="tab = 'manage'; openAdd()">创建课表</button></view>
			<view v-else>
				<view class="field schedule-selector"><label>正在编辑的课表</label><picker :range="schedules" range-key="name" :value="activeScheduleIndex" @change="onPickDateSchedule"><button tabindex="0" role="button" class="select-button" aria-label="选择要编辑日期的课表" @keydown.enter.prevent.stop="activatePicker($event)" @keydown.space.prevent.stop="activatePicker($event)"><text>{{ currentScheduleName }}</text><text class="select-chevron">⌄</text></button></picker></view>
				<view class="date-grid">
					<view class="field"><label>学期开始日期</label><picker mode="date" :value="termStart" @change="onPickTermStart"><button tabindex="0" role="button" class="select-button" aria-label="选择学期开始日期" @keydown.enter.prevent.stop="activatePicker($event)" @keydown.space.prevent.stop="activatePicker($event)"><text>{{ termStart || '请选择日期' }}</text><text class="select-chevron">⌄</text></button></picker><view class="field-hint">通常选择第 1 周周一，也可以选择实际开学日。</view></view>
					<view class="field"><label>校准后的当前日期</label><picker mode="date" :value="calDate" @change="onPickCalDate"><button tabindex="0" role="button" class="select-button" aria-label="选择校准后的当前日期" @keydown.enter.prevent.stop="activatePicker($event)" @keydown.space.prevent.stop="activatePicker($event)"><text>{{ calDate || '请选择日期' }}</text><text class="select-chevron">⌄</text></button></picker><view class="field-hint">保存后，日期仍会随每天自然递增。</view></view>
				</view>
				<view class="date-preview" aria-live="polite"><text class="preview-label">计算预览</text><view class="preview-week">{{ computedWeekText }}</view><view class="preview-detail">{{ calDate }} · {{ previewWeekday }}，从 {{ termStart }} 起每 7 天计一周</view></view>
				<view class="calibration-state"><text class="status-dot" :class="{ enabled: hasCalibration }"></text><text>{{ hasCalibration ? '日期校准已启用' : '当前跟随设备日期' }}</text><text class="muted">设备今天：{{ deviceToday }}</text></view>
				<view v-if="dateError" class="form-message error" role="alert">{{ dateError }}</view>
				<view v-else class="form-message" :class="{ success: !dateDirty }" role="status">{{ dateDirty ? '当前为预览，尚未保存。' : dateNotice }}</view>
				<view class="actions"><button :aria-disabled="!hasCalibration" :tabindex="(!hasCalibration) ? -1 : 0" role="button" class="btn btn-ghost" :disabled="!hasCalibration" @click="clearCal" @keydown.enter.prevent.stop="!(!hasCalibration) && (clearCal($event))" @keydown.space.prevent.stop="!(!hasCalibration) && (clearCal($event))">恢复设备日期</button><button tabindex="0" role="button" class="btn btn-primary" @click="saveDate" @keydown.enter.prevent.stop="saveDate($event)" @keydown.space.prevent.stop="saveDate($event)">保存日期设置</button></view>
			</view>
		</view>

		<view v-else id="settings-panel-manage" class="settings-panel" role="tabpanel" aria-labelledby="settings-tab-manage">
			<view class="section-heading"><view><view class="section-title">我的课表</view><view class="section-description">按学期分别整理，切换后首页会显示选中的课表。</view></view><button tabindex="0" role="button" class="btn btn-primary create-button" @click="openAdd" @keydown.enter.prevent.stop="openAdd($event)" @keydown.space.prevent.stop="openAdd($event)">创建课表</button></view>
			<view v-if="nameEditor.mode" class="name-editor">
				<view class="subsection-title">{{ nameEditor.mode === 'add' ? '创建新课表' : '重命名课表' }}</view>
				<view class="field"><label for="schedule-name">课表名称</label><input id="schedule-name" class="input" v-model="nameEditor.name" :focus="true" aria-label="课表名称" placeholder="例如：大二上学期" @confirm="saveScheduleName" /></view>
				<view v-if="nameEditor.error" class="form-message error" role="alert">{{ nameEditor.error }}</view>
				<view class="editor-actions"><button tabindex="0" role="button" class="btn btn-ghost" @click="closeNameEditor" @keydown.enter.prevent.stop="closeNameEditor($event)" @keydown.space.prevent.stop="closeNameEditor($event)">取消</button><button tabindex="0" role="button" class="btn btn-primary" @click="saveScheduleName" @keydown.enter.prevent.stop="saveScheduleName($event)" @keydown.space.prevent.stop="saveScheduleName($event)">{{ nameEditor.mode === 'add' ? '确认创建' : '保存名称' }}</button></view>
			</view>
			<view v-if="schedules.length === 0" class="empty-state"><view class="empty-title">还没有课表</view><view class="section-description">创建第一张课表，再添加或导入课程。</view></view>
			<view v-else class="schedule-list">
				<view v-for="schedule in schedules" :key="schedule.id" class="schedule-row" :class="{ active: schedule.id === activeId }">
					<view class="schedule-info"><view class="schedule-name">{{ schedule.name }}</view><view class="schedule-meta"><text>{{ (schedule.courses || []).length }} 门课程</text><text v-if="schedule.id === activeId" class="active-label">正在使用</text></view></view>
					<view class="schedule-actions"><button :aria-disabled="schedule.id === activeId" :tabindex="(schedule.id === activeId) ? -1 : 0" role="button" class="text-button" :disabled="schedule.id === activeId" :aria-label="'切换到课表' + schedule.name" @click="switchSchedule(schedule.id)" @keydown.enter.prevent.stop="!(schedule.id === activeId) && (switchSchedule(schedule.id))" @keydown.space.prevent.stop="!(schedule.id === activeId) && (switchSchedule(schedule.id))">{{ schedule.id === activeId ? '当前课表' : '切换' }}</button><button tabindex="0" role="button" class="text-button" :aria-label="'重命名课表' + schedule.name" @click="openRename(schedule)" @keydown.enter.prevent.stop="openRename(schedule)" @keydown.space.prevent.stop="openRename(schedule)">重命名</button><button tabindex="0" role="button" class="text-button danger" :aria-label="'删除课表' + schedule.name" @click="delSchedule(schedule)" @keydown.enter.prevent.stop="delSchedule(schedule)" @keydown.space.prevent.stop="delSchedule(schedule)">删除</button></view>
				</view>
			</view>
			<view class="field-hint management-note">删除需要两次确认，课程和学期设置会一起移除，无法恢复。</view>
		</view>
	</view>
</template>

<script setup>
import { computed, reactive, ref } from 'vue'
import { onLoad, onShow } from '@dcloudio/uni-app'
import { ensureInitStorage, getDefaultClassTimes, generateClassTimes, getKeys, getStorage, setStorage, parseTimeToMinutes, formatMinutesToTime, validateClassTimes } from '@/utils/storage'
import { calcWeekNo, clearCalibratedDate, getEffectiveToday, isoToday, setCalibratedDate, toISODateOnly } from '@/utils/date'
import { addSchedule, deleteSchedule, getActiveScheduleId, getSchedules, setActiveScheduleId, renameSchedule, setScheduleTermStart, getScheduleTermStart } from '@/utils/timetable'

const tabs = [{ id: 'times', label: '上课时间' }, { id: 'date', label: '日期校准' }, { id: 'manage', label: '课表管理' }]
const periods = [
	{ id: 'morning', label: '上午', startKey: 'morningStart', countKey: 'morningSections' },
	{ id: 'afternoon', label: '下午', startKey: 'afternoonStart', countKey: 'afternoonSections' },
	{ id: 'evening', label: '晚上', startKey: 'eveningStart', countKey: 'eveningSections' }
]
const defaultRule = { morningStart: '08:00', morningSections: 5, afternoonStart: '13:30', afternoonSections: 4, eveningStart: '18:30', eveningSections: 4, classMin: 40, breakMin: 10 }
const tab = ref('times')
const times = ref([])
const gen = reactive({ ...defaultRule })
const savedTimes = ref('')
const savedRule = ref('')
const appliedRule = ref('')
const timesError = ref('')
const timesNotice = ref('已载入保存的上课时间。')
const focusedStart = ref(null)
const termStart = ref('')
const calDate = ref('')
const savedTermStart = ref('')
const savedCalDate = ref('')
const editingScheduleId = ref('')
const dateError = ref('')
const dateNotice = ref('已载入当前课表的日期设置。')
const hasCalibration = ref(false)
const deviceToday = ref(isoToday())
const schedules = ref([])
const activeId = ref('')
const nameEditor = reactive({ mode: '', id: '', name: '', error: '' })
const timesDirty = computed(() => JSON.stringify(times.value) !== savedTimes.value || JSON.stringify(gen) !== savedRule.value)
const generationPending = computed(() => ruleSignature() !== appliedRule.value || Number(gen.morningSections) + Number(gen.afternoonSections) + Number(gen.eveningSections) !== times.value.length)
const dateDirty = computed(() => termStart.value !== savedTermStart.value || calDate.value !== savedCalDate.value)
const currentScheduleName = computed(() => schedules.value.find(item => item.id === editingScheduleId.value)?.name || '未选择')
const activeScheduleIndex = computed(() => Math.max(0, schedules.value.findIndex(item => item.id === activeId.value)))

function parseCalendarDate(value) {
	const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ''))
	if (!match) return null
	const year = Number(match[1]), month = Number(match[2]), day = Number(match[3])
	const date = new Date(year, month - 1, day)
	return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day ? date : null
}
const computedWeekText = computed(() => {
	const start = parseCalendarDate(termStart.value), current = parseCalendarDate(calDate.value)
	if (!start || !current) return '请选择有效日期'
	const week = calcWeekNo(current, start)
	return week <= 0 ? '学期未开始' : '第 ' + week + ' 周'
})
const previewWeekday = computed(() => {
	const date = parseCalendarDate(calDate.value)
	return date ? ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][date.getDay()] : ''
})

function loadDateSettings() {
	const keys = getKeys()
	editingScheduleId.value = activeId.value
	termStart.value = getScheduleTermStart(editingScheduleId.value) || getStorage(keys.termStart, '')
	calDate.value = toISODateOnly(getEffectiveToday())
	savedTermStart.value = termStart.value
	savedCalDate.value = calDate.value
	hasCalibration.value = Boolean(getStorage(keys.calibratedDate, ''))
	deviceToday.value = isoToday()
	dateError.value = ''
	dateNotice.value = '已载入当前课表的日期设置。'
}
function refreshSchedules() {
	schedules.value = getSchedules()
	activeId.value = getActiveScheduleId()
	if (editingScheduleId.value !== activeId.value) loadDateSettings()
}
function refreshAll() {
	ensureInitStorage()
	const keys = getKeys()
	const storedTimes = getStorage(keys.classTimes, getDefaultClassTimes())
	times.value = Array.isArray(storedTimes) ? storedTimes.map(item => ({ ...item })) : getDefaultClassTimes()
	const rule = getStorage(keys.classTimeRule, null)
	for (const key of Object.keys(defaultRule)) gen[key] = rule?.[key] ?? defaultRule[key]
	savedTimes.value = JSON.stringify(times.value)
	savedRule.value = JSON.stringify(gen)
	appliedRule.value = ruleSignature()
	refreshSchedules()
	loadDateSettings()
}
function selectTab(value) {
	tab.value = value
	refreshSchedules()
}
function generatedTimes() {
	return generateClassTimes(gen.morningStart, gen.morningSections, gen.afternoonStart, gen.afternoonSections, gen.eveningStart, gen.eveningSections, gen.classMin, gen.breakMin)
}
function ruleSignature() {
	return JSON.stringify(Object.fromEntries(Object.keys(defaultRule).map(key => [key, key.endsWith('Start') ? String(gen[key] ?? '').trim() : Number(gen[key])])))
}
function applyGenerate() {
	try {
		times.value = generatedTimes()
		appliedRule.value = ruleSignature()
		timesError.value = ''
		uni.showToast({ title: '已生成预览，保存后生效', icon: 'none' })
	} catch (error) { timesError.value = error.message }
}
function rememberStartTime(timeItem) { focusedStart.value = { section: timeItem.section, start: timeItem.start } }
function handleStartTimeChange(timeItem) {
	if (focusedStart.value?.section === timeItem.section && focusedStart.value.start === timeItem.start) { focusedStart.value = null; return }
	focusedStart.value = null
	if (generationPending.value) { timesError.value = '生成参数已修改，请先生成时间表，再逐节调整'; return }
	const start = parseTimeToMinutes(timeItem.start)
	if (start === null) return
	const duration = Number(gen.classMin), interval = Number(gen.breakMin)
	if (String(gen.classMin ?? '').trim() === '' || String(gen.breakMin ?? '').trim() === '' || !Number.isInteger(duration) || duration < 1 || !Number.isInteger(interval) || interval < 0) return
	const index = times.value.findIndex(item => item.section === timeItem.section)
	if (index < 0) return
	const morning = Number(gen.morningSections), afternoon = Number(gen.afternoonSections)
	const periodEnd = index < morning ? morning : index < morning + afternoon ? morning + afternoon : times.value.length
	const draft = times.value.map(item => ({ ...item }))
	let next = start
	for (let i = index; i < Math.min(periodEnd, draft.length); i++) {
		const end = next + duration
		if (end >= 1440) { timesError.value = '调整后会超出当天，请缩短时长或提前开始时间'; return }
		draft[i].start = formatMinutesToTime(next)
		draft[i].end = formatMinutesToTime(end)
		next = end + interval
	}
	const error = validateClassTimes(draft)
	if (error) { timesError.value = error; return }
	times.value = draft
	timesError.value = ''
}
function saveTimes() {
	try {
		generatedTimes()
		if (generationPending.value) throw new Error('生成参数已修改，请先点击「生成时间表」。当前逐节修改已保留，尚未保存。')
		const error = validateClassTimes(times.value)
		if (error) throw new Error(error)
		const normalized = times.value.map((item, index) => ({ section: index + 1, start: item.start.trim(), end: item.end.trim() }))
		const keys = getKeys()
		setStorage(keys.classTimes, normalized)
		setStorage(keys.classTimeRule, JSON.parse(appliedRule.value))
		times.value = normalized
		savedTimes.value = JSON.stringify(times.value)
		savedRule.value = JSON.stringify(gen)
		timesError.value = ''
		timesNotice.value = '已保存，所有课表都会使用这份上课时间。'
		uni.showToast({ title: '上课时间已保存', icon: 'none' })
	} catch (error) { timesError.value = error.message || '保存失败，请重试' }
}
function resetTimes() {
	Object.assign(gen, defaultRule)
	times.value = getDefaultClassTimes()
	appliedRule.value = ruleSignature()
	timesError.value = ''
	uni.showToast({ title: '已恢复默认预览，保存后生效', icon: 'none' })
}
function onPickTermStart(event) { termStart.value = event.detail.value; dateError.value = '' }
function onPickCalDate(event) { calDate.value = event.detail.value; dateError.value = '' }
function onPickDateSchedule(event) {
	const schedule = schedules.value[Number(event.detail.value)]
	if (schedule) switchSchedule(schedule.id)
}
function clearCal() {
	try {
		clearCalibratedDate()
		calDate.value = isoToday()
		savedCalDate.value = calDate.value
		hasCalibration.value = false
		dateError.value = ''
		dateNotice.value = '已恢复设备日期，学期开始日期保持不变。'
		uni.showToast({ title: '已恢复设备日期', icon: 'none' })
	} catch (error) { dateError.value = error.message || '恢复失败，请重试' }
}
function saveDate() {
	if (!editingScheduleId.value || !getSchedules().some(item => item.id === editingScheduleId.value)) { dateError.value = '请先选择一张存在的课表'; return }
	if (getActiveScheduleId() !== editingScheduleId.value) {
		refreshSchedules()
		loadDateSettings()
		dateError.value = '活动课表已改变，已重新载入日期，请核对后再保存'
		return
	}
	if (!parseCalendarDate(termStart.value) || !parseCalendarDate(calDate.value)) { dateError.value = '请选择有效的学期开始日期和校准日期'; return }
	try {
		setScheduleTermStart(editingScheduleId.value, termStart.value)
		setCalibratedDate(calDate.value)
		savedTermStart.value = termStart.value
		savedCalDate.value = calDate.value
		hasCalibration.value = true
		dateError.value = ''
		dateNotice.value = '已保存至「' + currentScheduleName.value + '」，当前为' + computedWeekText.value + '。'
		uni.showToast({ title: '日期设置已保存', icon: 'none' })
	} catch (error) { dateError.value = error.message || '保存失败，请重试' }
}
function switchSchedule(id) {
	if (id === activeId.value || !getSchedules().some(item => item.id === id)) return
	const apply = () => {
		setActiveScheduleId(id)
		refreshSchedules()
		loadDateSettings()
		uni.showToast({ title: '已切换课表', icon: 'none' })
	}
	if (dateDirty.value) {
		uni.showModal({ title: '切换课表', content: '当前日期设置尚未保存，切换会放弃这次修改。是否继续？', confirmText: '继续切换', success: result => { if (result.confirm) apply() } })
	} else apply()
}
function delSchedule(schedule) {
	const id = schedule.id
	uni.showModal({
		title: '删除课表', content: '确定删除「' + schedule.name + '」吗？该课表包含 ' + (schedule.courses || []).length + ' 门课程。', confirmText: '继续删除', confirmColor: '#B6424B',
		success: first => {
			if (!first.confirm) return
			uni.showModal({
				title: '最后确认', content: '删除后，课程和学期设置都无法恢复。确认永久删除「' + schedule.name + '」？', confirmText: '确认删除', confirmColor: '#B6424B',
				success: second => {
					if (!second.confirm || !getSchedules().some(item => item.id === id)) return
					deleteSchedule(id)
					if (nameEditor.id === id) closeNameEditor()
					refreshSchedules()
					uni.showToast({ title: '课表已删除', icon: 'none' })
				}
			})
		}
	})
}
function openAdd() { Object.assign(nameEditor, { mode: 'add', id: '', name: '', error: '' }) }
function openRename(schedule) { Object.assign(nameEditor, { mode: 'rename', id: schedule.id, name: schedule.name || '', error: '' }) }
function closeNameEditor() { Object.assign(nameEditor, { mode: '', id: '', name: '', error: '' }) }
function saveScheduleName() {
	const name = nameEditor.name.trim()
	if (!name) { nameEditor.error = '请输入课表名称'; return }
	try {
		const creating = nameEditor.mode === 'add'
		if (creating) addSchedule(name)
		else {
			if (!getSchedules().some(item => item.id === nameEditor.id)) { nameEditor.error = '这张课表已不存在，请重新选择'; return }
			renameSchedule(nameEditor.id, name)
		}
		closeNameEditor()
		refreshSchedules()
		if (creating) loadDateSettings()
		uni.showToast({ title: creating ? '课表已创建' : '名称已更新', icon: 'none' })
	} catch (error) { nameEditor.error = error.message || '保存失败，请重试' }
}

function activatePicker(event) {
	// #ifdef H5
	event.currentTarget?.click?.()
	// #endif
}

onLoad(query => {
	if (tabs.some(item => item.id === query?.tab)) tab.value = query.tab
	refreshAll()
})
onShow(() => { refreshSchedules() })
</script>

<style lang="scss" scoped>
.settings-page { width: 100%; max-width: 920px; margin: 0 auto; padding: 24px 16px 48px; box-sizing: border-box; color: var(--ink, #243047); }
.page-heading { margin-bottom: 24px; }
.eyebrow { color: var(--brand, #485EDB); font-size: 12px; font-weight: 700; letter-spacing: 1.5px; }
.page-title { margin-top: 6px; font-size: 30px; line-height: 1.3; font-weight: 750; letter-spacing: -0.6px; }
.page-description { margin-top: 10px; color: var(--muted, #66718A); font-size: 14px; line-height: 1.7; max-width: 65ch; }
.settings-tabs { display: flex; gap: 4px; padding: 4px; margin-bottom: 28px; border-radius: 14px; background: var(--surface-soft, #F0F2F8); }
.settings-tab { flex: 1; min-width: 0; min-height: 44px; margin: 0; padding: 10px 4px; border-radius: 10px; border: 0; background: transparent; color: var(--muted, #66718A); font-size: 14px; font-weight: 600; line-height: 24px; }
.settings-tab::after, .select-button::after, .text-button::after { border: 0; }
.settings-tab.selected { background: var(--surface, #FDFDFF); color: var(--brand, #485EDB); box-shadow: 0 2px 6px rgba(36,48,71,.06); }
.settings-panel { min-width: 0; }
.section-heading { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; margin-bottom: 24px; }
.section-title { font-size: 21px; line-height: 1.4; font-weight: 700; }
.section-description { color: var(--muted, #66718A); font-size: 13px; line-height: 1.75; margin-top: 7px; max-width: 65ch; }
.section-heading .tag { flex-shrink: 0; margin-top: 3px; }
.subsection-title { font-size: 16px; line-height: 1.5; font-weight: 650; }
.generator { background: var(--surface-soft, #F0F2F8); border-radius: 16px; padding: 18px 14px; margin-bottom: 28px; }
.period-row { display: grid; grid-template-columns: 40px minmax(0, 1fr) minmax(70px, .58fr); gap: 12px; align-items: end; margin-top: 16px; }
.period-name { font-size: 14px; font-weight: 650; line-height: 44px; }
.field { min-width: 0; }
.field label { display: block; margin-bottom: 7px; font-size: 12px; line-height: 1.5; color: var(--muted, #66718A); }
.input { width: 100%; min-width: 0; height: 44px; padding: 0 12px; box-sizing: border-box; border: 1px solid var(--line, #E2E6F0); border-radius: 10px; background: var(--surface, #FDFDFF); color: var(--ink, #243047); font-size: 15px; line-height: normal; }
.duration-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px 12px; align-items: end; margin-top: 24px; }
.generate-button { grid-column: 1 / -1; width: 100%; }
.field-hint { display: block; color: var(--muted, #66718A); font-size: 12px; line-height: 1.7; margin-top: 10px; }
.subsection-heading { display: flex; flex-direction: column; gap: 2px; margin-bottom: 12px; }
.subsection-heading .field-hint { margin-top: 2px; }
.time-table { border-top: 1px solid var(--line, #E2E6F0); }
.time-row { display: grid; grid-template-columns: 36px minmax(0, 1fr) 20px minmax(0, 1fr); gap: 8px; align-items: center; padding: 8px 0; border-bottom: 1px solid var(--line, #E2E6F0); }
.table-heading { border: 0; padding-top: 14px; padding-bottom: 6px; color: var(--muted, #66718A); font-size: 12px; }
.section-number { font-size: 14px; font-weight: 650; text-align: center; font-variant-numeric: tabular-nums; }
.time-input { font-variant-numeric: tabular-nums; }
.time-separator { color: var(--muted, #66718A); font-size: 12px; text-align: center; }
.actions { display: flex; gap: 10px; margin-top: 16px; flex-wrap: wrap; }
.actions .btn { flex: 1; min-width: 115px; }
.form-message { margin-top: 18px; min-height: 21px; font-size: 13px; line-height: 1.65; color: var(--muted, #66718A); overflow-wrap: anywhere; }
.form-message.error { color: var(--danger, #B6424B); }
.form-message.success { color: var(--success, #317B68); }
.schedule-selector { max-width: 440px; margin-bottom: 24px; }
.select-button { display: flex; align-items: center; justify-content: space-between; gap: 8px; width: 100%; min-width: 0; min-height: 46px; margin: 0; padding: 10px 12px; border: 1px solid var(--line, #E2E6F0); border-radius: 10px; background: var(--surface, #FDFDFF); color: var(--ink, #243047); text-align: left; font-size: 15px; line-height: 24px; white-space: normal; overflow-wrap: anywhere; }
.select-chevron { flex-shrink: 0; color: var(--muted, #66718A); }
.date-grid { display: grid; gap: 20px; }
.date-preview { margin-top: 28px; padding: 20px; background: var(--brand-soft, #EDF0FF); border-radius: 14px; }
.preview-label { color: var(--brand, #485EDB); font-size: 12px; font-weight: 600; }
.preview-week { margin-top: 6px; font-size: 25px; font-weight: 700; color: var(--ink, #243047); }
.preview-detail { font-size: 12px; line-height: 1.7; margin-top: 8px; color: var(--muted, #66718A); }
.calibration-state { display: flex; flex-wrap: wrap; align-items: center; gap: 7px; margin-top: 18px; font-size: 12px; line-height: 1.7; }
.calibration-state .muted { flex-basis: 100%; margin-left: 13px; }
.status-dot { width: 6px; height: 6px; border-radius: 50%; background: var(--muted, #66718A); }
.status-dot.enabled { background: var(--success, #317B68); }
.create-button { flex-shrink: 0; }
.name-editor { background: var(--surface-soft, #F0F2F8); padding: 18px; border-radius: 14px; margin-bottom: 20px; }
.name-editor .field { margin-top: 14px; }
.editor-actions { display: flex; justify-content: flex-end; gap: 10px; margin-top: 16px; }
.schedule-list { border-top: 1px solid var(--line, #E2E6F0); }
.schedule-row { display: flex; flex-direction: column; gap: 12px; padding: 20px 0; border-bottom: 1px solid var(--line, #E2E6F0); }
.schedule-info { min-width: 0; }
.schedule-name { font-size: 16px; font-weight: 650; line-height: 1.5; overflow-wrap: anywhere; }
.schedule-meta { display: flex; gap: 12px; margin-top: 5px; color: var(--muted, #66718A); font-size: 12px; }
.active-label { color: var(--brand, #485EDB); font-weight: 600; }
.schedule-actions { display: flex; flex-wrap: wrap; gap: 8px; }
.text-button { min-height: 44px; margin: 0; padding: 10px 13px; border-radius: 9px; background: var(--surface-soft, #F0F2F8); color: var(--brand, #485EDB); font-size: 13px; line-height: 24px; font-weight: 600; }
.text-button.danger { background: transparent; color: var(--danger, #B6424B); }
.text-button[disabled] { background: transparent; color: var(--muted, #66718A); opacity: .7; }
.management-note { margin-top: 18px; }
.empty-state { padding: 32px 0; text-align: center; }
.empty-title { font-size: 18px; font-weight: 650; }
.empty-state .section-description { margin-left: auto; margin-right: auto; }
.empty-state .btn { display: inline-flex; margin-top: 20px; }
@media (min-width: 640px) {
	.settings-page { padding: 32px 28px 56px; }
	.page-title { font-size: 34px; }
	.generator { padding: 22px; }
	.period-row { grid-template-columns: 60px minmax(0, 1fr) minmax(0, .7fr); gap: 20px; }
	.duration-grid { grid-template-columns: repeat(2, minmax(0, 1fr)) auto; gap: 20px; }
	.generate-button { grid-column: auto; width: auto; }
	.subsection-heading { flex-direction: row; align-items: center; justify-content: space-between; gap: 16px; }
	.subsection-heading .field-hint { text-align: right; }
	.time-row { grid-template-columns: 60px minmax(0, 1fr) 32px minmax(0, 1fr); gap: 16px; }
	.actions { justify-content: flex-end; }
	.actions .btn { flex: 0 1 auto; min-width: 150px; }
	.date-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 24px; }
	.schedule-row { flex-direction: row; align-items: center; justify-content: space-between; gap: 24px; }
	.schedule-actions { flex-shrink: 0; }
	.calibration-state .muted { flex-basis: auto; margin-left: 8px; }
}
@media (max-width: 360px) {
	.section-heading { gap: 10px; flex-wrap: wrap; }
	.settings-tab { font-size: 13px; }
	.period-row { gap: 8px; grid-template-columns: 34px minmax(0, 1fr) minmax(60px, .58fr); }
	.input { padding-left: 9px; padding-right: 9px; }
}
@media (max-width: 719px) {
  .settings-page { padding: 14px 16px calc(28px + env(safe-area-inset-bottom)); }
  .page-heading { margin-bottom: 16px; }
  .eyebrow, .page-title { display: none; }
  .page-description { font-size: 13px; margin-top: 0; }
  .settings-tabs { margin-bottom: 20px; padding: 3px; border-radius: 10px; }
  .settings-tab { font-size: 13px; }
  .section-heading { margin-bottom: 18px; gap: 12px; }
  .section-title { font-size: 18px; }.section-description { font-size: 12px; }
  .generator { padding: 16px 12px; border-radius: 12px; margin-bottom: 22px; }
  .period-row { gap: 10px; margin-top: 14px; grid-template-columns: 34px minmax(0, 1fr) minmax(60px, .65fr); }
  .input, .select-button { font-size: 16px; min-height: 46px; }
  .duration-grid { margin-top: 18px; }
  .field-hint { font-size: 11px; }
  .date-grid { grid-template-columns: minmax(0,1fr); gap: 18px; }
  .schedule-selector { margin-bottom: 18px; }
  .date-preview { margin-top: 20px; padding: 18px; }
  .preview-week { font-size: 22px; }
  .schedule-row { flex-direction: column; align-items: stretch; gap: 12px; padding: 16px 0; }
  .schedule-actions { gap: 8px; }.text-button { padding: 10px 12px; }
  .actions { gap: 8px; padding-top: 8px; }.actions .btn { flex: 1; min-width: 0; font-size: 13px; padding: 11px 8px; min-height: 48px; }
  .create-button { font-size: 13px; padding: 10px 12px; }
  .name-editor { padding: 16px 12px; }
}
</style>
