import { getKeys, getStorage, setStorage, toISODate } from './storage'

function parseISODate(s) {
	if (!s || typeof s !== 'string') return null
	const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/)
	if (!m) return null
	const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
	if (Number.isNaN(d.getTime()) || d.getFullYear() !== Number(m[1]) || d.getMonth() !== Number(m[2]) - 1 || d.getDate() !== Number(m[3])) return null
	return d
}

function startOfDay(d) {
	return new Date(d.getFullYear(), d.getMonth(), d.getDate())
}

function calendarDay(d) {
	return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000
}

export function getEffectiveToday() {
	const KEYS = getKeys()
	const calibrated = getStorage(KEYS.calibratedDate, '')
	const cd = parseISODate(calibrated)
	if (!cd) return new Date()

	const today = startOfDay(new Date())
	let base = parseISODate(getStorage(KEYS.calibratedBaseDate, ''))
	if (!base) {
		base = cd.getTime() <= today.getTime() ? cd : today
		setStorage(KEYS.calibratedBaseDate, toISODate(base))
	}
	const baseDay = startOfDay(base)
	const diffDays = calendarDay(today) - calendarDay(baseDay)
	return new Date(cd.getFullYear(), cd.getMonth(), cd.getDate() + diffDays)
}

export function getTermStartDate() {
	const KEYS = getKeys()

	// 优先读当前活动课表的 termStart
	try {
		const schedules = getStorage(KEYS.schedules, [])
		const activeId = getStorage(KEYS.activeScheduleId, '')
		if (activeId) {
			const active = schedules.find(function(s) { return s.id === activeId })
			const date = active && parseISODate(active.termStart)
			if (date) return date
		}
	} catch (e) {}

	// 兜底：读全局的
	const ts = getStorage(KEYS.termStart, '')
	const globalDate = parseISODate(ts)
	if (globalDate) return globalDate

	// 默认：本学期大概开始日期
	const now = new Date()
	const month = now.getMonth()
	if (month >= 7) {
		return new Date(now.getFullYear(), 8, 1) // 9月1日
	} else {
		return new Date(now.getFullYear(), 1, 17) // 2月17日
	}
}

export function setTermStartDate(iso) {
	if (!parseISODate(iso)) throw new Error('请选择有效的学期开始日期')
	const KEYS = getKeys()
	setStorage(KEYS.termStart, iso)
}

export function setCalibratedDate(iso) {
	if (!parseISODate(iso)) throw new Error('请选择有效的校准日期')
	const KEYS = getKeys()
	setStorage(KEYS.calibratedDate, iso)
	setStorage(KEYS.calibratedBaseDate, isoToday())
}

export function clearCalibratedDate() {
	const KEYS = getKeys()
	setStorage(KEYS.calibratedDate, '')
	setStorage(KEYS.calibratedBaseDate, '')
}

export function calcWeekNo(targetDate, termStartDate) {
	const diffDays = calendarDay(targetDate) - calendarDay(termStartDate)
	return Math.floor(diffDays / 7) + 1
}

export function getWeekdayCN(d) {
	const day = d.getDay()
	return ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][day]
}

export function isoToday() {
	return toISODate(new Date())
}

export function toISODateOnly(d) {
	return toISODate(d)
}

