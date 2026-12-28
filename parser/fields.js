// 从课程块里读出字段。读不准的字段记为 issue，留给用户在核对页补充。
import { normalizeWeeks, parseWeekText } from '../utils/weeks.js'
import { decodeEntities, findAll, getAttr, tidy, toText } from './html.js'

export const MAX_SECTION = 30

const FIELDS = {
	name: ['课程名称', '课程名', '课程'],
	weeks: ['上课周数', '上课周次', '教学周次', '教学周', '周数', '周次'],
	teacher: ['上课教师', '任课教师', '授课教师', '主讲教师', '教师', '老师', '主讲'],
	room: ['上课地点', '上课教室', '上课地址', '教室', '地点'],
	day: ['上课星期', '星期', '周几'],
	sections: ['上课节次', '节次', '小节', '课节']
}
const LABELS = Object.values(FIELDS).flat().concat([
	'上课校区', '校区', '教学班组成', '教学班人数', '教学班号', '教学班名称', '教学班', '课程代码', '课程编号',
	'选课课号', '课程性质', '课程类别', '学年', '学期', '周学时', '总学时', '学时', '学分',
	'考核方式', '选课备注', '课程学时组成', '备注', '课序号', '开课学院', '开课部门', '学生人数'
]).sort((a, b) => b.length - a.length)
const LABEL_PATTERN = '(' + LABELS.join('|') + ')\\s*[:：]|(?:^|[\\s;；])([\\u3400-\\u9fff]{1,12})\\s*[:：]'

const CN_DIGIT = { 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 }

export function cleanName(name) {
	return String(name || '').replace(/[★☆●◆▲△▼▽■□◇※]/g, '').replace(/\s+/g, ' ').trim()
}

export function parseWeekday(text) {
	const value = String(text ?? '').replace(/\s+/g, '').replace(/[０-９]/g, ch => String(ch.charCodeAt(0) - 65296))
	// 表头常带日期：星期一（9月28日）、周一 9/28。
	const match = value.match(/^(?:星期|周|礼拜)([一二三四五六七日天1-7])(?:$|[（(]?\d)/) || value.match(/^([一二三四五六日天1-7])$/)
	if (!match) return 0
	return { 七: 7, 日: 7, 天: 7 }[match[1]] || CN_DIGIT[match[1]] || Number(match[1])
}

function toRuns(numbers) {
	const list = Array.from(new Set(numbers)).sort((a, b) => a - b)
	if (!list.length || list[0] < 1 || list[list.length - 1] > MAX_SECTION) return []
	const runs = []
	for (const n of list) {
		const last = runs[runs.length - 1]
		if (last && n === last.end + 1) last.end = n
		else runs.push({ start: n, end: n })
	}
	return runs
}

function expandNumbers(text) {
	const numbers = []
	for (const token of text.split(/[,，、]/)) {
		const parts = token.split('-').filter(Boolean).map(Number)
		if (parts.length === 2) {
			if (parts[1] < parts[0] || parts[1] > MAX_SECTION) return []
			for (let n = parts[0]; n <= parts[1]; n++) numbers.push(n)
		} else numbers.push(...parts) // 01-02-03 是逐节列出
	}
	return numbers
}

function chineseNumbers(text) {
	const numbers = []
	for (let i = 0; i < text.length; i++) {
		if (text[i] === '十') {
			const digit = CN_DIGIT[text[i + 1]]
			numbers.push(10 + (digit || 0))
			if (digit) i++
		} else if (CN_DIGIT[text[i]]) numbers.push(CN_DIGIT[text[i]])
	}
	return numbers.every((n, i) => i === 0 || n > numbers[i - 1]) ? numbers : []
}

// 返回 { runs: [{ start, end }], inferred }。inferred 表示由“大节”推算，需要用户核对。
export function parseSections(text) {
	const value = String(text ?? '')
		.replace(/[０-９]/g, ch => String(ch.charCodeAt(0) - 65296))
		.replace(/[~～—–－至到]/g, '-')
		.replace(/\d{1,2}\s*[:：]\s*\d{2}/g, ' ')
		.replace(/(\d)\s*节?\s*-\s*第?\s*(?=\d)/g, '$1-')
		.replace(/(\d)\s*([,，、])\s*(?=\d)/g, '$1$2')
	const numbers = []
	for (const match of findAll(value, /(\d[\d,，、-]*)\s*(?:小节|节|课)/g)) {
		if (/^(?:\d{2}){2,}$/.test(match[1])) numbers.push(...match[1].match(/\d{2}/g).map(Number)) // 0102节
		else numbers.push(...expandNumbers(match[1]))
	}
	if (numbers.length) return { runs: toRuns(numbers), inferred: false }
	const chinese = value.match(/第?\s*([一二三四五六七八九十][一二三四五六七八九十、,，-]*)\s*(大节|小节|节)/)
	if (chinese) {
		let list = chineseNumbers(chinese[1])
		if (/-/.test(chinese[1]) && list.length === 2) list = Array.from({ length: list[1] - list[0] + 1 }, (_, i) => list[0] + i)
		if (chinese[2] !== '大节') return { runs: toRuns(list), inferred: false }
		return { runs: toRuns(list.flatMap(n => [n * 2 - 1, n * 2])), inferred: true }
	}
	const bare = value.replace(/^\s*(?:上课)?(?:节次|小节|课节|节|时间)\s*[:：]?/, '').replace(/[第\s]/g, '')
	if (/^\d{1,2}(?:[-,，、]\d{1,2})*$/.test(bare)) return { runs: toRuns(expandNumbers(bare)), inferred: false }
	if (/^(?:\d{2}){2,6}$/.test(bare)) return { runs: toRuns(bare.match(/\d{2}/g).map(Number)), inferred: false }
	return { runs: [], inferred: false }
}

const SECTION_TEXT = /[（(［\[【]?\s*第?\s*\d{1,2}(?:\s*[-~～—–－至到,，、]\s*第?\s*\d{1,2})*\s*(?:小节|大节|节|课)\s*[）)］\]】]?/g

// “1-16(周)[01-02节]”“(1-2节)1-16周”等混写：去掉节次部分再读周次。
export function parseCourseWeeks(text) {
	const value = tidy(text)
	const braces = value.match(/[{｛]([^}｝]*周[^}｝]*)[}｝]/) // 旧版正方：周一第1,2节{第1-16周|单周}
	const weeks = (braces ? braces[1] : value)
		.replace(SECTION_TEXT, ' ')
		.replace(/^[\s,，、;；]+|[\s,，、;；]+$/g, '')
	return parseWeekText(weeks)
}

