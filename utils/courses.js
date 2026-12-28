// 课程的纯计算：校验、排布、颜色、教室拆分、重新导入时的比对。
import { WEEKDAYS } from './dates.js'
import { normalizeWeeks } from './weeks.js'

export const COLOR_COUNT = 8
export const MAX_SECTION = 30

let counter = 0
export function newId() {
	return Date.now().toString(36) + (counter++).toString(36) + Math.random().toString(36).slice(2, 8)
}

const text = (value, max) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max)

/** 整理一条课程；不合法时抛出能直接显示的原因。weeks 为空数组表示每周都上。 */
export function cleanCourse(raw) {
	const course = {
		id: raw?.id ? String(raw.id) : newId(),
		name: text(raw?.name, 80), teacher: text(raw?.teacher, 80), room: text(raw?.room, 80),
		day: Number(raw?.day), startSection: Number(raw?.startSection), endSection: Number(raw?.endSection ?? raw?.startSection),
		weeks: normalizeWeeks(raw?.weeks), source: text(raw?.source, 20)
	}
	const note = text(raw?.note, 200)
	if (note) course.note = note
	if (!course.name) throw new Error('请填写课程名称')
	if (!Number.isInteger(course.day) || course.day < 1 || course.day > 7) throw new Error('请选择星期')
	if (!Number.isInteger(course.startSection) || course.startSection < 1 || course.startSection > MAX_SECTION) throw new Error('请选择开始节次')
	if (!Number.isInteger(course.endSection) || course.endSection < course.startSection || course.endSection > MAX_SECTION) throw new Error('结束节次不能早于开始节次')
	if (Array.isArray(raw?.weeks) && raw.weeks.length && !course.weeks.length) throw new Error('周次须在 1-60 之间')
	return course
}

export const runsInWeek = (course, week) => !course.weeks.length || course.weeks.includes(week)
export const lastWeekOf = course => course.weeks.length ? course.weeks[course.weeks.length - 1] : 0
export const lastWeek = courses => courses.reduce((max, course) => Math.max(max, lastWeekOf(course)), 0)
/** 可以翻到第几周：有课的最后一周；都没写周次时按 16 周，最多 30 周。 */
export const weekCount = courses => Math.min(30, lastWeek(courses) || 16)
export const overlaps = (a, b) => a.day === b.day && a.startSection <= b.endSection && b.startSection <= a.endSection
export const sectionText = course => course.startSection === course.endSection ? '第' + course.startSection + '节' : '第' + course.startSection + '-' + course.endSection + '节'
export const slotText = course => (WEEKDAYS[course.day - 1] || '') + ' ' + sectionText(course)
const bySlot = (a, b) => a.day - b.day || a.startSection - b.startSection || a.endSection - b.endSection

export function coursesOn(courses, day, week) {
	return courses.filter(course => course.day === day && runsInWeek(course, week)).sort(bySlot)
}

/** 与某门课时间撞上的其他课，以及撞在哪几周。 */
export function conflictsOf(courses, target) {
	return courses.filter(course => course.id !== target.id && overlaps(course, target)).map(course => ({
		course,
		weeks: !course.weeks.length ? target.weeks : !target.weeks.length ? course.weeks : course.weeks.filter(week => target.weeks.includes(week))
	})).filter(item => item.weeks.length || !item.course.weeks.length && !target.weeks.length)
}

/**
 * 某天的色块。本周有课的优先；时间重叠时并排两列，再多的计入 more。
 * showOther 时，其他周的课只填进完全空着的位置。
 */
export function layoutDay(courses, day, week, showOther = false) {
	const blocks = []
	let group = []
	const flush = () => {
		if (!group.length) return
		const ends = []
		const placed = group.map(course => {
			let lane = ends.findIndex(end => end < course.startSection)
			if (lane < 0) lane = ends.length
			ends[lane] = course.endSection
			return { course, lane }
		})
		const lanes = Math.min(2, ends.length)
		const ids = group.map(course => course.id)
		for (const item of placed) if (item.lane < 2) blocks.push({ course: item.course, lane: item.lane, lanes, more: item.lane === 0 && ends.length > 2 ? ends.length - 2 : 0, ids, other: false })
		group = []
	}
	let end = 0
	for (const course of coursesOn(courses, day, week)) {
		if (group.length && course.startSection > end) flush()
		end = group.length ? Math.max(end, course.endSection) : course.endSection
		group.push(course)
	}
	flush()
	if (showOther) {
		const taken = blocks.map(block => block.course)
		// 接下来先上的那门优先显示。
		const distance = course => { const next = course.weeks.find(w => w > week); return next ? next - week : 100 + week - lastWeekOf(course) }
		for (const course of courses.filter(item => item.day === day && !runsInWeek(item, week)).sort((a, b) => distance(a) - distance(b))) {
			if (taken.some(item => overlaps(item, course))) continue
			taken.push(course)
			blocks.push({ course, lane: 0, lanes: 1, more: 0, ids: [course.id], other: true })
		}
	}
	return blocks
}

