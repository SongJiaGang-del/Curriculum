<template>
	<view class="home-page" @keydown="onKeyboard">
		<view class="home-heading">
			<view class="heading-copy">
		<view class="eyebrow">课表</view>
		<button tabindex="0" role="button" class="schedule-title" aria-label="切换当前课表" @click="showModal('switch')" @keydown.enter.prevent.stop="showModal('switch')" @keydown.space.prevent.stop="showModal('switch')"><text>{{ activeSchedule?.name || '我的课表' }}</text><text class="title-chevron">⌄</text></button>
		<view class="today-line"><text>{{ dateText }} {{ getWeekdayCN(today) }}</text><text>·</text><text>{{ currentWeekText }}</text><button tabindex="0" role="button" v-if="isCalibrated" class="calibration-tag" @click="goSetting('date')" @keydown.enter.prevent.stop="goSetting('date')" @keydown.space.prevent.stop="goSetting('date')">已校准日期</button></view></view>
			<view class="desktop-actions"><button tabindex="0" role="button" class="btn btn-primary" @click="openAdd()" @keydown.enter.prevent.stop="openAdd()" @keydown.space.prevent.stop="openAdd()">＋ 新增课程</button>
		<button tabindex="0" role="button" class="btn btn-ghost" @click="showModal('import')" @keydown.enter.prevent.stop="showModal('import')" @keydown.space.prevent.stop="showModal('import')">导入课表</button>
		<button tabindex="0" role="button" class="btn btn-ghost" @click="goSetting('times')" @keydown.enter.prevent.stop="goSetting('times')" @keydown.space.prevent.stop="goSetting('times')">设置</button></view>
		</view>
		<view class="week-browse-area" @touchstart="onTouchStart" @touchmove="onTouchMove" @touchend="onTouchEnd" @touchcancel="cancelWeekSwipe">
		<view class="week-toolbar" :class="{ 'picker-open': weekPickerOpen }">
			<view class="week-navigation"><text class="swipe-hint">左右滑动</text><button :aria-disabled="displayWeek <= 1" :tabindex="(displayWeek <= 1) ? -1 : 0" role="button" class="icon-button week-arrow" aria-label="上一周" :disabled="displayWeek <= 1" @click="moveWeek(-1)" @keydown.enter.prevent.stop="!(displayWeek <= 1) && (moveWeek(-1))" @keydown.space.prevent.stop="!(displayWeek <= 1) && (moveWeek(-1))">‹</button>
		<button class="week-caption" tabindex="0" role="button" :aria-label="'选择周次，当前第 ' + displayWeek + ' 周'" aria-haspopup="listbox" :aria-expanded="weekPickerOpen" aria-controls="week-options" @click="toggleWeekPicker" @keydown.enter.prevent.stop="toggleWeekPicker" @keydown.space.prevent.stop="toggleWeekPicker">
		<view class="week-title">第 {{ displayWeek }} 周<text class="week-chevron" :class="{ expanded: weekPickerOpen }">⌄</text></view>
		<view class="date-range">{{ weekRange }}</view></button>
		<button :aria-disabled="displayWeek >= maxWeek" :tabindex="(displayWeek >= maxWeek) ? -1 : 0" role="button" class="icon-button week-arrow" aria-label="下一周" :disabled="displayWeek >= maxWeek" @click="moveWeek(1)" @keydown.enter.prevent.stop="!(displayWeek >= maxWeek) && (moveWeek(1))" @keydown.space.prevent.stop="!(displayWeek >= maxWeek) && (moveWeek(1))">›</button>
		<button :aria-disabled="viewWeek === 0" :tabindex="(viewWeek === 0) ? -1 : 0" role="button" class="return-button" :disabled="viewWeek === 0" @click="goCurrent" @keydown.enter.prevent.stop="!(viewWeek === 0) && (goCurrent($event))" @keydown.space.prevent.stop="!(viewWeek === 0) && (goCurrent($event))">回本周</button></view>
			<view v-if="weekPickerOpen" class="week-picker" @touchstart.stop @touchmove.stop @touchend.stop @touchcancel.stop>
				<view class="week-picker-heading"><text>选择周次</text><text class="muted">共 {{ maxWeek }} 周</text></view>
				<view id="week-options" class="week-options" role="listbox" aria-label="课表周次">
					<button v-for="week in maxWeek" :key="week" class="week-option" :class="{ selected: week === displayWeek }" role="option" :aria-selected="week === displayWeek" :aria-label="'第 ' + week + ' 周' + (week === weekNo ? '，本周' : '')" tabindex="0" @click="selectWeek(week)" @keydown.enter.prevent.stop="selectWeek(week)" @keydown.space.prevent.stop="selectWeek(week)" @keydown="onWeekOptionKey($event, week)"><text>第 {{ week }} 周</text><text v-if="week === weekNo" class="current-week-dot" aria-hidden="true"></text></button>
				</view>
			</view>
		</view>
		<view class="display-toolbar"><text class="display-summary">{{ allCourses.length ? (displayWeek === weekNo ? '本周' : '第 ' + displayWeek + ' 周') + ' ' + activeCourseCount + ' 门课程' : '学期课表' }}</text>
			<view class="view-switch" role="tablist" aria-label="课表显示方式"><button tabindex="0" class="view-button" :class="{ selected: viewMode === 'week' }" role="tab" :aria-selected="viewMode === 'week'" @click="viewMode = 'week'" @keydown.enter.prevent.stop="viewMode = 'week'" @keydown.space.prevent.stop="viewMode = 'week'">周课表</button>
		<button tabindex="0" class="view-button" :class="{ selected: viewMode === 'agenda' }" role="tab" :aria-selected="viewMode === 'agenda'" @click="viewMode = 'agenda'" @keydown.enter.prevent.stop="viewMode = 'agenda'" @keydown.space.prevent.stop="viewMode = 'agenda'">日程</button></view>
		</view>
		<view v-if="weekNo <= 0 && viewWeek === 0" class="semester-note">学期尚未开始，正在预览第 1 周。可以到日期设置调整开学日期。</view>
		<view v-show="!allCourses.length" class="home-empty">
		<view class="empty-symbol">＋</view>
		<view class="empty-title">从第一门课开始</view>
		<view class="empty-description">导入学校课表，或手动添加课程。</view>
		<view class="empty-actions"><button tabindex="0" role="button" class="btn btn-primary" @click="openAdd()" @keydown.enter.prevent.stop="openAdd()" @keydown.space.prevent.stop="openAdd()">添加第一门课</button>
		<button tabindex="0" role="button" class="btn btn-ghost" @click="showModal('import')" @keydown.enter.prevent.stop="showModal('import')" @keydown.space.prevent.stop="showModal('import')">导入课表</button></view>
		<view class="empty-footnote">课程只保存在当前设备中。</view></view>
		<view v-show="allCourses.length > 0 && viewMode === 'week'" class="weekly-view">
				<scroll-view class="week-scroll" :scroll-x="false" :show-scrollbar="false">
				<view class="week-grid">
					<view class="time-column">
		<view class="grid-day-heading time-heading">节次</view>
		<view v-for="section in sectionRows" :key="section.section" class="section-time" :style="{ height: cellHeight + 'px' }"><text class="section-number">{{ section.section }}</text><text>{{ section.start || '待设置' }}</text><text>{{ section.end }}</text></view></view>
					<view v-for="day in days" :key="day.day" class="day-column" :class="{ 'is-today': day.iso === dateText }">
						<view class="grid-day-heading"><text class="day-label">{{ day.label }}</text><text class="day-date">{{ day.sub }}</text><text v-if="day.iso === dateText" class="today-dot"></text></view>
						<view class="day-canvas" :style="{ height: boardHeight + 'px' }">
		<view v-for="section in sectionRows" :key="section.section" class="grid-slot" :style="{ height: cellHeight + 'px' }" @tap="onCellTap(day.day, section.section)"></view>
		<button tabindex="0" role="button" v-for="group in groupedCourses[day.day]" :key="group.key" class="course-block" :class="{ muted: courseState(group.primary) !== '本周课程', 'single-section': group.start === group.end, 'multiple-courses': group.members.length > 1 }" :style="groupStyle(group)" :aria-label="groupAccessibleName(group)" @click.stop="openGroup(group)" @longpress.stop="onLongPress(group)" @keydown.enter.prevent.stop="openGroup(group)" @keydown.space.prevent.stop="openGroup(group)">
		<view class="course-name">{{ group.primary.name }}</view>
		<view class="course-room">{{ group.primary.room || '教室待定' }}</view>
		<view class="course-teacher">{{ group.primary.teacher || '教师待定' }}</view>
		<view v-if="group.activeNames.length > 1" class="course-alternative">同时：{{ group.activeNames.slice(1).join('、') }}</view>
		<view v-if="!isCourseInDisplayWeek(group.primary) || group.members.length > 1" class="course-flags"><text v-if="!isCourseInDisplayWeek(group.primary)" class="course-status">非本周</text><text v-if="group.members.length > 1" class="course-count">{{ group.members.length }}门</text></view></button></view>
					</view>
				</view>
			</scroll-view>
			<view class="board-footnote">左右滑动切换周次，点课程查看详情，双击空白格添加课程。</view>
		</view>
		<view v-show="allCourses.length > 0 && viewMode === 'agenda'" class="agenda-view">
			<view class="agenda-days" role="tablist" aria-label="选择日程日期"><button tabindex="0" v-for="day in days" :key="day.day" class="agenda-day" :class="{ selected: selectedDay === day.day, today: day.iso === dateText }" role="tab" :aria-selected="selectedDay === day.day" @click="selectedDay = day.day" @keydown.enter.prevent.stop="selectedDay = day.day" @keydown.space.prevent.stop="selectedDay = day.day"><text>{{ day.label }}</text><text class="agenda-day-date">{{ day.sub }}</text></button></view>
			<view class="agenda-heading">
		<view class="section-title">{{ selectedDayLabel }}的日程</view><text class="muted">{{ agendaCourses.filter(isCourseInDisplayWeek).length }} 门课程 · 第 {{ displayWeek }} 周</text></view>
			<view v-if="!agendaCourses.length" class="agenda-empty">
		<view class="empty-title">这一天没有课程</view>
		<view class="empty-description">留一点时间给自习、休息，或添加新的安排。</view>
		<button tabindex="0" role="button" class="btn btn-ghost" @click="openAdd(selectedDay)" @keydown.enter.prevent.stop="openAdd(selectedDay)" @keydown.space.prevent.stop="openAdd(selectedDay)">新增这一天的课程</button></view>
			<button tabindex="0" role="button" v-for="course in agendaCourses" :key="course.id" class="agenda-course" :style="courseColors(course)" @click="openCourse(course)" @longpress="requestDelete(course)" @keydown.enter.prevent.stop="openCourse(course)" @keydown.space.prevent.stop="openCourse(course)">
		<view class="agenda-time"><text>{{ courseTime(course).split('–')[0] }}</text><text class="muted">{{ sectionLabel(course) }}</text></view>
		<view class="agenda-course-body">
		<view class="agenda-course-name">{{ course.name }}</view>
		<view class="agenda-course-meta">{{ course.room || '教室待定' }}<text v-if="course.teacher"> · {{ course.teacher }}</text></view>
		<view class="agenda-course-weeks">{{ formatWeeksText(course.weeks) }}</view></view><text class="agenda-status">{{ courseState(course) }}</text><text class="agenda-chevron">›</text></button>
		</view>
		</view>
		<view v-if="weekPickerOpen" class="week-picker-dismiss" @click="closeWeekPicker" @touchstart.stop @touchmove.stop @touchend.stop @touchcancel.stop></view>
		<view class="mobile-dock safe-bottom"><button tabindex="0" role="button" class="dock-button primary" @click="openAdd()" @keydown.enter.prevent.stop="openAdd()" @keydown.space.prevent.stop="openAdd()"><image class="dock-icon" src="/static/ui/add.svg" aria-hidden="true" /><text>新增课程</text></button>
		<button tabindex="0" role="button" class="dock-button" @click="showModal('import')" @keydown.enter.prevent.stop="showModal('import')" @keydown.space.prevent.stop="showModal('import')"><image class="dock-icon" src="/static/ui/import.svg" aria-hidden="true" /><text>导入课表</text></button>
		<button tabindex="0" role="button" class="dock-button" @click="goSetting('times')" @keydown.enter.prevent.stop="goSetting('times')" @keydown.space.prevent.stop="goSetting('times')"><image class="dock-icon" src="/static/ui/settings.svg" aria-hidden="true" /><text>设置</text></button></view>
		<view v-if="modal" class="overlay-mask" @click="closeModal">
		<view id="home-dialog" class="modal home-modal" role="dialog" aria-modal="true" aria-labelledby="home-dialog-title" tabindex="-1" @click.stop>
			<view class="modal-heading">
		<view id="home-dialog-title" class="modal-title">{{ modalTitle }}</view>
		<button tabindex="0" role="button" class="close-button" aria-label="关闭弹窗" @click="closeModal" @keydown.enter.prevent.stop="closeModal($event)" @keydown.space.prevent.stop="closeModal($event)">×</button></view>
			<view v-if="modal === 'import'" class="import-options">
		<view class="modal-description">选择你手头已有的课表来源。</view>
		<button tabindex="0" role="button" class="import-option" @click="goImport('jw')" @keydown.enter.prevent.stop="goImport('jw')" @keydown.space.prevent.stop="goImport('jw')">
		<view>
		<view class="option-title">教务系统</view>
		<view class="option-note">选择学校，按页面指引提取课表</view></view><text>›</text></button>
		<button tabindex="0" role="button" class="import-option" @click="goImport('excel')" @keydown.enter.prevent.stop="goImport('excel')" @keydown.space.prevent.stop="goImport('excel')">
		<view>
		<view class="option-title">Excel 文件</view>
		<view class="option-note">导入 .xlsx，预览后再保存</view></view><text>›</text></button>
		<button tabindex="0" role="button" class="import-option" @click="goImport('html')" @keydown.enter.prevent.stop="goImport('html')" @keydown.space.prevent.stop="goImport('html')">
		<view>
		<view class="option-title">网页 HTML</view>
		<view class="option-note">粘贴已复制的课表网页源码</view></view><text>›</text></button></view>
			<view v-else-if="modal === 'switch'">
		<view v-if="!schedules.length" class="modal-description">还没有课表。你可以直接新增课程，或去课表管理创建。</view>
		<button tabindex="0" role="button" v-for="schedule in schedules" :key="schedule.id" class="switch-option" :class="{ selected: schedule.id === activeSchedule?.id }" @click="pickSchedule(schedule.id)" @keydown.enter.prevent.stop="pickSchedule(schedule.id)" @keydown.space.prevent.stop="pickSchedule(schedule.id)">
		<view>
		<view class="option-title">{{ schedule.name }}</view>
		<view class="option-note">{{ (schedule.courses || []).length }} 门课程</view></view><text>{{ schedule.id === activeSchedule?.id ? '当前' : '切换' }}</text></button>
		<button tabindex="0" role="button" class="btn btn-ghost manage-link" @click="goSetting('manage')" @keydown.enter.prevent.stop="goSetting('manage')" @keydown.space.prevent.stop="goSetting('manage')">管理与创建课表</button></view>
			<view v-else-if="modal === 'course' && detailCourse">
		<view v-if="detailCourses.length > 1" class="detail-alternatives">
		<view class="field-label">同一时段共 {{ detailCourses.length }} 门课程，点击切换</view>
		<button tabindex="0" role="button" v-for="course in detailCourses" :key="course.id" class="alternative-button" :class="{ selected: detailCourse.id === course.id }" @click="detailId = course.id" @keydown.enter.prevent.stop="detailId = course.id" @keydown.space.prevent.stop="detailId = course.id"><text>{{ course.name }}</text><text class="alternative-week">{{ formatWeeksText(course.weeks) }}</text></button></view>
		<view class="detail-course-name">{{ detailCourse.name }}</view>
		<view class="detail-status" :style="courseColors(detailCourse)">{{ courseState(detailCourse) }}</view>
		<view class="detail-row"><text>上课时间</text><text>{{ weekdayLabels[Number(detailCourse.day) - 1] }} · {{ courseTime(detailCourse) }}</text></view>
		<view class="detail-row"><text>节次</text><text>{{ sectionLabel(detailCourse) }}</text></view>
		<view class="detail-row"><text>教室</text><text>{{ detailCourse.room || '未填写' }}</text></view>
		<view class="detail-row"><text>教师</text><text>{{ detailCourse.teacher || '未填写' }}</text></view>
		<view class="detail-row"><text>上课周次</text><text>{{ formatWeeksText(detailCourse.weeks) }}</text></view>
		<view class="modal-actions"><button tabindex="0" role="button" class="btn btn-danger" @click="requestDelete(detailCourse)" @keydown.enter.prevent.stop="requestDelete(detailCourse)" @keydown.space.prevent.stop="requestDelete(detailCourse)">删除课程</button>
		<button tabindex="0" role="button" class="btn btn-primary" @click="openEdit(detailCourse)" @keydown.enter.prevent.stop="openEdit(detailCourse)" @keydown.space.prevent.stop="openEdit(detailCourse)">编辑课程</button></view></view>
			<view v-else-if="modal === 'editor'" class="course-editor">
		<view class="modal-description">{{ editor.id ? '修改这门课程，保留原有课程记录。' : '填写课程后保存，随后就能在课表中看到它。' }}</view>
		<view class="field"><label for="course-name">课程名称 <text class="required">*</text></label><input id="course-name" class="input" v-model="editor.form.name" aria-label="课程名称，必填" placeholder="例如：线性代数" /></view>
		<view class="editor-grid">
		<view class="field"><label for="course-room">教室（可选）</label><input id="course-room" class="input" v-model="editor.form.room" aria-label="教室" placeholder="例如：A101" /></view>
		<view class="field"><label for="course-teacher">教师（可选）</label><input id="course-teacher" class="input" v-model="editor.form.teacher" aria-label="教师" placeholder="教师姓名" /></view></view>
		<view class="field"><label>上课星期</label><picker :range="weekdayLabels" :value="Number(editor.form.day) - 1" @change="editor.form.day = Number($event.detail.value) + 1"><button tabindex="0" role="button" class="picker-button" aria-label="选择上课星期" @keydown.enter.prevent.stop="activatePicker($event)" @keydown.space.prevent.stop="activatePicker($event)">{{ weekdayLabels[Number(editor.form.day) - 1] }}<text>⌄</text></button></picker></view>
		<view class="editor-grid">
		<view class="field"><label>开始节次</label><picker :range="sectionOptions" :value="Number(editor.form.startSection) - 1" @change="onPickStart"><button tabindex="0" role="button" class="picker-button" aria-label="选择开始节次" @keydown.enter.prevent.stop="activatePicker($event)" @keydown.space.prevent.stop="activatePicker($event)">第 {{ editor.form.startSection }} 节<text>⌄</text></button></picker></view>
		<view class="field"><label>结束节次</label><picker :range="sectionOptions" :value="Number(editor.form.endSection) - 1" @change="editor.form.endSection = Number($event.detail.value) + 1"><button tabindex="0" role="button" class="picker-button" aria-label="选择结束节次" @keydown.enter.prevent.stop="activatePicker($event)" @keydown.space.prevent.stop="activatePicker($event)">第 {{ editor.form.endSection }} 节<text>⌄</text></button></picker></view></view>
		<view class="field"><label for="course-weeks">上课周次</label><input id="course-weeks" class="input" v-model="editor.form.weekText" aria-label="上课周次" placeholder="例如：1-16周、1-16周(单)、不限周次" />
		<view class="field-hint">支持分段，如 1-2、4-10 周；留空默认 1-16 周。</view></view>
		<view v-if="editor.error" class="form-error" role="alert">{{ editor.error }}</view>
		<view class="modal-actions"><button tabindex="0" role="button" class="btn btn-ghost" @click="closeModal" @keydown.enter.prevent.stop="closeModal($event)" @keydown.space.prevent.stop="closeModal($event)">取消</button>
		<button tabindex="0" role="button" class="btn btn-primary" @click="saveCourse" @keydown.enter.prevent.stop="saveCourse($event)" @keydown.space.prevent.stop="saveCourse($event)">{{ editor.id ? '保存修改' : '保存课程' }}</button></view></view>
		</view></view>
	</view>