export function isTimeLine(line) {
	return /\d\s*[)）]?\s*(?:[（(]\s*)?(?:[单双]\s*)?周|周次\s*[:：]|[{｛]第?\d/.test(line)
}

export function isSectionLine(line) {
	return !isTimeLine(line) && /^[（(\[【]?\s*第?\s*[\d一二三四五六七八九十][\d一二三四五六七八九十,，、\s~～—–－至到-]*(?:小节|大节|节)\s*[)）\]】]?$/.test(line)
}

export function looksLikeRoom(line) {
	return /[楼室区栋场馆厅院]|中心|机房|操场|线上|网络/.test(line) || /^[A-Za-z]{0,3}[-\s]?\d{2,5}[A-Za-z]?$/.test(line) || /^\d{1,2}-\d{2,4}[A-Za-z]?$/.test(line) || /\d{3}[A-Za-z]?$/.test(line)
}

// 图标只有 tooltip 没有文字的字段（正方：<span title="教师">）补上标签。
export function blockText(html) {
	return toText(String(html || '').replace(/<(span|i)\b[^>]*>[\s\S]*?<\/\1>/gi, tag => {
		const tip = decodeEntities(getAttr(tag.match(/^<[^>]*>/)[0], 'title')).trim()
		const label = tip === '节/周' ? '周次' : tip
		return LABELS.includes(label) && !tag.replace(/<[^>]*>/g, '').includes(label) ? ' ' + label + '：' + tag : tag
	}))
}

export function readLabels(text) {
	const matches = findAll(text, new RegExp(LABEL_PATTERN, 'g'))
	const fields = {}, repeated = []
	matches.forEach((match, i) => {
		const label = match[1] || match[2]
		const key = Object.keys(FIELDS).find(name => FIELDS[name].includes(label))
		if (!key) return // 用不到的标签仍负责隔开前一个字段
		const end = matches[i + 1] ? matches[i + 1].index : text.length
		const value = text.slice(match.index + match[0].length, end).replace(/^[\s;；]+|[\s;；]+$/g, '')
		if (key in fields && fields[key] !== value) repeated.push(key)
		else fields[key] = value
	})
	return { fields, repeated, prefix: matches.length ? text.slice(0, matches[0].index) : text }
}

const firstLine = text => String(text || '').split('\n').map(line => line.trim()).find(Boolean) || ''
// 地点、教师字段里混进来的周次行、节次行去掉。
const fieldLine = value => String(value || '').split('\n').filter(line => !isTimeLine(line) && !isSectionLine(line)).join(' ').replace(/\s+/g, ' ').trim()

/**
 * 组装一条或多条课程草稿。
 * weeks 可直接给数组；weekText 给原文。节次不连续（1-2 与 5-6）时拆成多条。
 */
export function makeDrafts(input) {
	const { name, teacher, room, day, sections, inferred, weeks, weekText, raw, source } = input
	const issues = []
	const add = (field, message, text) => issues.push({ field, message, raw: tidy(text).replace(/\s+/g, ' ').slice(0, 100) })
	const title = cleanName(name)
	if (!title) add('name', '没有读到课程名', raw)
	if (!(day >= 1 && day <= 7)) add('day', '没有读到星期', input.dayText ?? raw)
	const runs = sections && sections.length ? sections : [null]
	if (!runs[0]) add('section', '没有读到第几节上课', input.sectionText ?? raw)
	else if (inferred) add('section', '节次由“大节”推算，请核对', input.sectionText)
	let list = Array.isArray(weeks) ? normalizeWeeks(weeks) : null
	if (!list) {
		if (!tidy(weekText)) add('weeks', '没有读到上课周次', raw)
		else {
			try { list = parseCourseWeeks(weekText) }
			catch (error) { add('weeks', error.message, weekText) }
		}
	}
	return runs.map(run => ({
		name: title, teacher: fieldLine(teacher), room: fieldLine(room),
		day: day >= 1 && day <= 7 ? day : 0,
		startSection: run ? run.start : 0, endSection: run ? run.end : 0,
		weeks: list || [], source, issues: issues.map(issue => ({ ...issue }))
	}))
}

/** 读取一个课程块。context: { day, dayText, sections, inferred, sectionText, source } 来自所在行列。 */
export function readBlock(html, context, titleText = '') {
	const text = blockText(html), body = readLabels(text)
	// 单元格文字常被截断，完整信息放在 title 里；字段更全的一份优先。
	let title = { fields: {}, repeated: [], prefix: '', text: '' }
	const titles = findAll(String(html || ''), /\btitle\s*=\s*(?:"([^"]*)"|'([^']*)')/gi).map(match => match[1] ?? match[2])
	for (const item of titles.concat(titleText)) {
		const value = tidy(decodeEntities(item))
		const candidate = { ...readLabels(value), text: value }
		if (Object.keys(candidate.fields).length > Object.keys(title.fields).length) title = candidate
	}
	const heading = String(html || '').match(/<(?:h[1-6]|a|u)\b[^>]*>([\s\S]*?)<\/(?:h[1-6]|a|u)>/i)
	const fields = { ...body.fields, ...title.fields }
	if (!Object.keys(fields).length) return readPlainLines(text.split('\n'), context, heading ? firstLine(toText(heading[1])) : '')

	const all = [title.text, text].filter(Boolean).join('\n')
	const weekText = fields.weeks ?? all.split('\n').map(line => line.trim()).find(line => (isTimeLine(line) || line === '不限周次') && !/[:：]/.test(line))
	const own = parseSections(fields.sections || (String(weekText || '').match(SECTION_TEXT) || []).join(' '))
	const useOwn = own.runs.length && !(context.sections && context.sections.length && context.preferRow)
	const drafts = makeDrafts({
		name: fields.name || (heading && firstLine(toText(heading[1]))) || firstLine(body.prefix) || firstLine(title.prefix),
		teacher: fields.teacher, room: fields.room,
		day: context.day || parseWeekday(fields.day), dayText: context.dayText || fields.day || '',
		sections: useOwn ? own.runs : context.sections, inferred: useOwn ? own.inferred : context.inferred,
		sectionText: useOwn ? fields.sections : context.sectionText || fields.sections || '',
		weekText, raw: text, source: context.source
	})
	if (body.repeated.concat(title.repeated).some(key => key === 'name' || key === 'weeks')) {
		drafts.forEach(draft => draft.issues.push({ field: 'weeks', message: '这一格里有多组课程名或周次，请核对', raw: text.replace(/\s+/g, ' ').slice(0, 100) }))
	}
	return drafts
}

/** 没有字段标签的课程块：按“课程名 / 教师 / 时间 / 地点”逐行辨认。 */
export function readPlainLines(lines, context, knownName = '') {
	const rest = [], times = []
	let name = cleanName(knownName)
	for (const item of lines) {
		const line = String(item || '').replace(/\s+/g, ' ').trim()
		if (!line || /^[-—_=]{2,}$/.test(line)) continue
		if (name && cleanName(line) === name) continue
		if (isTimeLine(line) || isSectionLine(line) || line === '不限周次') times.push(line)
		else if (!name) name = cleanName(line)
		else rest.push(line)
	}
	let roomIndex = rest.findIndex(looksLikeRoom)
	// 两行都认不出时按教务习惯的先后：教师在前，地点在后。
	if (roomIndex < 0 && rest.length >= 2) roomIndex = 1
	const room = roomIndex < 0 ? '' : rest[roomIndex]
	const teacher = rest.find((_, i) => i !== roomIndex) || ''
	const weekText = times.find(line => isTimeLine(line) || line === '不限周次') || ''
	const own = parseSections(times.map(line => (line.match(SECTION_TEXT) || [line.replace(/.*周/, '')]).join(' ')).join(' '))
	const useOwn = own.runs.length > 0
	const drafts = makeDrafts({
		name, teacher, room, day: context.day, dayText: context.dayText,
		sections: useOwn ? own.runs : context.sections, inferred: useOwn ? own.inferred : context.inferred,
		sectionText: useOwn ? times.join(' ') : context.sectionText,
		weekText, raw: lines.join(' '), source: context.source
	})
	if (new Set(times.filter(isTimeLine)).size > 1) {
		drafts.forEach(draft => draft.issues.push({ field: 'weeks', message: '这一格里有多组上课时间，请核对', raw: lines.join(' ').replace(/\s+/g, ' ').slice(0, 100) }))
	}
	return drafts
}
