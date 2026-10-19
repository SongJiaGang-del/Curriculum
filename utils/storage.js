const KEYS = {
	schedules: 'curriculum:schedules',
	activeScheduleId: 'curriculum:activeScheduleId',
	classTimes: 'curriculum:classTimes',
	termStart: 'curriculum:termStart',
	calibratedDate: 'curriculum:calibratedDate',
	calibratedBaseDate: 'curriculum:calibratedBaseDate',
	classTimeRule: 'curriculum:classTimeRule'
}

export function getStorage(key, fallback) {
	try {
		const v = uni.getStorageSync(key)
		return v === '' || v === undefined || v === null ? fallback : v
	} catch (e) {
		return fallback
	}
}

export function setStorage(key, value) {
	uni.setStorageSync(key, value)
}

export function removeStorage(key) {
	uni.removeStorageSync(key)
}

export function parseTimeToMinutes(value) {
	const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(value ?? '').trim())
	return match ? Number(match[1]) * 60 + Number(match[2]) : null
}

export function formatMinutesToTime(minutes) {
	if (!Number.isInteger(minutes) || minutes < 0 || minutes >= 1440) return ''
	return String(Math.floor(minutes / 60)).padStart(2, '0') + ':' + String(minutes % 60).padStart(2, '0')
}

export function validateClassTimes(list) {
	if (!Array.isArray(list) || list.length < 1 || list.length > 30) return '每天的课时总数须为 1 至 30 节'
	let previousEnd = -1
	for (let i = 0; i < list.length; i++) {
		const start = parseTimeToMinutes(list[i]?.start)
		const end = parseTimeToMinutes(list[i]?.end)
		if (start === null || end === null) return '第 ' + (i + 1) + ' 节请输入 00:00 至 23:59 的有效时间'
		if (end <= start) return '第 ' + (i + 1) + ' 节的结束时间须晚于开始时间'
		if (start < previousEnd) return '第 ' + (i + 1) + ' 节与上一节时间重叠，请调整'
		previousEnd = end
	}
	return ''
}

// 分时段生成课时，0 节表示停用该时段，课间 0 分钟是有效设置。
export function generateClassTimes(
	morningStart = '08:00', morningSections = 5,
	afternoonStart = '13:30', afternoonSections = 4,
	eveningStart = '18:30', eveningSections = 4,
	classMin = 40, breakMin = 10
) {
	function integer(value, label, min, max) {
		if (value === null || value === undefined || String(value).trim() === '') throw new Error('请填写' + label)
		const number = Number(value)
		if (!Number.isInteger(number) || number < min || number > max) throw new Error(label + '须为 ' + min + ' 至 ' + max + ' 的整数')
		return number
	}
	const duration = integer(classMin, '每节时长', 1, 1439)
	const interval = integer(breakMin, '课间时长', 0, 1439)
	const periods = [
		{ name: '上午', start: morningStart, count: integer(morningSections, '上午节数', 0, 30) },
		{ name: '下午', start: afternoonStart, count: integer(afternoonSections, '下午节数', 0, 30) },
		{ name: '晚上', start: eveningStart, count: integer(eveningSections, '晚上节数', 0, 30) }
	]
	const total = periods.reduce((sum, period) => sum + period.count, 0)
	if (total < 1 || total > 30) throw new Error('每天的课时总数须为 1 至 30 节')
	const list = []
	for (const period of periods) {
		if (period.count === 0) continue
		let current = parseTimeToMinutes(period.start)
		if (current === null) throw new Error(period.name + '开始时间须为 00:00 至 23:59')
		for (let i = 0; i < period.count; i++) {
			const end = current + duration
			if (end >= 1440) throw new Error(period.name + '课时超出当天，请减少节数或调整开始时间')
			list.push({ section: list.length + 1, start: formatMinutesToTime(current), end: formatMinutesToTime(end) })
			current = end + interval
		}
	}
	const error = validateClassTimes(list)
	if (error) throw new Error(error)
	return list
}

export function getDefaultClassTimes() {
	return generateClassTimes('08:00', 5, '13:30', 4, '18:30', 4, 40, 10)
}

export function ensureInitStorage() {
	const schedules = getStorage(KEYS.schedules, null)
	if (!schedules) setStorage(KEYS.schedules, [])
	const classTimes = getStorage(KEYS.classTimes, null)
	if (!classTimes) setStorage(KEYS.classTimes, getDefaultClassTimes())
	const termStart = getStorage(KEYS.termStart, null)
	if (!termStart) {
		const now = new Date()
		const day = now.getDay() === 0 ? 7 : now.getDay()
		const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - day + 1)
		setStorage(KEYS.termStart, toISODate(monday))
	}
}

export function toISODate(d) {
	const yyyy = d.getFullYear()
	const mm = String(d.getMonth() + 1).padStart(2, '0')
	const dd = String(d.getDate()).padStart(2, '0')
	return yyyy + '-' + mm + '-' + dd
}

export function getKeys() {
	return KEYS
}
