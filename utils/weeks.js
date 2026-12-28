// 周次文本 <-> 周次数组。解析失败一律抛错，由调用方决定怎样提示，绝不猜测。

export const MAX_WEEK = 60

const HALF = { '（': '(', '【': '(', '［': '(', '[': '(', '{': '(', '）': ')', '】': ')', '］': ')', ']': ')', '}': ')' }

export function normalizeWeeks(weeks) {
	const set = new Set()
	for (const value of Array.isArray(weeks) ? weeks : []) {
		const week = Number(value)
		if (Number.isInteger(week) && week >= 1 && week <= MAX_WEEK) set.add(week)
	}
	return Array.from(set).sort((a, b) => a - b)
}

function normalizeText(text) {
	return text
		.replace(/[０-９]/g, ch => String(ch.charCodeAt(0) - 65296))
		.replace(/[（【［[{）】］\]}]/g, ch => HALF[ch])
		.replace(/[~～—–－至到]/g, '-')
		.replace(/\s+/g, '')
		.replace(/^(?:上课)?(?:周次|周数|教学周)[:：]?/, '')
		.replace(/第/g, '')
		.replace(/\|([单双])周?/g, '($1)')
		.replace(/\((?:周|全部|全周|每周)\)/g, '周')
		.replace(/周{2,}/g, '周')
}

export function parseWeekText(text) {
	const raw = String(text ?? '').trim()
	if (!raw) throw new Error('没有填写周次')
	if (raw.length > 1000) throw new Error('周次内容过长，请使用 1-60 周的范围或列表')
	if (/^不限(?:周次)?$/.test(raw)) return []
	const parts = normalizeText(raw).split(/[,，、;；]/)
	// “1-4,7-10周(单)”：只有最后一段写了“周(单)”时，单双周对整串生效。
	const tail = parts[parts.length - 1].match(/(?:\(([单双])周?\)|([单双])周?)$/)
	const shared = tail && parts.length > 1 && parts.slice(0, -1).every(part => !/[周单双]/.test(part)) ? tail[1] || tail[2] : ''
	const weeks = []
	for (const part of parts) {
		const match = part.match(/^([单双])?周?(\d{1,2})(?:-(\d{1,2}))?周?(?:\(([单双])周?\)|([单双])周?)?$/)
		if (!match) throw new Error('周次写法无法识别，请写成 5周、1-16周 或 1-2,4-10周')
		const start = Number(match[2]), end = Number(match[3] || match[2])
		if (start < 1 || end > MAX_WEEK || start > end) throw new Error('周次须在 1-60 之间，且起始周不能大于结束周')
		const parity = match[1] || match[4] || match[5] || shared
		for (let week = start; week <= end; week++) {
			if (!parity || (week % 2 === 1) === (parity === '单')) weeks.push(week)
		}
	}
	if (!weeks.length) throw new Error('所填周次与单双周条件不匹配')
	return normalizeWeeks(weeks)
}

export function formatWeeks(weeks, emptyText = '不限周次') {
	const list = normalizeWeeks(weeks)
	if (!list.length) return emptyText
	if (list.length === 1) return '第' + list[0] + '周'
	if (list.length > 2 && list.every((week, i) => i === 0 || week - list[i - 1] === 2)) {
		return list[0] + '-' + list[list.length - 1] + '周(' + (list[0] % 2 ? '单' : '双') + ')'
	}
	const parts = []
	let start = list[0], end = start
	for (let i = 1; i <= list.length; i++) {
		if (i < list.length && list[i] === end + 1) { end = list[i]; continue }
		parts.push(start === end ? String(start) : start + '-' + end)
		start = end = list[i]
	}
	return parts.join('、') + '周'
}