/** 同名课程同色；不同课程先错开，八种用完才会重复。saved 是已经定下的颜色，不会变动。 */
export function assignColors(courses, saved = {}) {
	const colors = {}, used = Array(COLOR_COUNT).fill(0)
	const names = Array.from(new Set(courses.map(course => course.name)))
	for (const name of names) {
		const color = saved[name]
		if (Number.isInteger(color) && color >= 0 && color < COLOR_COUNT) { colors[name] = color; used[color]++ }
	}
	for (const name of names) {
		if (name in colors) continue
		let hash = 5381
		for (let i = 0; i < name.length; i++) hash = (hash * 33 ^ name.charCodeAt(i)) >>> 0
		const least = Math.min(...used)
		let color = hash % COLOR_COUNT
		while (used[color] !== least) color = (color + 1) % COLOR_COUNT
		colors[name] = color
		used[color]++
	}
	return colors
}

/** “现代教育技术中心楼 504B” -> { main: '504B', sub: '现代教育技术中心楼' }，用于门牌。 */
export function splitRoom(room) {
	const value = text(room, 80)
	const match = value.match(/^(.*(?:楼|馆|栋|座|院|区|苑))[\s-]*([^\s-][^\s]*\d[^\s]*|\d[^\s]*)$/) || value.match(/^(.*[^\s-])[\s-]+([A-Za-z]{0,3}\d+[A-Za-z]?)$/)
	return match ? { main: match[2], sub: match[1].trim() } : { main: value, sub: '' }
}

// ---------- 重新导入 ----------

const FIELDS = [['name', '名称'], ['teacher', '教师'], ['room', '教室'], ['day', '星期'], ['section', '节次'], ['weeks', '周次']]
const valueOf = (course, field) => field === 'section' ? course.startSection + '-' + course.endSection : field === 'weeks' ? course.weeks.join() : String(course[field])
const slotKey = course => [course.name, course.day, course.startSection, course.endSection, course.weeks.join()].join('|')
const isManual = course => !course.source || course.source === 'manual'

/**
 * 旧课表与新读到的课程逐条比对。
 * type: same 没变 / changed 有变化 / added 新增 / removed 学校那边没有了 / kept 自己添加的，保留
 */
export function diffCourses(before, incoming) {
	const old = before.slice(), entries = []
	const take = test => { const index = old.findIndex(test); return index < 0 ? null : old.splice(index, 1)[0] }
	const rest = []
	for (const course of incoming) {
		const same = take(item => slotKey(item) === slotKey(course) && item.teacher === course.teacher && item.room === course.room) || take(item => slotKey(item) === slotKey(course))
		same ? entries.push({ before: same, after: course }) : rest.push(course)
	}
	const imported = test => item => !isManual(item) && test(item)
	const rounds = [
		course => imported(item => item.name === course.name && item.day === course.day && item.startSection === course.startSection && item.teacher === course.teacher),
		course => imported(item => item.name === course.name && item.day === course.day && item.startSection === course.startSection),
		course => imported(item => item.name === course.name && item.weeks.join() === course.weeks.join()),
		course => imported(item => item.name === course.name)
	]
	let waiting = rest
	for (const round of rounds) {
		waiting = waiting.filter(course => {
			const match = take(round(course))
			if (match) entries.push({ before: match, after: course })
			return !match
		})
	}
	const result = entries.map(entry => {
		const fields = FIELDS.filter(([field]) => valueOf(entry.before, field) !== valueOf(entry.after, field)).map(([field, label]) => ({ field, label }))
		// 保留原来的 id 和备注，这样提醒与分享记录能对上。
		const after = { ...entry.after, id: entry.before.id }
		if (entry.before.note && !after.note) after.note = entry.before.note
		return { type: fields.length ? 'changed' : 'same', before: entry.before, after, fields }
	})
	for (const course of waiting) result.push({ type: 'added', before: null, after: course, fields: [] })
	for (const course of old) result.push({ type: isManual(course) ? 'kept' : 'removed', before: course, after: null, fields: [] })
	const order = { changed: 0, added: 1, removed: 2, kept: 3, same: 4 }
	return result.sort((a, b) => order[a.type] - order[b.type] || bySlot(a.after || a.before, b.after || b.before))
}

/** ignored 里的下标表示“这条不要按新的来”。 */
export function applyDiff(entries, ignored = []) {
	const result = []
	entries.forEach((entry, index) => {
		const skip = ignored.includes(index)
		if (entry.type === 'same' || entry.type === 'changed') result.push(skip ? entry.before : entry.after)
		else if (entry.type === 'added') { if (!skip) result.push(entry.after) }
		else if (entry.type === 'kept' || skip) result.push(entry.before)
	})
	return result.sort(bySlot)
}