</template>
<script setup>
import { computed, nextTick, onMounted, onUnmounted, reactive, ref } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import { ensureInitStorage, getDefaultClassTimes, getKeys, getStorage, parseTimeToMinutes, toISODate } from '@/utils/storage'
import { calcWeekNo, getEffectiveToday, getTermStartDate, getWeekdayCN } from '@/utils/date'
import { addSchedule, appendCourseToActive, ensureActiveSchedule, getActiveScheduleId, getSchedules, newCourse, removeCourseFromActive, setActiveScheduleId, updateCourseInActive } from '@/utils/timetable'
import { formatWeeksText, parseWeekText } from '@/utils/weeks'

const weekdayLabels = ['周一', '周二', '周三', '周四', '周五', '周六', '周日']
const schedules = ref([]), activeSchedule = ref(null), classTimes = ref([]), termStartDate = ref(new Date())
const dateRevision = ref(0), viewWeek = ref(0), viewMode = ref('week'), selectedDay = ref(1), modal = ref(''), isCalibrated = ref(false)
const detailIds = ref([]), detailId = ref('')
const weekPickerOpen = ref(false)
const editor = reactive({ id: '', scheduleId: '', error: '', form: { name: '', teacher: '', room: '', day: 1, startSection: 1, endSection: 1, weekText: '1-16周' } })
const touch = reactive({ x: 0, y: 0, active: false, axis: '', pendingCourse: null }), lastTap = reactive({ key: '', at: 0 })
const cellHeight = 72
let refreshTimer, returnFocus, weekReturnFocus, lastLongPress = 0, suppressCourseTapUntil = 0
const today = computed(() => { dateRevision.value; return getEffectiveToday() })
const dateText = computed(() => toISODate(today.value))
const weekNo = computed(() => calcWeekNo(today.value, termStartDate.value))
const allCourses = computed(() => Array.isArray(activeSchedule.value?.courses) ? activeSchedule.value.courses : [])
const maxWeek = computed(() => {
	const lastWeek = allCourses.value.reduce((max, course) => (Array.isArray(course.weeks) ? course.weeks : []).reduce((last, value) => {
		const week = Number(value)
		return Number.isInteger(week) && week > 0 ? Math.max(last, week) : last
	}, max), 0)
	return Math.min(30, lastWeek || 16)
})
const displayWeek = computed(() => Math.max(1, Math.min(maxWeek.value, viewWeek.value || weekNo.value)))
const currentWeekText = computed(() => weekNo.value <= 0 ? '学期未开始' : weekNo.value > maxWeek.value ? '已超出课表周次' : '第 ' + weekNo.value + ' 周')
const sectionCount = computed(() => Math.min(30, Math.max(classTimes.value.length || 13, ...allCourses.value.map(course => Number(course.endSection) || 1))))
const sectionRows = computed(() => Array.from({ length: sectionCount.value }, (_, index) => ({ section: index + 1, start: classTimes.value[index]?.start || '', end: classTimes.value[index]?.end || '' })))
const sectionOptions = computed(() => sectionRows.value.map(row => row.section))
const boardHeight = computed(() => sectionCount.value * cellHeight)
const days = computed(() => {
	// 按设置页的约定，从学期开始日期起每 7 天一周，非周一开学也保持日期对应。
	const start = new Date(termStartDate.value.getFullYear(), termStartDate.value.getMonth(), termStartDate.value.getDate() + (displayWeek.value - 1) * 7)
	return Array.from({ length: 7 }, (_, index) => {
		const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + index)
		const day = date.getDay() || 7
		return { day, date, iso: toISODate(date), label: weekdayLabels[day - 1], sub: (date.getMonth() + 1) + '/' + date.getDate() }
	})
})
const weekRange = computed(() => days.value[0].sub + ' – ' + days.value[6].sub)
const activeCourseCount = computed(() => allCourses.value.filter(isCourseInDisplayWeek).length)
const selectedDayLabel = computed(() => days.value.find(day => day.day === selectedDay.value)?.label || '当天')
const agendaCourses = computed(() => allCourses.value.filter(course => Number(course.day) === selectedDay.value).sort((a, b) => Number(a.startSection) - Number(b.startSection) || Number(isCourseInDisplayWeek(b)) - Number(isCourseInDisplayWeek(a))))
const detailCourses = computed(() => detailIds.value.map(id => allCourses.value.find(course => course.id === id)).filter(Boolean))
const detailCourse = computed(() => detailCourses.value.find(course => course.id === detailId.value) || detailCourses.value[0])
const modalTitle = computed(() => ({ import: '导入课表', switch: '选择课表', course: '课程详情', editor: editor.id ? '编辑课程' : '新增课程' }[modal.value] || ''))

