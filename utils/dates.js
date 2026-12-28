// 日期一律按本地日历日计算，不经过 UTC 字符串，避免时区和夏令时造成的差一天。

const DAY = 86400000
export const WEEKDAYS = ['周一', '周二', '周三', '周四', '周五', '周六', '周日']

const pad = n => String(n).padStart(2, '0')
const dayIndex = date => Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / DAY

/** 合法则返回 yyyy-mm-dd，否则空串。 */
export function toIsoDate(year, month, day) {
	const date = new Date(Number(year), Number(month) - 1, Number(day))
	const valid = date.getFullYear() === Number(year) && date.getMonth() === Number(month) - 1 && date.getDate() === Number(day)
	return valid ? isoOf(date) : ''
}

export function isoOf(date) {
	return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate())
}

export function parseIso(text) {
	const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(text || ''))
	return match && toIsoDate(match[1], match[2], match[3]) ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : null
}

export function addDays(date, days) {
	return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days)
}

/** 周一为 1，周日为 7。 */
export function weekdayOf(date) {
	return date.getDay() || 7
}

export function mondayOf(date) {
	return addDays(date, 1 - weekdayOf(date))
}

/** 开学日期所在的那一周是第 1 周，每周从周一开始。未设置开学日期时返回 null。 */
export function weekNumber(date, termStart) {
	const start = typeof termStart === 'string' ? parseIso(termStart) : termStart
	if (!start) return null
	return Math.floor((dayIndex(date) - dayIndex(mondayOf(start))) / 7) + 1
}

/** 已知某天是第几周，反推开学那一周的周一。 */
export function termStartFor(date, week) {
	return isoOf(addDays(mondayOf(date), (1 - week) * 7))
}

/** 某一周的七天。 */
export function weekDates(termStart, week, fallback = new Date()) {
	const start = mondayOf(parseIso(termStart) || fallback)
	return WEEKDAYS.map((label, i) => {
		const date = addDays(start, (week - 1) * 7 + i)
		return { day: i + 1, label, date, iso: isoOf(date), short: (date.getMonth() + 1) + '/' + date.getDate() }
	})
}
