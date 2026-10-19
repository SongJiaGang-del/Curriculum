import { normalizeWeeks } from './timetable'

function cleanText(s) {
	return String(s ?? '')
		.replace(/<br\s*\/?>/gi, '\n')
		.replace(/&nbsp;/gi, ' ')
		.replace(/&amp;/gi, '&')
		.replace(/&lt;/gi, '<')
		.replace(/&gt;/gi, '>')
		.replace(/&quot;/gi, '"')
		.replace(/&#39;/gi, "'")
		.replace(/<font[^>]*color=["']blue["'][^>]*>([^<]+)<\/font>/gi, '$1')
		.replace(/<[^>]+>/g, ' ')
		.replace(/\s+\n/g, '\n')
		.replace(/\n\s+/g, '\n')
		.replace(/[ \t]{2,}/g, ' ')
		.trim()
}

export function parseWeekText(text) {
	const raw = String(text ?? '').trim()
	if (!raw) return Array.from({ length: 16 }, (_, i) => i + 1)
	if (raw.length > 1000) throw new Error('周次内容过长，请使用1-60周的范围或列表')
	const input = cleanText(raw)
	if (!input) throw new Error('周次格式无效，请填写如5周或1-16周')
	if (/^不限(?:周次)?$/.test(input)) return []
	const t = input
		.replace(/[０-９]/g, s => String(s.charCodeAt(0) - 65296))
		.replace(/[（【\[]/g, '(').replace(/[）】\]]/g, ')')
		.replace(/[~～—–－至到]/g, '-')
		.replace(/\s+/g, '')
		.replace(/^(?:上课)?(?:周次|教学周)[:：]?/, '')
		.replace(/\(周\)/g, '周')
		.replace(/第/g, '')
	const parts = t.split(/[,，、;；]/)
	// 末尾的单双标记适用于共享“周”后缀的紧凑列表；显式分段各自计算。
	const lastParity = parts[parts.length - 1].match(/(?:\(([单双])周?\)|([单双])周?)$/)
	const sharedParity = lastParity && parts.length > 1 && parts.slice(0, -1).every(p => !/[周单双]/.test(p))
		? (lastParity[1] || lastParity[2]) : ''
	const weeks = []
	for (const part of parts) {
		const m = part.match(/^(\d{1,2})(?:-(\d{1,2}))?周?(?:\(([单双])周?\)|([单双])周?)?$/)
		if (!m) throw new Error('周次格式无效，请填写如5周、1-16周或1-2,4-10周')
		const start = Number(m[1]), end = Number(m[2] || m[1])
		if (start < 1 || end > 60 || start > end) throw new Error('周次必须在1-60之间，且起始周不能大于结束周')
		const parity = m[3] || m[4] || sharedParity
		for (let w = start; w <= end; w++) {
			if (!parity || (parity === '单' ? w % 2 === 1 : w % 2 === 0)) weeks.push(w)
		}
	}
	if (!weeks.length) throw new Error('所填周次与单双周条件不匹配')
	return normalizeWeeks(weeks)
}

export function formatWeeksText(weeks, emptyText = '不限周次') {
	const list = normalizeWeeks(weeks)
	if (!list.length) return emptyText
	if (list.length === 1) return `第${list[0]}周`
	if (list.length > 2 && list.every((w, i) => i === 0 || w - list[i - 1] === 2)) {
		return `${list[0]}-${list[list.length - 1]}周(${list[0] % 2 ? '单' : '双'})`
	}
	const parts = []
	let start = list[0], end = start
	for (let i = 1; i <= list.length; i++) {
		if (i < list.length && list[i] === end + 1) { end = list[i]; continue }
		parts.push(start === end ? String(start) : `${start}-${end}`)
		start = end = list[i]
	}
	return parts.join('、') + '周'
}