function isCourseInDisplayWeek(course) {
	if (viewWeek.value === 0 && weekNo.value <= 0) return false
	return !Array.isArray(course?.weeks) || course.weeks.length === 0 || course.weeks.map(Number).includes(displayWeek.value)
}
function sectionLabel(course) { return '第 ' + course.startSection + (Number(course.endSection) === Number(course.startSection) ? '' : '–' + course.endSection) + ' 节' }
function courseTime(course) {
	const start = classTimes.value[Number(course.startSection) - 1]?.start
	const end = classTimes.value[Number(course.endSection) - 1]?.end
	return start && end ? start + '–' + end : sectionLabel(course)
}
function courseState(course) {
	if (!isCourseInDisplayWeek(course)) return '非本周'
	const occurrence = days.value.find(day => day.day === Number(course.day))
	if (!occurrence) return '本周课程'
	if (occurrence.iso < dateText.value) return '已结束'
	const end = parseTimeToMinutes(classTimes.value[Number(course.endSection) - 1]?.end)
	const now = new Date()
	if (occurrence.iso === dateText.value && end !== null && end <= now.getHours() * 60 + now.getMinutes()) return '已结束'
	return '本周课程'
}
function courseColors(course) {
	if (courseState(course) !== '本周课程') return { background: '#EDF0F4', color: '#586379' }
	const palette = [['#E9EDFF', '#3F509D'], ['#E6F2EC', '#326B55'], ['#FFF0DF', '#855C2F'], ['#F3EAF8', '#74528C'], ['#E3F1F5', '#356C7D'], ['#F8E9EE', '#89566A']]
	let hash = 0
	for (const letter of String(course.name || '')) hash = (hash * 31 + letter.charCodeAt(0)) >>> 0
	return { background: palette[hash % palette.length][0], color: palette[hash % palette.length][1] }
}
const groupedCourses = computed(() => {
	const result = {}
	for (let day = 1; day <= 7; day++) {
		const ordered = allCourses.value.filter(course => Number(course.day) === day).sort((a, b) => Number(a.startSection) - Number(b.startSection) || Number(a.endSection) - Number(b.endSection))
		const groups = []
		for (const course of ordered) {
			const start = Math.max(1, Number(course.startSection) || 1), end = Math.max(start, Number(course.endSection) || start)
			const previous = groups[groups.length - 1]
			if (previous && start <= previous.end) { previous.end = Math.max(previous.end, end); previous.members.push(course) }
			else groups.push({ key: day + '-' + start + '-' + course.id, day, start, end, members: [course] })
		}
		result[day] = groups.map(group => {
			const active = group.members.filter(isCourseInDisplayWeek)
			return { ...group, primary: active[0] || group.members[0], activeNames: active.map(course => course.name) }
		})
	}
	return result
})
function groupStyle(group) {
	const span = Math.max(1, Math.min(group.end, sectionCount.value) - group.start + 1)
	return { ...courseColors(group.primary), top: ((group.start - 1) * cellHeight + 4) + 'px', height: (span * cellHeight - 8) + 'px', '--course-name-lines': String(span === 1 ? (group.members.length > 1 ? 1 : 2) : span * 3), '--course-room-lines': String(span * 3 - 1) }
}
function groupAccessibleName(group) { return group.members.map(course => course.name + '，' + (course.room || '教室待定') + '，' + (course.teacher ? '教师' + course.teacher : '教师待定') + '，' + formatWeeksText(course.weeks)).join('；') + (group.members.length > 1 ? '。共' + group.members.length + '门，可打开切换' : '。打开课程详情') }
function openGroup(group) {
	if (isWeekSwipe() || Date.now() - lastLongPress < 500) return
	detailIds.value = group.members.map(course => course.id)
	detailId.value = group.primary.id
	showModal('course')
}
function openCourse(course) {
	if (isWeekSwipe() || Date.now() - lastLongPress < 500) return
	const group = groupedCourses.value[Number(course.day)]?.find(item => item.members.some(member => member.id === course.id))
	detailIds.value = group ? group.members.map(item => item.id) : [course.id]
	detailId.value = course.id
	showModal('course')
}
function onLongPress(group) { if (isWeekSwipe()) return; lastLongPress = Date.now(); requestDelete(group.primary) }
function refresh() {
	ensureInitStorage()
	activeSchedule.value = ensureActiveSchedule()
	schedules.value = getSchedules()
	classTimes.value = getStorage(getKeys().classTimes, getDefaultClassTimes())
	termStartDate.value = getTermStartDate()
	isCalibrated.value = Boolean(getStorage(getKeys().calibratedDate, ''))
	dateRevision.value++
}
function moveWeek(offset) { viewWeek.value = Math.max(1, Math.min(maxWeek.value, displayWeek.value + offset)) }
function goCurrent() { closeWeekPicker(); viewWeek.value = 0; selectedDay.value = today.value.getDay() || 7 }
function toggleWeekPicker() {
	if (isWeekSwipe()) return
	if (weekPickerOpen.value) { closeWeekPicker(); return }
	cancelWeekSwipe()
	// #ifdef H5
	if (typeof document !== 'undefined') weekReturnFocus = document.activeElement
	// #endif
	weekPickerOpen.value = true
	nextTick(() => focusWeekOption(displayWeek.value))
}
function closeWeekPicker() {
	weekPickerOpen.value = false
	// #ifdef H5
	nextTick(() => { weekReturnFocus?.focus?.(); weekReturnFocus = null })
	// #endif
}
function selectWeek(week) {
	if (!Number.isInteger(week) || week < 1 || week > maxWeek.value) return
	viewWeek.value = week; closeWeekPicker()
}
function focusWeekOption(week) {
	// #ifdef H5
	if (typeof document !== 'undefined') document.querySelectorAll('#week-options [role="option"]')[week - 1]?.focus?.()
	// #endif
}
function onWeekOptionKey(event, week) {
	const offset = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -4, ArrowDown: 4 }[event.key]
	const next = event.key === 'Home' ? 1 : event.key === 'End' ? maxWeek.value : offset ? Math.max(1, Math.min(maxWeek.value, week + offset)) : 0
	if (next) { event.preventDefault(); event.stopPropagation(); focusWeekOption(next) }
}
function cancelWeekSwipe() { touch.active = false; touch.axis = ''; touch.pendingCourse = null }
function isWeekSwipe() { return touch.axis === 'horizontal' || Date.now() < suppressCourseTapUntil }
function onTouchStart(event) {
	cancelWeekSwipe()
	if (modal.value || weekPickerOpen.value || event.touches?.length !== 1) return
	const point = event.touches[0]
	touch.x = point.clientX; touch.y = point.clientY; touch.active = true
}
function onTouchMove(event) {
	if (!touch.active) return
	if (event.touches?.length !== 1) { cancelWeekSwipe(); return }
	const point = event.touches[0], dx = Math.abs(point.clientX - touch.x), dy = Math.abs(point.clientY - touch.y)
	if (!touch.axis && Math.max(dx, dy) > 12) touch.axis = dx > dy * 1.5 ? 'horizontal' : 'vertical'
	if (touch.axis) touch.pendingCourse = null
	if (touch.axis === 'horizontal') event.preventDefault?.()
}
function onTouchEnd(event) {
	if (!touch.active) return
	const point = event.changedTouches?.[0]
	let heldCourse = null
	if (point && !modal.value && !weekPickerOpen.value) {
		const dx = point.clientX - touch.x, dy = point.clientY - touch.y
		if (Math.max(Math.abs(dx), Math.abs(dy)) <= 12) heldCourse = touch.pendingCourse
		if (touch.axis !== 'vertical' && Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.5) {
			suppressCourseTapUntil = Date.now() + 400; lastTap.key = ''
			if (Math.abs(dx) >= 50) moveWeek(dx < 0 ? 1 : -1)
		}
	}
	cancelWeekSwipe()
	if (heldCourse) { lastLongPress = Date.now(); requestDelete(heldCourse) }
}
function onCellTap(day, section) { if (isWeekSwipe()) return; const key = day + '-' + section, now = Date.now(); if (lastTap.key === key && now - lastTap.at < 350) { openAdd(day, section); lastTap.key = ''; return }; lastTap.key = key; lastTap.at = now }
function pickSchedule(id) { setActiveScheduleId(id); viewWeek.value = 0; refresh(); closeModal() }
function goImport(mode) { closeModal(); uni.navigateTo({ url: '/pages/import/import?mode=' + mode }) }
function goSetting(tab) { closeModal(); uni.navigateTo({ url: '/pages/setting/setting?tab=' + tab }) }
function showModal(type) {
	closeWeekPicker()
	// #ifdef H5
	if (!modal.value && typeof document !== 'undefined') returnFocus = document.activeElement
	// #endif
	modal.value = type
	nextTick(() => {
		// #ifdef H5
		if (typeof document !== 'undefined') {
			const dialog = document.getElementById('home-dialog')
			const field = type === 'editor' ? dialog?.querySelector('#course-name input, input#course-name') : null
			;(field || dialog?.querySelector('uni-button, button') || dialog)?.focus?.()
		}
		// #endif
	})
}
function closeModal() {
	modal.value = ''
	// #ifdef H5
	nextTick(() => { returnFocus?.focus?.(); returnFocus = null })
	// #endif
}
function activatePicker(event) {
	// #ifdef H5
	const button = event.currentTarget
	button?.click?.()
	// #endif
}
function onKeyboard(event) {
	// #ifdef H5
	if (event.key === 'Escape' && weekPickerOpen.value) { event.preventDefault(); closeWeekPicker(); return }
	if (event.key === 'Escape' && modal.value) { event.preventDefault(); closeModal(); return }
	if (modal.value && event.key === 'Tab' && typeof document !== 'undefined') {
		const elements = Array.from(document.getElementById('home-dialog')?.querySelectorAll('uni-button[tabindex="0"], button, input, textarea, select') || []).filter(item => !item.disabled && item.getAttribute('aria-disabled') !== 'true' && item.offsetParent !== null)
		const first = elements[0], last = elements[elements.length - 1]
		if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus() }
		else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
	}
	// #endif
}
function openAdd(day = selectedDay.value, section = 1) {
	Object.assign(editor, { id: '', scheduleId: activeSchedule.value?.id || '', error: '', form: { name: '', room: '', teacher: '', day, startSection: section, endSection: Math.min(section + 1, sectionCount.value), weekText: '1-16周' } })
	showModal('editor')
}
function openEdit(course) {
	Object.assign(editor, { id: course.id, scheduleId: activeSchedule.value?.id || '', error: '', form: { name: course.name || '', teacher: course.teacher || '', room: course.room || '', day: Number(course.day), startSection: Number(course.startSection), endSection: Number(course.endSection), weekText: formatWeeksText(course.weeks) } })
	showModal('editor')
}
function onPickStart(event) { editor.form.startSection = Number(event.detail.value) + 1; if (Number(editor.form.endSection) < Number(editor.form.startSection)) editor.form.endSection = editor.form.startSection }
function saveCourse() {
	editor.error = ''
	try {
		const name = editor.form.name.trim(), day = Number(editor.form.day), start = Number(editor.form.startSection), end = Number(editor.form.endSection)
		if (!name) throw new Error('请输入课程名称')
		if (!Number.isInteger(day) || day < 1 || day > 7) throw new Error('请选择有效的上课星期')
		if (!Number.isInteger(start) || !Number.isInteger(end) || start < 1 || end < start || end > sectionCount.value) throw new Error('结束节次不能早于开始节次，且须在已有课时范围内')
		const weeks = parseWeekText(editor.form.weekText)
		let current = ensureActiveSchedule()
		if ((current?.id || '') !== editor.scheduleId) throw new Error('当前课表已改变，请关闭后重新打开课程编辑')
		const conflict = (current?.courses || []).find(course => course.id !== editor.id && Number(course.day) === day && Number(course.startSection) <= end && Number(course.endSection) >= start && (!weeks.length || !Array.isArray(course.weeks) || !course.weeks.length || course.weeks.some(week => weeks.includes(Number(week)))))
		if (conflict) throw new Error('与「' + conflict.name + '」的上课时间和周次重叠，请调整')
		const values = { name, teacher: editor.form.teacher.trim(), room: editor.form.room.trim(), day, startSection: start, endSection: end, weeks }
		if (editor.id) { if (!updateCourseInActive(editor.id, values)) throw new Error('这门课程已不存在，请刷新课表') }
		else { if (!current) current = addSchedule('我的课表'); appendCourseToActive(newCourse({ ...values, source: 'manual' })) }
		refresh()
		closeModal()
		uni.showToast({ title: editor.id ? '课程已更新' : '课程已添加', icon: 'none' })
	} catch (error) { editor.error = error.message || '保存失败，请重试' }
}
function requestDelete(course) {
	if (isWeekSwipe()) return
	if (touch.active) { if (!touch.axis) touch.pendingCourse = course; return }
	const scheduleId = activeSchedule.value?.id
	uni.showModal({ title: '删除课程', content: '确定删除「' + course.name + '」吗？', confirmText: '继续删除', confirmColor: '#B6424B', success: first => {
		if (!first.confirm) return
		uni.showModal({ title: '最后确认', content: '这门课程删除后无法恢复，其他课程不受影响。', confirmText: '确认删除', confirmColor: '#B6424B', success: second => {
			if (!second.confirm) return
			if (getActiveScheduleId() !== scheduleId) { uni.showToast({ title: '课表已改变，请重新选择课程', icon: 'none' }); return }
			removeCourseFromActive(course.id)
			refresh()
			closeModal()
			uni.showToast({ title: '课程已删除', icon: 'none' })
		} })
	} })
}
onMounted(() => { refresh(); selectedDay.value = today.value.getDay() || 7; refreshTimer = setInterval(() => { dateRevision.value++ }, 60000) })
onUnmounted(() => { if (refreshTimer) clearInterval(refreshTimer) })
onShow(() => { refresh() })
</script>
<style lang="scss" scoped>
.home-page { max-width: 1240px; width: 100%; margin: 0 auto; padding: 25px 16px 110px; box-sizing: border-box; color: var(--ink); }
.home-heading { display: flex; align-items: center; justify-content: space-between; gap: 24px; margin-bottom: 25px; }.heading-copy { min-width: 0; }
.eyebrow { color: var(--brand); font-size: 12px; font-weight: 700; letter-spacing: 1.4px; display: flex; gap: 7px; align-items: center; }.campus-mark { font-size: 18px; }
.schedule-title { display: flex; align-items: center; gap: 12px; max-width: 100%; margin: 5px 0 0; padding: 0; min-height: 44px; background: transparent; text-align: left; font-size: 29px; line-height: 1.35; font-weight: 750; color: var(--ink); white-space: normal; overflow-wrap: anywhere; }.title-chevron { flex-shrink: 0; color: var(--muted); font-size: 24px; font-weight: 400; }
.today-line { display: flex; flex-wrap: wrap; align-items: center; gap: 7px; margin-top: 10px; font-size: 12px; line-height: 1.6; color: var(--muted); }.calibration-tag { margin: 0; min-height: 44px; padding: 3px 7px; color: var(--brand); background: var(--brand-soft); border-radius: 6px; font-size: 11px; line-height: 20px; }
.desktop-actions { display: none; flex-shrink: 0; gap: 9px; }
.display-toolbar { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 14px; }
.display-summary { font-size: 12px; color: var(--muted); }
.dock-icon { width: 22px; height: 22px; }
.week-toolbar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 15px; padding: 16px 0 20px; border-top: 1px solid var(--line); touch-action: pan-y; }.week-navigation { display: flex; align-items: center; gap: 8px; }
.icon-button { display: flex; align-items: center; justify-content: center; min-width: 44px; height: 44px; margin: 0; padding: 0; background: var(--surface); color: var(--ink); border: 1px solid var(--line); border-radius: 11px; font-size: 25px; line-height: 40px; }.icon-button[disabled] { color: #ADB4C5; background: var(--surface-soft); }.week-caption { min-width: 94px; text-align: center; }.week-title { font-size: 18px; font-weight: 700; line-height: 1.5; }.date-range { color: var(--muted); font-size: 11px; white-space: nowrap; }
.week-browse-area { touch-action: pan-y; }
.week-toolbar { position: relative; }
.week-toolbar.picker-open { z-index: 46; }
.week-caption { min-height: 44px; padding: 4px 8px; margin: 0; background: transparent; color: var(--ink); border-radius: 10px; line-height: 1.4; }
.week-title { display: flex; justify-content: center; align-items: center; gap: 7px; }
.week-chevron { font-size: 17px; color: var(--muted); transition: transform 160ms ease-out; }
.week-chevron.expanded { transform: rotate(180deg); }
.swipe-hint { display: none; }
.week-picker-dismiss { position: fixed; inset: 0; z-index: 45; }
.week-picker { position: absolute; top: calc(100% - 3px); left: 0; right: 0; max-width: 360px; padding: 16px; box-sizing: border-box; border: 1px solid var(--line); border-radius: 14px; background: var(--surface); box-shadow: 0 12px 32px rgba(36,48,71,.13); }
.week-picker-heading { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 12px; font-size: 13px; font-weight: 600; }
.week-picker-heading .muted { font-size: 11px; font-weight: 400; }
.week-options { display: grid; grid-template-columns: repeat(4,minmax(0,1fr)); gap: 6px; max-height: 320px; max-height: min(320px,45vh); overflow-y: auto; }
.week-option { position: relative; display: flex; align-items: center; justify-content: center; min-height: 44px; margin: 0; padding: 10px 2px; border-radius: 8px; background: var(--surface-soft); color: var(--ink); font-size: 12px; line-height: 24px; }
.week-option.selected { color: #FAFBFF; background: var(--brand); font-weight: 650; }
.current-week-dot { position: absolute; right: 6px; top: 6px; width: 4px; height: 4px; border-radius: 50%; background: var(--brand); }
.week-option.selected .current-week-dot { background: #FAFBFF; }
@media (prefers-reduced-motion: reduce) { .week-chevron { transition: none; } }
.return-button { padding: 10px; min-height: 44px; margin: 0; border-radius: 9px; color: var(--brand); background: transparent; font-size: 12px; line-height: 24px; }.return-button[disabled] { color: var(--muted); opacity: .6; }.view-switch { display: flex; background: var(--surface-soft); padding: 3px; border-radius: 10px; }
.view-button { min-height: 44px; margin: 0; padding: 8px 17px; border-radius: 8px; background: transparent; color: var(--muted); font-size: 13px; line-height: 24px; }.view-button.selected { background: var(--surface); color: var(--brand); box-shadow: 0 1px 4px rgba(36,48,71,.05); }.semester-note { font-size: 12px; color: var(--muted); line-height: 1.7; margin-bottom: 14px; }
.home-empty { padding: 58px 20px; background: var(--surface); border: 1px solid var(--line); border-radius: 18px; text-align: center; }.empty-symbol { display: inline-flex; width: 56px; height: 56px; align-items: center; justify-content: center; font-size: 32px; color: var(--brand); background: var(--brand-soft); border-radius: 18px; margin-bottom: 18px; }.empty-title { font-size: 20px; line-height: 1.5; font-weight: 700; }.empty-description { color: var(--muted); font-size: 13px; line-height: 1.8; margin-top: 9px; }.empty-actions { display: flex; justify-content: center; gap: 10px; flex-wrap: wrap; margin-top: 24px; }.empty-footnote { font-size: 11px; color: var(--muted); margin-top: 21px; }
.weekly-view { min-width: 0; max-width: 100%; }.board-description { display: flex; gap: 10px; flex-wrap: wrap; justify-content: space-between; color: var(--muted); font-size: 12px; margin-bottom: 12px; }.scroll-hint { color: var(--brand); }
.week-scroll { width: 100%; max-width: 100%; background: var(--surface); border: 1px solid var(--line); box-sizing: border-box; border-radius: 15px; overflow: hidden; }.week-grid { display: flex; width: 100%; min-width: 0; }.time-column { flex: 0 0 55px; width: 55px; background: var(--surface); }.day-column { flex: 1; min-width: 0; border-left: 1px solid var(--line); }
.grid-day-heading { display: flex; height: 68px; box-sizing: border-box; flex-direction: column; align-items: center; justify-content: center; gap: 3px; border-bottom: 1px solid var(--line); background: var(--surface); position: relative; }.time-heading { font-size: 11px; color: var(--muted); }.day-label { font-size: 13px; font-weight: 650; }.day-date { font-size: 11px; color: var(--muted); }.is-today .grid-day-heading { background: var(--brand-soft); color: var(--brand); }.is-today .day-canvas { background: #F6F7FE; }.today-dot { width: 4px; height: 4px; border-radius: 50%; background: var(--brand); position: absolute; bottom: 5px; }
.section-time { display: flex; flex-direction: column; justify-content: center; align-items: center; gap: 2px; box-sizing: border-box; border-bottom: 1px solid var(--line); color: var(--muted); font-size: 10px; line-height: 1.3; font-variant-numeric: tabular-nums; }.section-number { color: var(--ink); font-size: 12px; font-weight: 600; margin-bottom: 2px; }.day-canvas { position: relative; }.grid-slot { box-sizing: border-box; border-bottom: 1px solid var(--line); }
.course-block { position: absolute; left: 3px; right: 3px; width: calc(100% - 6px); margin: 0; padding: 7px 6px; box-sizing: border-box; border-radius: 9px; border: 1px solid rgba(36,48,71,.04); text-align: left; line-height: 1.4; overflow: hidden; white-space: normal; display: flex; flex-direction: column; gap: 4px; }.course-block.muted { opacity: 1; }.course-status { font-size: 10px; line-height: 1.2; opacity: .85; }.course-name { font-size: 13px; font-weight: 700; line-height: 1.45; overflow-wrap: anywhere; }.course-room { font-size: 11px; line-height: 1.4; overflow-wrap: anywhere; }.course-alternative { font-size: 11px; line-height: 1.35; overflow-wrap: anywhere; }.course-count { margin-top: auto; padding-top: 3px; font-size: 10px; line-height: 1.4; font-weight: 650; flex-shrink: 0; }.board-footnote { font-size: 11px; color: var(--muted); line-height: 1.7; margin-top: 12px; }
.course-name,.course-room,.course-teacher { display: -webkit-box; -webkit-box-orient: vertical; overflow: hidden; white-space: normal; overflow-wrap: anywhere; }
.course-name { -webkit-line-clamp: var(--course-name-lines); min-height: 1.45em; flex-shrink: 1; }
.course-room { -webkit-line-clamp: var(--course-room-lines); min-height: 1.4em; flex-shrink: 1; }
.course-teacher { -webkit-line-clamp: 2; font-size: 11px; line-height: 1.4; flex-shrink: 0; }
.course-alternative { min-height: 0; flex-shrink: 1; }
.course-flags { display: flex; align-items: center; justify-content: space-between; gap: 3px; margin-top: auto; min-height: 1.3em; font-size: 10px; line-height: 1.3; flex-shrink: 0; }
.course-flags .course-status { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; }
.course-flags .course-count { margin-top: 0; padding-top: 0; font-size: inherit; line-height: inherit; }
.agenda-days { display: grid; grid-template-columns: repeat(7,minmax(0,1fr)); gap: 4px; padding-bottom: 22px; }.agenda-day { margin: 0; min-width: 0; min-height: 64px; padding: 9px 2px; background: var(--surface); color: var(--muted); border-radius: 10px; display: flex; flex-direction: column; align-items: center; gap: 4px; font-size: 11px; line-height: 20px; }.agenda-day-date { font-size: 12px; color: var(--ink); }.agenda-day.selected { background: var(--brand); color: #F9FAFF; }.agenda-day.selected .agenda-day-date { color: #F9FAFF; }.agenda-day.today:not(.selected) { background: var(--brand-soft); color: var(--brand); }
.agenda-heading { display: flex; justify-content: space-between; align-items: center; gap: 10px; margin-bottom: 14px; font-size: 12px; }.section-title { font-size: 18px; font-weight: 700; }.agenda-course { width: 100%; margin: 0 0 12px; padding: 16px 12px; border-radius: 12px; display: flex; align-items: center; gap: 12px; line-height: 1.5; text-align: left; white-space: normal; }.agenda-time { flex: 0 0 64px; display: flex; flex-direction: column; gap: 5px; font-size: 14px; font-weight: 600; font-variant-numeric: tabular-nums; }.agenda-time .muted { font-size: 11px; font-weight: 400; }.agenda-course-body { flex: 1; min-width: 0; }.agenda-course-name { font-size: 15px; font-weight: 650; overflow-wrap: anywhere; }.agenda-course-meta,.agenda-course-weeks { font-size: 11px; margin-top: 4px; overflow-wrap: anywhere; }.agenda-status { font-size: 10px; flex-shrink: 0; }.agenda-chevron { font-size: 21px; flex-shrink: 0; }.agenda-empty { padding: 45px 16px; text-align: center; border-top: 1px solid var(--line); }.agenda-empty .btn { margin-top: 20px; }
.mobile-dock { position: fixed; bottom: 0; left: 0; right: 0; z-index: 30; display: flex; align-items: center; border-top: 1px solid var(--line); background: var(--surface); box-shadow: 0 -4px 20px rgba(36,48,71,.04); }.dock-button { display: flex; flex: 1; flex-direction: column; align-items: center; justify-content: center; gap: 2px; min-height: 64px; margin: 0; padding: 8px; background: transparent; color: var(--muted); border-radius: 0; font-size: 11px; line-height: 18px; }.dock-button.primary { color: var(--brand); }.dock-icon { font-size: 23px; line-height: 25px; }
.home-modal { max-width: 600px; margin: 0 auto; }.modal-heading { display: flex; justify-content: space-between; align-items: center; gap: 16px; margin-bottom: 14px; }.close-button { flex-shrink: 0; display: flex; align-items: center; justify-content: center; width: 44px; height: 44px; margin: -8px -8px -8px 0; padding: 0; background: var(--surface-soft); color: var(--muted); font-size: 27px; line-height: 44px; border-radius: 50%; }.modal-description { color: var(--muted); font-size: 13px; line-height: 1.7; margin-bottom: 19px; }
.import-option,.switch-option { display: flex; justify-content: space-between; align-items: center; gap: 16px; min-height: 74px; width: 100%; margin: 0; padding: 15px 4px; background: transparent; color: var(--ink); text-align: left; white-space: normal; border-bottom: 1px solid var(--line); line-height: 1.5; border-radius: 0; }.option-title { font-size: 15px; font-weight: 650; overflow-wrap: anywhere; }.option-note { color: var(--muted); font-size: 12px; margin-top: 5px; }.switch-option.selected { color: var(--brand); }.manage-link { width: 100%; margin-top: 22px; }
.detail-course-name { font-size: 23px; font-weight: 700; line-height: 1.5; overflow-wrap: anywhere; }.detail-status { display: inline-flex; font-size: 12px; padding: 5px 9px; border-radius: 7px; margin-top: 10px; margin-bottom: 15px; }.detail-row { display: flex; justify-content: space-between; gap: 24px; padding: 13px 0; border-bottom: 1px solid var(--line); font-size: 13px; line-height: 1.6; }.detail-row>text:first-child { color: var(--muted); flex-shrink: 0; }.detail-row>text:last-child { text-align: right; overflow-wrap: anywhere; }.detail-alternatives { margin-bottom: 22px; padding-bottom: 16px; border-bottom: 1px solid var(--line); }.field-label { color: var(--muted); font-size: 12px; margin-bottom: 10px; }.alternative-button { display: flex; flex-direction: column; gap: 3px; width: 100%; margin: 0 0 7px; padding: 10px 12px; border-radius: 9px; background: var(--surface-soft); color: var(--ink); font-size: 13px; line-height: 1.5; text-align: left; white-space: normal; }.alternative-button.selected { background: var(--brand-soft); color: var(--brand); }.alternative-week { font-size: 11px; }
.field { margin-top: 16px; min-width: 0; }.field label { display: block; color: var(--muted); font-size: 12px; margin-bottom: 7px; }.required { color: var(--danger); }.course-editor .input { display: block; width: 100%; height: 46px; font-size: 14px; }.editor-grid { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 14px; }.picker-button { width: 100%; min-height: 46px; margin: 0; padding: 11px 13px; display: flex; justify-content: space-between; border: 1px solid var(--line); border-radius: 11px; background: var(--surface); color: var(--ink); font-size: 14px; line-height: 22px; }.field-hint { color: var(--muted); font-size: 11px; line-height: 1.7; margin-top: 7px; }.form-error { color: var(--danger); font-size: 13px; line-height: 1.6; margin-top: 17px; }.modal-actions { display: flex; gap: 12px; margin-top: 23px; }.modal-actions .btn { flex: 1; }
button::after { border: 0; }
@media (min-width: 720px) {
	.home-page { padding: 34px 28px 48px; }.home-heading { margin-bottom: 25px; }.schedule-title { font-size: 34px; }.desktop-actions { display: flex; }.mobile-dock { display: none; }
	.week-toolbar { flex-wrap: nowrap; }.week-navigation { gap: 12px; }.week-caption { min-width: 125px; }.week-title { font-size: 20px; }.date-range { font-size: 12px; }
	.time-column { flex-basis: 64px; width: 64px; }.course-block { padding: 9px 8px; left: 4px; right: 4px; width: calc(100% - 8px); }.course-name { font-size: 14px; }.course-room,.course-teacher { font-size: 12px; }.course-flags { font-size: 11px; }.scroll-hint { display: none; }
	.agenda-day { font-size: 13px; }.agenda-day-date { font-size: 14px; }.agenda-course { padding: 19px 20px; gap: 22px; }.agenda-time { flex-basis: 85px; }.agenda-status { font-size: 12px; }.home-modal { margin: 0; }
}
@media (max-width: 360px) {
	.home-page { padding-left: 12px; padding-right: 12px; }.schedule-title { font-size: 26px; }.week-navigation { gap: 5px; }.week-caption { min-width: 86px; }.return-button { padding-left: 8px; padding-right: 8px; }
	.agenda-course { gap: 8px; padding-left: 10px; padding-right: 10px; }.agenda-time { flex-basis: 57px; font-size: 13px; }.agenda-status { display: none; }.empty-actions { flex-direction: column; }.empty-actions .btn { width: 100%; }
}
@media (max-width: 719px) {
  .home-page { padding: calc(12px + var(--status-bar-height, 0px)) 12px calc(82px + env(safe-area-inset-bottom)); }
  .home-heading { margin-bottom: 14px; }
  .eyebrow { font-size: 11px; letter-spacing: .5px; color: var(--muted); }
  .schedule-title { font-size: 23px; min-height: 34px; margin-top: 2px; gap: 8px; font-weight: 700; }
  .schedule-title > text:first-child { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; }
  .title-chevron { font-size: 19px; }
  .today-line { margin-top: 4px; font-size: 11px; gap: 5px; }
  .calibration-tag { background: transparent; padding: 0 5px; font-size: 10px; }
  .week-toolbar { padding: 10px 0; gap: 0; }
  .week-navigation { width: 100%; justify-content: space-between; gap: 8px; }
  .week-caption { flex: 1; min-width: 0; }
  .week-title { font-size: 16px; line-height: 1.35; }
  .date-range { font-size: 10px; margin-top: 2px; }
  .icon-button { background: transparent; border: 0; min-width: 44px; border-radius: 10px; }
  .icon-button[disabled] { background: transparent; }
  .week-arrow { display: none; }
  .swipe-hint { display: block; width: 64px; flex-shrink: 0; font-size: 10px; color: var(--muted); text-align: center; }
  .return-button { width: 64px; flex-shrink: 0; }
  .week-picker { max-width: none; padding: 14px; }
  .return-button { font-size: 11px; padding: 10px 8px; }
  .display-toolbar { margin-bottom: 10px; }
  .view-switch { padding: 2px; border-radius: 9px; }
  .view-button { padding: 8px 12px; font-size: 12px; }
  .home-empty { padding: 30px 20px 26px; border-radius: 16px; }
  .empty-symbol { width: 44px; height: 44px; border-radius: 14px; font-size: 27px; margin-bottom: 14px; }
  .empty-title { font-size: 18px; }
  .empty-description { font-size: 13px; margin-top: 6px; }
  .empty-actions { margin-top: 20px; flex-direction: column; gap: 8px; }
  .empty-actions .btn { width: 100%; min-height: 46px; }
  .empty-footnote { margin-top: 16px; font-size: 11px; }
  .week-grid { min-width: 0; }
  .week-scroll { border-radius: 12px; }
  .time-column { width: 35px; flex-basis: 35px; }
  .grid-day-heading { height: 48px; gap: 2px; }
  .day-label { font-size: 11px; }
  .day-date { font-size: 10px; }
  .time-heading { font-size: 9px; }
  .section-time { font-size: 9px; gap: 1px; }
  .section-number { font-size: 12px; }
  .course-block { left: 2px; right: 2px; width: calc(100% - 4px); padding: 5px 3px; border-radius: 6px; gap: 3px; }
  .course-status { font-size: 9px; white-space: nowrap; }
  .course-name { font-size: 12px; line-height: 1.3; min-height: 1.3em; }
  .course-room,.course-teacher { font-size: 10px; line-height: 1.3; min-height: 1.3em; }
  .single-section { padding: 3px 2px; gap: 1px; }
  .single-section .course-name { font-size: 10px; }
  .single-section .course-room,.single-section .course-teacher { font-size: 9px; -webkit-line-clamp: 1; }
  .single-section .course-alternative { display: none; }
  .course-alternative { font-size: 9px; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; }
  .course-flags { font-size: 9px; line-height: 1.3; }
  .board-footnote { font-size: 10px; }
  .agenda-days { padding-bottom: 16px; }
  .agenda-course { padding: 16px 12px; border: 1px solid rgba(36,48,71,.04); }
  .agenda-empty { padding-top: 30px; }
  .mobile-dock { box-shadow: none; }
  .dock-button { min-height: 58px; padding: 6px; font-size: 11px; gap: 3px; }
  .home-modal { padding: 18px 16px calc(18px + env(safe-area-inset-bottom)); }
  .modal-heading { margin-bottom: 10px; }
  .course-editor .modal-description { font-size: 12px; margin-bottom: 12px; }
  .field { margin-top: 12px; }
  .field label { font-size: 12px; }
  .course-editor .input, .picker-button { min-height: 46px; font-size: 16px; }
  .modal-actions { position: sticky; bottom: -18px; padding: 12px 0; margin-top: 12px; background: var(--surface); }
}
@media (max-width: 360px) {
  .course-name { font-size: 11px; }
  .course-room,.course-teacher { font-size: 9px; }
}
</style>
