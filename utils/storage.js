// 本机存储：键名沿用 2.x，升级后原有课表直接可用。
import { cleanCourse, assignColors, newId } from './courses.js'
import { addDays, isoOf, parseIso, termStartFor, weekNumber } from './dates.js'
import { DEFAULT_RULE, generateClassTimes, ruleFor, validateClassTimes } from './times.js'

export const DATA_VERSION = 3
export const KEYS = {
	version: 'curriculum:version',
	schedules: 'curriculum:schedules',
	activeId: 'curriculum:activeScheduleId',
	classTimes: 'curriculum:classTimes',
	rule: 'curriculum:classTimeRule',
	settings: 'curriculum:settings',
	remind: 'curriculum:remind',
	schools: 'curriculum:customSchools',
	before: 'curriculum:before3'
}
const OLD = { termStart: 'curriculum:termStart', date: 'curriculum:calibratedDate', base: 'curriculum:calibratedBaseDate', school: '__last_jw_school', system: '__last_jw_system', courses: 'temp_import_courses', notices: 'temp_import_notices' }

export const DEFAULT_SETTINGS = { theme: 'auto', showOther: false, tab: 'week', school: '' }
export const DEFAULT_REMIND = { on: false, lead: 20, firstOnly: false, signature: '', count: 0, until: '' }

/** 整理一份课表。坏掉的课程单独剔除并计数，不影响其他课程。 */
export function cleanSchedule(raw) {
	const courses = [], colors = {}
	let dropped = 0
	for (const item of Array.isArray(raw?.courses) ? raw.courses : []) {
		try { courses.push(cleanCourse(item)) } catch (error) { dropped++ }
	}
	const ids = new Set()
	for (const course of courses) { if (ids.has(course.id)) course.id = newId(); ids.add(course.id) }
	Object.assign(colors, assignColors(courses, raw?.colors || {}))
	const now = new Date().toISOString()
	const schedule = {
		id: raw?.id ? String(raw.id) : newId(),
		name: String(raw?.name || '').trim().slice(0, 40) || '我的课表',
		createdAt: raw?.createdAt || now, updatedAt: raw?.updatedAt || now,
		termStart: parseIso(raw?.termStart) ? raw.termStart : '',
		courses, colors
	}
	if (raw?.termGuess && schedule.termStart) schedule.termGuess = true
	return { schedule, dropped }
}

/** 2.x 的“日期校准”会让整个软件偏移日期；换算成等价的开学日期后就不再需要它。 */
function calibratedToday(kv, today) {
	const date = parseIso(kv.get(OLD.date))
	if (!date) return null
	const base = parseIso(kv.get(OLD.base)) || (date <= today ? date : today)
	return addDays(date, Math.round((new Date(isoOf(today)) - new Date(isoOf(base))) / 86400000))
}

export function loadData(kv, today = new Date()) {
	const old = kv.get(KEYS.version) !== DATA_VERSION
	const rawList = kv.get(KEYS.schedules)
	const list = Array.isArray(rawList) ? rawList : []
	let dropped = 0
	const schedules = list.filter(item => item && typeof item === 'object').map(item => {
		const result = cleanSchedule(item)
		dropped += result.dropped
		return result.schedule
	})
	if (old) {
		const shared = parseIso(kv.get(OLD.termStart)) ? kv.get(OLD.termStart) : '', effective = calibratedToday(kv, today)
		schedules.forEach(schedule => {
			if (!schedule.termStart && shared) { schedule.termStart = shared; schedule.termGuess = true }
			if (effective && schedule.termStart) schedule.termStart = termStartFor(today, weekNumber(effective, schedule.termStart))
		})
	}
	const savedTimes = kv.get(KEYS.classTimes)
	const classTimes = Array.isArray(savedTimes) && !validateClassTimes(savedTimes)
		? savedTimes.map((slot, i) => ({ section: i + 1, start: slot.start, end: slot.end })) : generateClassTimes(DEFAULT_RULE)
	const activeId = kv.get(KEYS.activeId)
	const settings = { ...DEFAULT_SETTINGS, ...(kv.get(KEYS.settings) || {}) }
	if (old && !settings.school) settings.school = kv.get(OLD.school)?.id || ''
	const data = {
		schedules, classTimes, settings,
		activeId: schedules.some(item => item.id === activeId) ? activeId : schedules[0]?.id || '',
		// 3.0.1 及以前导入课表时没有更新规则，读取时一并纠正。
		rule: ruleFor(classTimes, kv.get(KEYS.rule) || {}),
		remind: { ...DEFAULT_REMIND, ...(kv.get(KEYS.remind) || {}) },
		schools: Array.isArray(kv.get(KEYS.schools)) ? kv.get(KEYS.schools).filter(item => item?.id && item?.name && item?.url) : []
	}
	if (old || dropped) {
		// 改写之前留一份原始数据；再次升级不会覆盖它。
		if (list.length && !kv.get(KEYS.before)) kv.set(KEYS.before, { savedAt: today.toISOString(), schedules: rawList, activeId, classTimes: savedTimes, termStart: kv.get(OLD.termStart), calibratedDate: kv.get(OLD.date) })
		for (const name of ['schedules', 'activeId', 'classTimes', 'rule', 'settings', 'remind', 'schools']) kv.set(KEYS[name], data[name])
		kv.set(KEYS.version, DATA_VERSION)
		Object.values(OLD).forEach(key => kv.remove(key))
	}
	return { data, dropped }
}

/** uni 同步存储的包装；空值统一成 undefined。 */
export const uniStorage = {
	get(key) {
		try { const value = uni.getStorageSync(key); return value === '' || value === null ? undefined : value } catch (error) { return undefined }
	},
	set(key, value) { uni.setStorageSync(key, value) },
	remove(key) { try { uni.removeStorageSync(key) } catch (error) { /* 没有就算了 */ } }
}
