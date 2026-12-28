// 每节课的起止时间。

export const DEFAULT_RULE = { morningStart: '08:00', morningSections: 5, afternoonStart: '13:30', afternoonSections: 4, eveningStart: '18:30', eveningSections: 4, classMin: 40, breakMin: 10 }
export const PERIODS = [
	{ id: 'morning', label: '上午', startKey: 'morningStart', countKey: 'morningSections' },
	{ id: 'afternoon', label: '下午', startKey: 'afternoonStart', countKey: 'afternoonSections' },
	{ id: 'evening', label: '晚上', startKey: 'eveningStart', countKey: 'eveningSections' }
]

export function parseClock(text) {
	const match = /^(\d{1,2}):([0-5]\d)$/.exec(String(text ?? '').trim().replace('：', ':'))
	return match && Number(match[1]) < 24 ? Number(match[1]) * 60 + Number(match[2]) : null
}

export function formatClock(minutes) {
	if (!Number.isInteger(minutes) || minutes < 0 || minutes >= 1440) return ''
	return String(Math.floor(minutes / 60)).padStart(2, '0') + ':' + String(minutes % 60).padStart(2, '0')
}

/** 没有问题返回空串。 */
export function validateClassTimes(list) {
	if (!Array.isArray(list) || list.length < 1 || list.length > 30) return '每天须有 1 至 30 节课'
	let previousEnd = -1
	for (let i = 0; i < list.length; i++) {
		const start = parseClock(list[i]?.start), end = parseClock(list[i]?.end)
		if (start === null || end === null) return '第 ' + (i + 1) + ' 节的时间不对，请填 00:00 至 23:59'
		if (end <= start) return '第 ' + (i + 1) + ' 节的下课时间须晚于上课时间'
		if (start < previousEnd) return '第 ' + (i + 1) + ' 节与上一节时间重叠'
		previousEnd = end
	}
	return ''
}

function integer(value, label, min, max) {
	const number = String(value ?? '').trim() === '' ? NaN : Number(value)
	if (!Number.isInteger(number) || number < min || number > max) throw new Error(label + '须为 ' + min + ' 至 ' + max + ' 的整数')
	return number
}

/** 由“上午几点开始、几节、每节多久、课间多久”生成整天的时间。节数 0 表示没有这个时段。 */
export function generateClassTimes(rule = DEFAULT_RULE) {
	const classMin = integer(rule.classMin, '每节时长', 1, 600), breakMin = integer(rule.breakMin, '课间时长', 0, 600)
	const list = []
	for (const period of PERIODS) {
		const count = integer(rule[period.countKey], period.label + '节数', 0, 30)
		if (!count) continue
		let current = parseClock(rule[period.startKey])
		if (current === null) throw new Error(period.label + '的开始时间不对，请填 00:00 至 23:59')
		for (let i = 0; i < count; i++) {
			if (current + classMin >= 1440) throw new Error(period.label + '的课超出当天，请减少节数或提前开始')
			list.push({ section: list.length + 1, start: formatClock(current), end: formatClock(current + classMin) })
			current += classMin + breakMin
		}
	}
	const error = validateClassTimes(list)
	if (error) throw new Error(error)
	return list
}

/** 修改某一节的开始时间，同一时段（间隔不足 40 分钟视为连续）后面的课整体平移，时长和课间不变。 */
export function shiftFrom(list, index, start) {
	const from = parseClock(list[index]?.start), to = parseClock(start)
	if (from === null || to === null) return list
	const last = periodEnd(list, index), delta = to - from
	return list.map((slot, i) => i < index || i > last ? slot : { ...slot, start: formatClock(parseClock(slot.start) + delta), end: formatClock(parseClock(slot.end) + delta) })
}

function periodEnd(list, index) {
	let last = index
	while (last + 1 < list.length && parseClock(list[last + 1].start) - parseClock(list[last].end) < 40) last++
	return last
}

/** 午休、晚饭之类的长间隔出现在哪些节次之后。 */
export function longBreaks(list) {
	const result = []
	for (let i = 0; i < list.length - 1; i++) {
		const gap = parseClock(list[i + 1].start) - parseClock(list[i].end)
		if (gap >= 40) result.push(i + 1)
	}
	return result
}
