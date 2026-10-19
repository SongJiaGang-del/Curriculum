import { newCourse } from './timetable'
import * as XLSX from 'xlsx'
import { parseWeekText } from './weeks'
export { parseWeekText } from './weeks'

const MAX_HTML_LENGTH = 5 * 1024 * 1024
const MAX_EXCEL_BYTES = 10 * 1024 * 1024

function validateHtml(html) {
	const text = String(html || '').trim()
	if (!text) throw new Error('请输入HTML代码')
	if (text.length > MAX_HTML_LENGTH) throw new Error('HTML内容过大，请仅复制课表表格（最多5百万字符）')
	return text
}

function extractAllTables(html) {
	var results = []
	var stack = []
	var lower = String(html || '').toLowerCase()
	var i = 0
	while (i < lower.length) {
		if (lower.startsWith('<table', i) && /[\s>]/.test(lower[i + 6] || ' ')) {
			stack.push(i)
			if (stack.length > 32) throw new Error('表格嵌套过深，请仅复制课表区域')
			i += 6
		} else if (lower.startsWith('</table', i)) {
			var start = stack.pop()
			if (start !== undefined) results.push(html.slice(start, i + 8))
			if (results.length > 256) throw new Error('表格数量过多，请仅复制课表区域')
			i += 7
		} else {
			i++
		}
	}
	return results
}

function getOpeningTag(html, tagName) {
	var re = new RegExp('^<' + tagName + '\\b[^>]*>', 'i')
	var m = String(html || '').match(re)
	return m ? m[0] : ''
}

function getAttrValue(openingTag, attrName) {
	var reQuoted = new RegExp("\\s" + attrName + "\\s*=\\s*([\"'])([\\s\\S]*?)\\1", 'i')
	var m = String(openingTag || '').match(reQuoted)
	if (m) return m[2]
	var rePlain = new RegExp('\\s' + attrName + '\\s*=\\s*([^\\s>]+)', 'i')
	m = String(openingTag || '').match(rePlain)
	return m ? m[1] : ''
}

function getCellSpan(cellHtml, name) {
	const opening = String(cellHtml || '').match(/^<(?:td|th)\b[^>]*>/i)
	const value = getAttrValue(opening ? opening[0] : '', name)
	if (!value) return 1
	const span = Number(value)
	if (!Number.isInteger(span) || span < 1 || span > 1000) throw new Error('表格合并跨度无效，请检查' + name)
	return span
}

function isOpenTagAt(lower, index, tagName) {
	return lower.startsWith('<' + tagName, index) && /[\s>/]/.test(lower[index + tagName.length + 1] || ' ')
}

function isCloseTagAt(lower, index, tagName) {
	return lower.startsWith('</' + tagName, index) && /[\s>]/.test(lower[index + tagName.length + 2] || ' ')
}

function findTagEnd(lower, index) {
	var end = lower.indexOf('>', index)
	return end < 0 ? lower.length : end + 1
}

function extractTableRows(tableHtml) {
	var source = String(tableHtml || '')
	var lower = source.toLowerCase()
	var rows = []
	var tableDepth = 0
	var i = 0
	while (i < lower.length) {
		if (isOpenTagAt(lower, i, 'table')) {
			tableDepth++
			i = findTagEnd(lower, i)
			continue
		}
		if (isCloseTagAt(lower, i, 'table')) {
			tableDepth = Math.max(0, tableDepth - 1)
			i = findTagEnd(lower, i)
			continue
		}
		if (tableDepth === 1 && isOpenTagAt(lower, i, 'tr')) {
			var start = i
			i = findTagEnd(lower, i)
			while (i < lower.length) {
				if (isOpenTagAt(lower, i, 'table')) {
					tableDepth++
					i = findTagEnd(lower, i)
				} else if (isCloseTagAt(lower, i, 'table')) {
					tableDepth = Math.max(0, tableDepth - 1)
					i = findTagEnd(lower, i)
				} else if (tableDepth === 1 && isCloseTagAt(lower, i, 'tr')) {
					i = findTagEnd(lower, i)
					rows.push(source.slice(start, i))
					break
				} else {
					i++
				}
			}
			continue
		}
		i++
	}
	return rows
}

function extractRowCells(rowHtml) {
	var source = String(rowHtml || '')
	var lower = source.toLowerCase()
	var cells = []
	var tableDepth = 0
	var i = 0
	while (i < lower.length) {
		if (isOpenTagAt(lower, i, 'table')) {
			tableDepth++
			i = findTagEnd(lower, i)
			continue
		}
		if (isCloseTagAt(lower, i, 'table')) {
			tableDepth = Math.max(0, tableDepth - 1)
			i = findTagEnd(lower, i)
			continue
		}
		var tag = isOpenTagAt(lower, i, 'td') ? 'td' : (isOpenTagAt(lower, i, 'th') ? 'th' : '')
		if (tableDepth === 0 && tag) {
			var start = i
			i = findTagEnd(lower, i)
			while (i < lower.length) {
				if (isOpenTagAt(lower, i, 'table')) {
					tableDepth++
					i = findTagEnd(lower, i)
				} else if (isCloseTagAt(lower, i, 'table')) {
					tableDepth = Math.max(0, tableDepth - 1)
					i = findTagEnd(lower, i)
				} else if (tableDepth === 0 && isCloseTagAt(lower, i, tag)) {
					i = findTagEnd(lower, i)
					cells.push(source.slice(start, i))
					break
				} else {
					i++
				}
			}
			continue
		}
		i++
	}
	return cells
}

function findTableByIdPattern(html, idPattern) {
	var tables = extractAllTables(html)
	for (var i = 0; i < tables.length; i++) {
		var id = getAttrValue(getOpeningTag(tables[i], 'table'), 'id')
		if (id && idPattern.test(id)) return tables[i]
	}
	return ''
}

function dayHitCount(html) {
	var t = String(html || '')
	var hits = 0
	if (t.indexOf('星期一') > -1 || t.indexOf('周一') > -1) hits++
	if (t.indexOf('星期二') > -1 || t.indexOf('周二') > -1) hits++
	if (t.indexOf('星期三') > -1 || t.indexOf('周三') > -1) hits++
	if (t.indexOf('星期四') > -1 || t.indexOf('周四') > -1) hits++
	if (t.indexOf('星期五') > -1 || t.indexOf('周五') > -1) hits++
	if (t.indexOf('星期六') > -1 || t.indexOf('周六') > -1) hits++
	if (t.indexOf('星期日') > -1 || t.indexOf('星期天') > -1 || t.indexOf('周日') > -1) hits++
	return hits
}

function findBestScheduleTable(html, minDayHits) {
	var tables = extractAllTables(html)
	var best = ''
	var bestScore = -1
	for (var i = 0; i < tables.length; i++) {
		var table = tables[i]
		var hits = dayHitCount(table)
		if (hits < (minDayHits || 2)) continue
		var trCount = extractTableRows(table).length
		var open = getOpeningTag(table, 'table')
		var idClass = getAttrValue(open, 'id') + ' ' + getAttrValue(open, 'class')
		var score = hits * 100 + Math.min(trCount, 40)
		if (/kb|timetable|course|schedule|课表|课程/i.test(idClass)) score += 50
		if (table.length > 200000) score -= 20
		if (score > bestScore) {
			bestScore = score
			best = table
		}
	}
	return best
}

function extractElementsByClass(html, tagName, classPattern) {
	var source = String(html || '')
	var lower = source.toLowerCase()
	var tag = String(tagName || '').toLowerCase()
	var results = []
	var i = 0
	while (i < lower.length) {
		var start = lower.indexOf('<' + tag, i)
		if (start < 0) break
		var openEnd = lower.indexOf('>', start)
		if (openEnd < 0) break
		var openTag = source.slice(start, openEnd + 1)
		var cls = getAttrValue(openTag, 'class')
		if (!classPattern.test(cls) && !classPattern.test(openTag)) {
			i = openEnd + 1
			continue
		}
		var depth = 1
		var cursor = openEnd + 1
		while (cursor < lower.length && depth > 0) {
			var nextOpen = lower.indexOf('<' + tag, cursor)
			var nextClose = lower.indexOf('</' + tag, cursor)
			if (nextClose < 0) break
			if (nextOpen >= 0 && nextOpen < nextClose) {
				depth++
				cursor = nextOpen + tag.length + 1
			} else {
				depth--
				cursor = nextClose + tag.length + 3
			}
		}
		if (depth === 0) results.push(source.slice(start, cursor))
		i = cursor
	}
	return results
}

function cleanText(s) {
	return String(s || '')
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

function normalizeSectionText(text) {
	return cleanText(text)
		.replace(/[－—–至到]/g, '-')
		.replace(/[～~]/g, '-')
		.replace(/[：]/g, ':')
}

function validSectionRange(start, end) {
	return Number.isFinite(start) && Number.isFinite(end) && start >= 1 && end >= start && end <= 30
}

function parseSectionText(text) {
	var t = normalizeSectionText(text)
	var labeled = t.replace(/^(?:上课|课程)?(?:节次|小节|课节|节|时间)\s*[:：]?\s*/, '')
	if (labeled !== t) {
		var labeledSec = parseSectionText(labeled)
		if (labeledSec) return labeledSec
	}
	var withoutTime = t.replace(/\b\d{1,2}:\d{2}\b/g, ' ')
	var m = t.match(/第?\s*0?(\d{1,2})\s*节?\s*-\s*第?\s*0?(\d{1,2})\s*(?:节|小节|课)/)
	if (m && validSectionRange(Number(m[1]), Number(m[2]))) return { start: Number(m[1]), end: Number(m[2]) }
	m = t.match(/第?\s*0?(\d{1,2})\s*[,，、]\s*0?(\d{1,2})\s*(?:节|小节|课)/)
	if (m && validSectionRange(Number(m[1]), Number(m[2]))) return { start: Number(m[1]), end: Number(m[2]) }
	m = t.match(/第?\s*0?(\d{1,2})\s*-\s*0?(\d{1,2})\s*(?:节|小节|课)/)
	if (m && validSectionRange(Number(m[1]), Number(m[2]))) return { start: Number(m[1]), end: Number(m[2]) }
	m = t.match(/第?\s*0?(\d{1,2})\s*(?:节|小节|课)/)
	if (m && validSectionRange(Number(m[1]), Number(m[1]))) return { start: Number(m[1]), end: Number(m[1]) }
	m = withoutTime.match(/^\s*第?\s*0?(\d{1,2})\s*-\s*0?(\d{1,2})\s*$/)
	if (m && validSectionRange(Number(m[1]), Number(m[2]))) return { start: Number(m[1]), end: Number(m[2]) }
	m = withoutTime.match(/^\s*第?\s*0?(\d{1,2})\s*$/)
	if (m && validSectionRange(Number(m[1]), Number(m[1]))) return { start: Number(m[1]), end: Number(m[1]) }
	return null
}

function extractExplicitCourseSection(text) {
	var t = normalizeSectionText(text)
	var m = t.match(/[（(]\s*第?\s*0?(\d{1,2})\s*[-至到]\s*第?\s*0?(\d{1,2})\s*节[）)]/)
	if (m && validSectionRange(Number(m[1]), Number(m[2]))) return { start: Number(m[1]), end: Number(m[2]) }
	return parseSectionText(t)
}

function stripTagsForSection(s) {
	return cleanText(String(s || '').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ' '))
}

function extractRowSectionRange(cells, positions) {
	var list = Array.isArray(positions) && positions.length
		? positions.filter(function(pos) { return pos.actualCol <= 2 }).map(function(pos) { return cells[pos.cellIndex] })
		: (cells || []).slice(0, 3)
	for (var i = 0; i < list.length; i++) {
		var sec = parseSectionText(stripTagsForSection(list[i]))
		if (sec) return sec
	}
	return null
}

function fallbackEndSection(startSec, fallbackEndSec, fallbackRowspan) {
	if (fallbackEndSec && fallbackEndSec >= startSec) return fallbackEndSec
	if (fallbackRowspan > 1) return startSec + fallbackRowspan - 1
	return startSec + 1
}

function splitCellItems(cellText) {
	var t = cleanText(cellText)
	if (!t) return []
	return t.split(/\n|；|;|\|/g).map(function(x) { return x.trim() }).filter(Boolean)
}

const COURSE_FIELDS = {
	name: ['课程名称', '课程名', '课程'],
	weeks: ['上课周数', '上课周次', '教学周次', '教学周', '周数', '周次'],
	teacher: ['上课教师', '任课教师', '授课教师', '主讲教师', '教师', '老师', '主讲'],
	room: ['上课地点', '上课教室', '上课地址', '教室', '地点'],
	day: ['上课星期', '星期', '周几'],
	sections: ['上课节次', '节次', '小节', '课节']
}
const COURSE_LABELS = Object.values(COURSE_FIELDS).flat().concat([
	'上课校区', '校区', '教学班组成', '教学班人数', '教学班号', '教学班名称', '教学班', '课程代码', '课程编号',
	'选课课号', '课程性质', '课程类别', '学年', '学期', '周学时', '总学时', '学时', '学分',
	'考核方式', '选课备注', '课程学时组成', '备注', '课序号', '开课学院', '开课部门', '学生人数'
]).sort((a, b) => b.length - a.length)

function courseText(html) {
	return String(html || '')
		.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
		.replace(/<(span|i)\b[^>]*>[\s\S]*?<\/\1>/gi, tag => {
			const tooltip = getAttrValue((tag.match(/^<[^>]*>/) || [''])[0], 'title').trim()
			const label = tooltip === '节/周' ? '周次' : tooltip
			return COURSE_LABELS.includes(label) && !tag.replace(/<[^>]*>/g, '').includes(label) ? label + '：' + tag : tag
		})
		.replace(/<br\s*\/?>|<p\b[^>]*>|<\/(?:div|p|h[1-6]|li)>/gi, '\n')
		.replace(/<[^>]*>/g, '')
		.replace(/&#(?:x([\da-f]+)|(\d+));/gi, (_, hex, dec) => {
			const value = parseInt(hex || dec, hex ? 16 : 10)
			return value >= 0 && value <= 0x10ffff ? String.fromCodePoint(value) : ''
		})
		.replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&').replace(/&quot;/gi, '"')
		.replace(/&lt;/gi, '<').replace(/&gt;/gi, '>').replace(/&#39;/g, "'")
		.replace(/\r\n?/g, '\n')
		.replace(/[\u200b-\u200d\ufeff\ue000-\uf8ff]/g, '').trim()
}

function readCourseFields(text) {
	const pattern = new RegExp('(' + COURSE_LABELS.join('|') + ')\\s*[:：]|(?:^|[\\s;；])([\\u3400-\\u9fff]{1,12})\\s*[:：]', 'g')
	const matches = Array.from(text.matchAll(pattern)), fields = {}, repeated = []
	for (let i = 0; i < matches.length; i++) {
		const match = matches[i], label = match[1] || match[2]
		const key = Object.keys(COURSE_FIELDS).find(key => COURSE_FIELDS[key].includes(label))
		if (!key) continue // Unused labels still delimit the preceding value.
		const value = text.slice(match.index + match[0].length, matches[i + 1]?.index ?? text.length).replace(/^[\s;；]+|[\s;；]+$/g, '')
		if (Object.prototype.hasOwnProperty.call(fields, key) && fields[key] !== value) repeated.push(key)
		else fields[key] = value
	}
	return { fields, repeated, prefix: matches.length ? text.slice(0, matches[0].index) : text }
}

function readCourseDetails(html) {
	const text = courseText(html), body = readCourseFields(text)
	let title = { fields: {}, repeated: [], prefix: '' }
	for (const match of String(html || '').matchAll(/\btitle\s*=\s*(["'])([\s\S]*?)\1/gi)) {
		const titleText = courseText(match[2])
		const candidate = { ...readCourseFields(titleText), text: titleText }
		if (Object.keys(candidate.fields).length > Object.keys(title.fields).length) title = candidate
	}
	const heading = String(html || '').match(/<(?:h[1-6]|a)\b[^>]*>([\s\S]*?)<\/(?:h[1-6]|a)>/i)
	const fields = { ...body.fields, ...title.fields }
	const name = courseText(fields.name || (heading && heading[1]) || body.prefix || title.prefix).split('\n').map(line => line.trim()).find(Boolean) || ''
	return { text, titleText: title.text || '', fields, repeated: body.repeated.concat(title.repeated), name: name.replace(/[★☆●◆▲△▼▽■□◇]/g, '').trim() }
}

function courseFieldError(name, field, value, message) {
	const excerpt = String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, 100)
	return new Error('课程「' + (name || '未识别名称') + '」的' + field + (excerpt ? '（原文：' + excerpt + '）' : '') + '：' + message)
}

function parseCourseWeeks(text, name = '') {
	// 教务页面常把“1-16周(单)(1-2节)”放在同一行，节次另由原解析逻辑读取。
	const raw = courseText(text), labeled = readCourseFields(raw)
	const value = Object.prototype.hasOwnProperty.call(labeled.fields, 'weeks') ? labeled.fields.weeks : raw
	const weekText = value
		.replace(/[（(]?\s*第?\d{1,2}(?:\s*[-~至到,，、]\s*第?\d{1,2})*\s*(?:小节|节|课)\s*[）)]?/g, '')
		.replace(/(?:节次|上课节次)[:：]\s*$/, '')
	if (!weekText.trim()) throw courseFieldError(name, '周次', value, '缺少明确的上课周次，请复制完整课程信息')
	try { return parseWeekText(weekText) }
	catch (error) { throw courseFieldError(name, '周次', value, error.message) }
}

function parseWeekday(text) {
	const value = courseText(text).replace(/\s+/g, '').replace(/[０-９]/g, ch => String(ch.charCodeAt(0) - 65296))
	const match = value.match(/^(?:星期|周|礼拜)?([一二三四五六七日天1-7])$/)
	if (!match) return 0
	return { 一:1,二:2,三:3,四:4,五:5,六:6,七:7,日:7,天:7 }[match[1]] || Number(match[1])
}

function structuredCourse(details, context) {
	const name = details.name || context.name || ''
	if (!name) throw courseFieldError('', '课程名', '', '缺少名称，请复制完整课程块')
	if (details.repeated.some(field => field === 'name' || field === 'weeks')) throw courseFieldError(name, '课程信息', '', '同一课程块含多组名称或周次，无法安全合并')
	const fields = details.fields
	const rawDay = context.day || fields.day || ''
	const day = parseWeekday(rawDay)
	if (!day) throw courseFieldError(name, '星期', rawDay, '未识别完整星期，不能自动推测')
	const rawSection = context.sections || fields.sections || ''
	const section = parseSectionText(rawSection) || (context.startSection ? { start: context.startSection, end: context.endSection || context.startSection } : null)
	if (!section || !validSectionRange(section.start, section.end)) throw courseFieldError(name, '节次', rawSection, '缺少有效的起止节次')
	let weekValue = fields.weeks
	if (weekValue === undefined) weekValue = [details.titleText, details.text].filter(Boolean).join('\n').split('\n').map(line => line.trim()).find(line => /^(?:第?\d|不限)/.test(line) && /周|不限/.test(line) && !/[:：]/.test(line))
	if (weekValue === undefined) throw courseFieldError(name, '周次', '', '缺少明确的上课周次，请复制完整课程信息')
	const weeks = parseCourseWeeks(weekValue, name)
	const fieldValue = value => String(value || '').split('\n').filter(line => !/^(?:第?\d.*周|\d+[-至到]\d+节)/.test(line.trim())).join(' ').replace(/\s+/g, ' ').trim()
	return newCourse({ name, teacher: fieldValue(fields.teacher), room: fieldValue(fields.room), day, startSection: section.start, endSection: section.end, weeks, source: context.source || 'zhengfang' })
}

function findListSchedule(html) {
	for (const table of extractAllTables(html)) {
		const rows = extractTableRows(table)
		for (let row = 0; row < rows.length; row++) {
			const columns = {}, cells = extractRowCells(rows[row])
			let column = 0
			for (const cell of cells) {
				const text = courseText(cell).replace(/\s+/g, '')
				if (/^(?:星期|上课星期|周几)$/.test(text)) columns.day = column
				if (/^(?:节次|上课节次|课节)$/.test(text)) columns.sections = column
				if (/^(?:课表信息|课程信息|课程安排|课程详情)$/.test(text)) columns.info = column
				column += getCellSpan(cell, 'colspan')
			}
			if (columns.day !== undefined && columns.sections !== undefined && columns.info !== undefined) return { rows, header: row, columns }
		}
	}
	return null
}

function parseListSchedule(list) {
	const pending = [], courses = []
	for (let row = list.header + 1; row < list.rows.length; row++) {
		const cells = extractRowCells(list.rows[row])
		// 正方用单独的 rowspan="0" 星期行标记当天无课。这不是课程
		// 单元格，不能延伸到后续星期，也不能放宽有课程行的跨度校验。
		if (cells.length === 1 && parseWeekday(courseText(cells[0])) &&
			getAttrValue(getOpeningTag(cells[0], 'td') || getOpeningTag(cells[0], 'th'), 'rowspan').trim() === '0') continue
		// 页尾的实践课程汇总没有星期或节次，另在导入预览中提示。
		if (isUnscheduledCourseRow(cells)) continue
		const grid = []
		for (let column = 0; column < pending.length; column++) {
			if (pending[column]?.remaining > 0) { grid[column] = pending[column].cell; pending[column].remaining-- }
		}
		let column = 0
		for (const html of cells) {
			while (grid[column]) column++
			const colspan = getCellSpan(html, 'colspan'), rowspan = getCellSpan(html, 'rowspan')
			const cell = { html, origin: row, rowspan }
			for (let offset = 0; offset < colspan; offset++) {
				if (grid[column + offset]) throw new Error('课表列表的合并单元格重叠，请复制完整表格')
				grid[column + offset] = cell
				pending[column + offset] = { cell, remaining: rowspan - 1 }
			}
			column += colspan
		}
		const info = grid[list.columns.info]
		if (!info || info.origin !== row) continue
		const infoText = courseText(info.html)
		if (!infoText && !/title\s*=/i.test(info.html)) continue
		if (/^(?:暂无(?:课程|课表|数据)|无课|无课程|--?)[。！]?\s*$/.test(infoText)) continue
		const blocks = extractElementsByClass(info.html, 'div', /(?:timetable_con|kbcontent|course[-_]item)/i)
		for (const block of blocks.length ? blocks : [info.html]) {
			const details = readCourseDetails(block)
			const rawSection = courseText(grid[list.columns.sections]?.html || '')
			const section = parseSectionText(rawSection)
			const combinedSection = section && section.start === section.end && info.rowspan > 1 ? section.start + '-' + (section.end + info.rowspan - 1) : rawSection
			courses.push(structuredCourse(details, { day: courseText(grid[list.columns.day]?.html || ''), sections: combinedSection, source: 'zhengfang' }))
		}
	}
	if (!courses.length) throw new Error('列表课表中未找到课程，请确认复制了完整的个人课表')
	return courses
}

function isUnscheduledCourseRow(cells) {
	return cells.length === 1 && /^实践课程\s*[:：]/.test(courseText(cells[0])) && getCellSpan(cells[0], 'colspan') > 1
}

export function getHtmlImportNotices(html) {
	const notices = []
	for (const table of extractAllTables(html)) {
		for (const row of extractTableRows(table)) {
			const cells = extractRowCells(row)
			if (!isUnscheduledCourseRow(cells)) continue
			const text = courseText(cells[0]).replace(/\s+/g, ' ').trim()
			const note = '以下实践课程未提供固定星期和节次，未加入周课表，请按学校安排另行添加：' + text
			if (!notices.includes(note)) notices.push(note)
		}
	}
	return notices
}

function auditCourses(courses) {
	var invalid = []
	var list = Array.isArray(courses) ? courses : []
	list.forEach(function(c, i) {
		var issues = []
		if (!c || typeof c !== 'object') issues.push('not_object')
		else {
			if (!c.id) issues.push('id')
			if (!c.name) issues.push('name')
			if (!Number.isFinite(c.day) || c.day < 1 || c.day > 7) issues.push('day')
			if (!Number.isFinite(c.startSection) || c.startSection < 1) issues.push('startSection')
			if (!Number.isFinite(c.endSection) || c.endSection < 1) issues.push('endSection')
			if (!Array.isArray(c.weeks) || c.weeks.length === 0) issues.push('weeks')
		}
		if (issues.length) invalid.push({ index: i, issues: issues })
	})
	return { list: list, invalid: invalid }
}

function parseMatrixToCourses(matrix, source) {
	if (!Array.isArray(matrix) || matrix.length < 2) throw new Error('表格数据为空')
	var header = matrix[0].map(function(x) { return cleanText(x) })
	var dayIndex = []
	for (var c = 1; c < header.length; c++) {
		var map = { '周一':1,'周二':2,'周三':3,'周四':4,'周五':5,'周六':6,'周日':7,'星期一':1,'星期二':2,'星期三':3,'星期四':4,'星期五':5,'星期六':6,'星期日':7,'星期天':7 }
		dayIndex[c] = map[header[c]] || c
	}
	var courses = []
	for (var r = 1; r < matrix.length; r++) {
		var row = matrix[r]
		var rowSec = parseSectionText(row && row[0] ? row[0] : '')
		var sectionNo = rowSec ? rowSec.start : Number(cleanText(row && row[0] ? row[0] : ''))
		if (isNaN(sectionNo)) continue
		for (var cc = 1; cc < (row || []).length; cc++) {
			var day = dayIndex[cc] || cc
			if (day < 1 || day > 7) continue
			var items = splitCellItems(row[cc])
			items.forEach(function(item) {
				var parts = item.split('@').map(function(x) { return x.trim() })
				var name = parts[0] || ''
				if (!name) return
				var sec = parseSectionText(parts[4] || '') || rowSec || { start: sectionNo || 1, end: sectionNo || 1 }
				courses.push(newCourse({ name: name, teacher: parts[1]||'', room: parts[2]||'', day: day, startSection: sec.start, endSection: sec.end, weeks: parseWeekText(parts[3]||'1-16周'), source: source }))
			})
		}
	}
	if (courses.length === 0) throw new Error('未解析到课程')
	return courses
}

function readFileAsArrayBuffer(file) {
	return new Promise(function(resolve, reject) {
		try {
			var f = file && file.file ? file.file : file
			if (!f) return reject(new Error('未选择文件'))
			var reader = new FileReader()
			reader.onload = function() { resolve(reader.result) }
			reader.onerror = function() { reject(new Error('读取文件失败')) }
			reader.readAsArrayBuffer(f)
		} catch (e) {
			try {
				var fsm = uni.getFileSystemManager ? uni.getFileSystemManager() : null
				var path = file && (file.tempFilePath || file.path)
				if (!fsm || !path) return reject(new Error('不支持'))
				fsm.readFile({ filePath: path, success: function(res) { resolve(res.data) }, fail: function() { reject(new Error('读取失败')) } })
			} catch (e2) { reject(new Error('读取失败')) }
		}
	})
}

export function parseJwMock(payload) {
	if (!payload || !payload.username || !payload.password) throw new Error('请输入账号和密码')
	return [
		newCourse({ name: '高等数学', teacher: '张老师', room: 'A101', day: 1, startSection: 1, endSection: 2, weeks: parseWeekText('1-16周'), source: 'jw' }),
		newCourse({ name: '大学英语', teacher: '李老师', room: 'B203', day: 2, startSection: 3, endSection: 4, weeks: parseWeekText('1-16周(单)'), source: 'jw' }),
		newCourse({ name: '数据结构', teacher: '王老师', room: 'C301', day: 4, startSection: 5, endSection: 6, weeks: parseWeekText('2-14周(双)'), source: 'jw' }),
		newCourse({ name: '体育', teacher: '赵老师', room: '操场', day: 5, startSection: 7, endSection: 8, weeks: parseWeekText('1-16周'), source: 'jw' })
	]
}

export async function parseExcelFileToCourses(file) {
	var size = Number(file && (file.size || (file.file && file.file.size)))
	if (size > MAX_EXCEL_BYTES) throw new Error('Excel文件不能超过10MB，请只保留课表工作表')
	var ab = await readFileAsArrayBuffer(file)
	if (ab.byteLength > MAX_EXCEL_BYTES) throw new Error('Excel文件不能超过10MB，请只保留课表工作表')
	var wb = XLSX.read(ab, { type: 'array' })
	var sn = wb.SheetNames && wb.SheetNames[0]
	if (!sn) throw new Error('Excel无工作表')
	return parseMatrixToCourses(XLSX.utils.sheet_to_json(wb.Sheets[sn], { header: 1, raw: false }), 'excel')
}

export function parseHtmlToCourses(html) {
	var text = validateHtml(html)
	var list = findListSchedule(text)
	if (list) return parseListSchedule(list)
	var tables = extractAllTables(text)
	if (tables.length === 0) throw new Error('未找到 table 标签')
	var tm = findBestScheduleTable(text, 2) || tables[0]
	// 有明确系统结构时使用对应解析器；通用@矩阵不能被纯文本兜底抢先吞掉。
	if (/class\s*=\s*["'][^"']*timetable_con/i.test(tm) || findTableByIdPattern(text, /^kbgrid_table_\d+$|^table_kb$/i)) {
		return parseZhengfangHTML(text)
	}
	if (/class\s*=\s*["'][^"']*kbcontent/i.test(tm) || findTableByIdPattern(text, /^kbtable$/i)) {
		return parseQiangzhiHTML(text)
	}
	var trList = extractTableRows(tm)
	var matrix = trList.map(function(tr) {
		var cl = extractRowCells(tr)
		return cl.map(function(cell) { return cleanText(cell) })
	})
	var atMatrix = matrix.slice(1).some(row => row.slice(1).some(cell => cell.split('@').length >= 4))
	if (!atMatrix && /<br\b|title\s*=/i.test(tm)) return parseZhengfangHTML(tm)
	return parseMatrixToCourses(matrix, 'html')
}

// ==================== 核心：正方HTML解析 ====================

export function parseZhengfangHTML(html) {
	html = validateHtml(html)
	var list = findListSchedule(html)
	if (list) return parseListSchedule(list)

	var courses = []

	// ========== 1. 找课表 table ==========
	var tableHtml = ''
	tableHtml = findTableByIdPattern(html, /^kbgrid_table_0$/i)
	if (!tableHtml) {
		tableHtml = findTableByIdPattern(html, /(?:table1|table_kb|kbtable)/i)
	}
	if (!tableHtml) {
		tableHtml = findBestScheduleTable(html, 2)
	}
	if (!tableHtml) throw new Error('未找到课表表格')

	// ========== 2. 解析表头 ==========
	var trs = extractTableRows(tableHtml)

	var colDayMap = {}
	var headerRowIndex = -1
	var totalCols = 0

	for (var r = 0; r < trs.length; r++) {
		if (trs[r].indexOf('星期') > -1 || trs[r].indexOf('周一') > -1) {
			headerRowIndex = r
			var hCells = extractRowCells(trs[r])

			// 计算真实列数（考虑colspan）
			var colIdx = 0
			for (var hc = 0; hc < hCells.length; hc++) {
				var hColspan = getCellSpan(hCells[hc], 'colspan')
				var ht = hCells[hc].replace(/<[^>]+>/g, '').replace(/\s+/g, '').trim()

				var dn = 0
				if (ht.indexOf('星期一') > -1 || ht === '周一' || ht === '一') dn = 1
				else if (ht.indexOf('星期二') > -1 || ht === '周二' || ht === '二') dn = 2
				else if (ht.indexOf('星期三') > -1 || ht === '周三' || ht === '三') dn = 3
				else if (ht.indexOf('星期四') > -1 || ht === '周四' || ht === '四') dn = 4
				else if (ht.indexOf('星期五') > -1 || ht === '周五' || ht === '五') dn = 5
				else if (ht.indexOf('星期六') > -1 || ht === '周六' || ht === '六') dn = 6
				else if (ht.indexOf('星期日') > -1 || ht.indexOf('星期天') > -1 || ht === '周日' || ht === '日' || ht === '天') dn = 7

				if (dn > 0) colDayMap[colIdx] = dn
				colIdx += hColspan
			}
			totalCols = colIdx
			break
		}
	}

	// ========== 3. ★★★ 构建 rowspan 跟踪器 ★★★ ==========
	// 这个数组记录每一列还剩多少行被上面的 rowspan 占据
	var rowspanRemain = []
	for (var rc = 0; rc < totalCols; rc++) rowspanRemain.push(0)

	// ========== 4. 逐行解析 ==========
	for (var ri = headerRowIndex + 1; ri < trs.length; ri++) {
		var tr = trs[ri]
		var cells = extractRowCells(tr)
		if (cells.length < 1) continue

		// ★★★ 核心：用 rowspan 跟踪器计算每个单元格的真实列位置 ★★★
		var cellPositions = [] // [{cellIndex, actualCol, colspan, rowspan}]
		var colPointer = 0
		var cellPointer = 0

		// 第一阶段：计算列位置，同步消耗被占列的 rowspan 计数
		while (colPointer < totalCols) {
			if (rowspanRemain[colPointer] > 0) {
				rowspanRemain[colPointer]--
				colPointer++
				continue
			}
			if (cellPointer >= cells.length) break

			var cellHtml = cells[cellPointer]
			var colspan = getCellSpan(cellHtml, 'colspan')
			var rowspan = getCellSpan(cellHtml, 'rowspan')

			cellPositions.push({
				cellIndex: cellPointer,
				actualCol: colPointer,
				colspan: colspan,
				rowspan: rowspan
			})
			colPointer += colspan
			cellPointer++
		}

		// 第二阶段：对本行新遇到的跨行格子，设置后续行的占位计数
		for (var rpi = 0; rpi < cellPositions.length; rpi++) {
			var rp = cellPositions[rpi]
			if (rp.rowspan > 1) {
				for (var rcs = 0; rcs < rp.colspan; rcs++) {
					if (rp.actualCol + rcs < totalCols) {
						rowspanRemain[rp.actualCol + rcs] = rp.rowspan - 1
					}
				}
			}
		}

		// ★ 提取节次：只识别明确节次文本，避免把 08:00 之类上课时间误当成第8节
		var rowSec = extractRowSectionRange(cells, cellPositions)
		var rowSection = rowSec ? rowSec.start : 0
		var rowEndSection = rowSec ? rowSec.end : 0

		// ★ 遍历每个单元格，用精确的列位置查找 day
		for (var pi2 = 0; pi2 < cellPositions.length; pi2++) {
			var pos2 = cellPositions[pi2]
			var day = colDayMap[pos2.actualCol]
			if (!day) continue

			var cellHtml2 = cells[pos2.cellIndex]
			var rowspan2 = pos2.rowspan

			// ========== 提取课程块 ==========
			var blocks = extractElementsByClass(cellHtml2, 'div', /(?:timetable_con|kbcontent)/i)
			if (blocks.length === 0) {
				blocks = cellHtml2.match(/<div[^>]*class=["'][^"']*timetable_con[^"']*["'][^>]*>[\s\S]*?<\/div>/gi)
					|| cellHtml2.match(/<div[^>]*timetable_con[^>]*>[\s\S]*?<\/div>/gi)
					|| cellHtml2.match(/<div[^>]*class=["'][^"']*kbcontent[^"']*["'][^>]*>[\s\S]*?<\/div>/gi)
					|| []
			}

			if (blocks.length > 0) {
				for (var bi = 0; bi < blocks.length; bi++) {
					var c = parseOneBlock(blocks[bi], day, rowSection, rowEndSection, rowspan2)
					if (c) {
						courses.push(c)
					}
				}
				continue
			}

			// td 的 title
			var tdTitle = cellHtml2.match(/title="([\s\S]*?)"/i) || cellHtml2.match(/title='([\s\S]*?)'/i)
			if (tdTitle && tdTitle[1].length > 10) {
				var c2 = parseTitleToCourse(tdTitle[1], day, rowSection, rowEndSection, rowspan2)
				if (c2) { courses.push(c2); continue }
			}

			// 纯文本兜底
			var lines = stripTags(cellHtml2).split('\n').map(function(x) { return x.trim() }).filter(function(x) { return x.length >= 2 && !/^[-_=]+$/.test(x) })
			if (lines.length >= 2) {
				var c3 = parseLinesBlock(lines, day, rowSection, rowEndSection, rowspan2)
				if (c3) courses.push(c3)
			}
		}
	}

	// ========== 5. 全局 title 扫描兜底 ==========
	if (courses.length === 0) {
		var gtr = /title="([\s\S]*?)"/gi
		var gm
		while ((gm = gtr.exec(html)) !== null) {
			if (gm[1].length < 20) continue
			if (gm[1].indexOf('课程') > -1 || gm[1].indexOf('教师') > -1 || gm[1].indexOf('老师') > -1) {
				var gc = parseTitleToCourse(gm[1], 0, 1, 0, 2)
				if (gc) courses.push(gc)
			}
		}
	}

	// ========== 6. 去重 + 验证 ==========
	var unique = []
	var ks = new Set()
	for (var ui = 0; ui < courses.length; ui++) {
		var uc = courses[ui]
		var ws = Array.isArray(uc.weeks) ? uc.weeks.join(',') : ''
		var k = uc.name + '|' + uc.day + '|' + uc.startSection + '|' + uc.endSection + '|' + uc.room + '|' + ws
		if (!ks.has(k)) { ks.add(k); unique.push(uc) }
	}

	var valid = unique.filter(function(c) {
		return c && c.name && Number.isFinite(c.day) && c.day >= 1 && c.day <= 7 && Number.isFinite(c.startSection) && c.startSection >= 1 && Array.isArray(c.weeks) && c.weeks.length > 0
	})

	if (valid.length === 0) throw new Error('未检测到有效课表数据')
	return valid

	// ==================== 内部函数 ====================

	function stripTags(s) {
		return String(s || '')
			.replace(/<a[^>]*>([\s\S]*?)<\/a>/gi, '$1')
			.replace(/<font[^>]*>([\s\S]*?)<\/font>/gi, '$1')
			.replace(/<span[^>]*>([\s\S]*?)<\/span>/gi, '$1')
			.replace(/<br\s*\/?>/gi, '\n')
			.replace(/<\/div>/gi, '\n')
			.replace(/<\/p>/gi, '\n')
			.replace(/<[^>]+>/g, '')
			.replace(/&nbsp;/gi, ' ')
			.replace(/&amp;/gi, '&')
			.replace(/&lt;/gi, '<')
			.replace(/&gt;/gi, '>')
			.replace(/&quot;/gi, '"')
			.replace(/&#39;/gi, "'")
			.replace(/&#13;/g, '\n')
			.replace(/&#10;/g, '\n')
	}

	function decodeTitle(s) {
		return String(s || '')
			.replace(/&#13;/g, '\n').replace(/&#10;/g, '\n')
			.replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&')
			.replace(/&lt;/gi, '<').replace(/&gt;/gi, '>')
			.replace(/&quot;/gi, '"').replace(/&#39;/gi, "'")
			.replace(/\\n/g, '\n')
	}

	function classifyLine(line) {
		var t = line.trim()
		if (!t) return 'empty'
		if (/^[-—_=]{2,}$/.test(t)) return 'sep'
		if (/\d+.*周|周次\s*[:：]/.test(t)) return 'weeks'
		if (/[节小节课]/.test(t) && extractExplicitCourseSection(t)) return 'section'
		if (/[楼室区栋]/.test(t) || /校区/.test(t) || /^[A-Za-z][-]?\d{2,5}$/.test(t) || /^\d{1,2}-\d{3,4}$/.test(t)) return 'room'
		var _COURSE_KW = /数学|英语|语文|物理|化学|生物|政治|历史|地理|体育|音乐|美术|信息|计算机|程序|算法|数据|网络|经济|管理|文学|力学|电路|机械|统计|马克思|毛概|思政|形势/
		var _stripped = t.replace(/[,，、\s]/g, '')
		if (/^[一-龥]{2,5}$/.test(_stripped) && !_COURSE_KW.test(t)) return 'teacher'
		return 'name'
	}

	function parseTitleToCourse(titleRaw, fallbackDay, fallbackSec, fallbackEndSec, fallbackRowspan) {
		var t = decodeTitle(titleRaw)
		var metadata = readCourseDetails(t)
		if (Object.keys(metadata.fields).length) return structuredCourse(metadata, { day: fallbackDay, startSection: fallbackSec, endSection: fallbackEndSection(fallbackSec, fallbackEndSec, fallbackRowspan) })
		var name = '', teacher = '', room = ''
		var day = fallbackDay || 0
		var startSec = 0, endSec = 0, weeks = []

		var m = t.match(/(?:课程名称|课程名|课程)[：:]\s*([^\n\r]+)/)
		if (m) name = m[1].trim()
		m = t.match(/(?:上课教师|教师|老师|任课教师|授课教师|主讲教师|主讲)[：:]\s*([^\n\r]+)/)
		if (m) teacher = m[1].trim()
		m = t.match(/(?:上课地点|地点|教室|上课教室|上课地址)[：:]\s*([^\n\r]+)/)
		if (m) room = m[1].trim()
		m = t.match(/星期([一二三四五六日天])/)
		if (m) { var dm = {一:1,二:2,三:3,四:4,五:5,六:6,日:7,天:7}; day = dm[m[1]] || day }

		// ★ 节次提取：支持多种格式
		var titleSec = extractExplicitCourseSection(t)
		if (titleSec) { startSec = titleSec.start; endSec = titleSec.end }

		var weekLine = t.split(/\r?\n/).find(line => /\d+.*周|周次[:：]/.test(line))
		if (weekLine) weeks = parseCourseWeeks(weekLine)

		// 逐行扫描兜底
		if (!name) {
			var lines = t.split('\n').map(function(x) { return x.trim() }).filter(Boolean)
			for (var i = 0; i < lines.length; i++) {
				var tp = classifyLine(lines[i])
				if (!name && tp === 'name') name = lines[i].replace(/[★☆●◆▲△▼▽■□◇]/g, '').trim()
				else if (!teacher && tp === 'teacher') teacher = lines[i]
				else if (!room && tp === 'room') room = lines[i]
				else if (tp === 'weeks' && !weeks.length) weeks = parseCourseWeeks(lines[i])
				else if (tp === 'section' && !endSec) {
					var sm = extractExplicitCourseSection(lines[i])
					if (sm) { startSec = sm.start; endSec = sm.end }
				}
			}
		}

		// ★ 兜底：只有当 title 中没有节次信息时才用 fallback
		if (!weeks.length) weeks = [1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16]
		if (!startSec) startSec = fallbackSec || 1
		if (!endSec) endSec = fallbackEndSection(startSec, fallbackEndSec, fallbackRowspan)
		if (!name || !day || day < 1 || day > 7) return null

		return newCourse({ name: name, teacher: teacher, room: room, day: day, startSection: startSec, endSection: endSec, weeks: weeks, source: 'zhengfang' })
	}

	function parseOneBlock(blockHtml, day, rowSec, rowEndSec, rowspan) {
		var metadata = readCourseDetails(blockHtml)
		if (Object.keys(metadata.fields).length) {
			// 表格版把校区并在地点中；列表版则有独立校区字段。
			if (!/校区\s*[:：]/.test(metadata.text)) metadata.fields.room = String(metadata.fields.room || '').replace(/^\s*\S+校区\s+/, '')
			const explicitSection = extractExplicitCourseSection(metadata.fields.weeks || '')
			return structuredCourse(metadata, { day, startSection: explicitSection?.start || rowSec, endSection: explicitSection?.end || fallbackEndSection(rowSec, rowEndSec, rowspan) })
		}
		// 1. title 优先
		var titleM = blockHtml.match(/title="([\s\S]*?)"/i) || blockHtml.match(/title='([\s\S]*?)'/i)
		if (titleM && titleM[1].length > 10) {
			var fromTitle = parseTitleToCourse(titleM[1], day, rowSec, rowEndSec, rowspan)
			if (fromTitle) return fromTitle
		}

		// 2. a 标签 / 蓝字课程名
		var name = ''
		var m = blockHtml.match(/<a[^>]*>([^<]{2,})<\/a>/i)
		if (m) name = m[1].replace(/[★☆●◆▲△▼▽■□◇]/g, '').trim()
		if (!name) {
			m = blockHtml.match(/<font[^>]*color=["']?blue["']?[^>]*>([^<]+)<\/font>/i)
			if (m) name = m[1].replace(/[★☆●◆▲△▼▽■□◇]/g, '').trim()
		}

		// 3. 文本分类
		var teacher = '', room = '', weeks = [], startSec = 0, endSec = 0
		var lines = stripTags(blockHtml).split('\n').map(function(x) { return x.trim() }).filter(function(x) { return x.length >= 1 && !/^[-—_=]{2,}$/.test(x) })

		var unclass = []
		for (var i = 0; i < lines.length; i++) {
			if (name && lines[i].replace(/[★☆●◆▲△▼▽■□◇]/g, '').trim() === name) continue
			var tp = classifyLine(lines[i])
			if (tp === 'weeks') {
				if (!weeks.length) weeks = parseCourseWeeks(lines[i])
				var sm = extractExplicitCourseSection(lines[i])
				if (sm) { startSec = sm.start; endSec = sm.end }
			} else if (tp === 'section') {
				var sm2 = extractExplicitCourseSection(lines[i])
				if (sm2) { startSec = sm2.start; endSec = sm2.end }
			} else if (tp === 'room') {
				if (!room) room = lines[i]
			} else if (tp === 'teacher') {
				if (!teacher) teacher = lines[i]
			} else if (tp === 'name') {
				unclass.push(lines[i])
			}
		}

		if (!name && unclass.length > 0) name = unclass[0].replace(/[★☆●◆▲△▼▽■□◇]/g, '').trim()
		if (!teacher && unclass.length > 1 && /^[\u4e00-\u9fa5]{2,5}$/.test(unclass[1].replace(/[,，]/g, ''))) teacher = unclass[1]

		// ★ 只在内容中没有节次信息时才用 rowSec
		if (!weeks.length) weeks = [1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16]
		var explicitSec = extractExplicitCourseSection(stripTags(blockHtml))
		if (explicitSec) { startSec = explicitSec.start; endSec = explicitSec.end }
		if (!startSec) startSec = rowSec || 1
		if (!endSec) endSec = fallbackEndSection(startSec, rowEndSec, rowspan)
		if (!name || name.length < 2 || !day || day < 1 || day > 7) return null

		return newCourse({ name: name, teacher: teacher, room: room, day: day, startSection: startSec, endSection: endSec, weeks: weeks, source: 'zhengfang' })
	}

	function parseLinesBlock(lines, day, rowSec, rowEndSec, rowspan) {
		var metadata = readCourseDetails(lines.join('\n'))
		if (Object.keys(metadata.fields).length) return structuredCourse(metadata, { day, startSection: rowSec, endSection: fallbackEndSection(rowSec, rowEndSec, rowspan) })
		var name = '', teacher = '', room = '', weeks = [], startSec = 0, endSec = 0
		for (var i = 0; i < lines.length; i++) {
			var tp = classifyLine(lines[i])
			if (tp === 'weeks' && !weeks.length) { weeks = parseCourseWeeks(lines[i]); continue }
			if (tp === 'section' && !endSec) {
				var sm = extractExplicitCourseSection(lines[i])
				if (sm) { startSec = sm.start; endSec = sm.end }
				continue
			}
			if (!name) { name = lines[i].replace(/^(?:课程名称|课程名|课程)[:：]\s*/, ''); continue }
			if (tp === 'room' && !room) { room = lines[i]; continue }
			if (tp === 'teacher' && !teacher) { teacher = lines[i]; continue }
			if (!name) name = lines[i]
		}
		if (!weeks.length) weeks = [1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16]
		if (!startSec) startSec = rowSec || 1
		if (!endSec) endSec = fallbackEndSection(startSec, rowEndSec, rowspan)
		if (!name || name.length < 2 || !day || day < 1 || day > 7) return null
		return newCourse({ name: name, teacher: teacher, room: room, day: day, startSection: startSec, endSection: endSec, weeks: weeks, source: 'zhengfang' })
	}
}

export function parseQiangzhiHTML(html) {
	html = validateHtml(html)

	var courses = []

	function decodeText(s) {
		return String(s || '')
			.replace(/&#13;/g, '\n')
			.replace(/&#10;/g, '\n')
			.replace(/&nbsp;/gi, ' ')
			.replace(/&amp;/gi, '&')
			.replace(/&lt;/gi, '<')
			.replace(/&gt;/gi, '>')
			.replace(/&quot;/gi, '"')
			.replace(/&#39;/gi, "'")
	}

	function stripTags(s) {
		return decodeText(s)
			.replace(/<hr\b[^>]*>/gi, '\n---\n')
			.replace(/<a[^>]*>([\s\S]*?)<\/a>/gi, '$1')
			.replace(/<font[^>]*>([\s\S]*?)<\/font>/gi, '$1')
			.replace(/<span[^>]*>([\s\S]*?)<\/span>/gi, '$1')
			.replace(/<br\s*\/?>/gi, '\n')
			.replace(/<\/div>/gi, '\n')
			.replace(/<\/p>/gi, '\n')
			.replace(/<[^>]+>/g, '')
			.replace(/\s+\n/g, '\n')
			.replace(/\n\s+/g, '\n')
			.replace(/[ \t]{2,}/g, ' ')
			.trim()
	}

	function classifyLine(line) {
		var t = cleanText(line)
		if (!t) return 'empty'
		if (/^[-—_=]{2,}$/.test(t)) return 'sep'
		if (/\d+.*周|周次\s*[:：]/.test(t)) return 'weeks'
		if (parseSectionText(t)) return 'section'
		if (/[楼室区栋]/.test(t) || /校区/.test(t) || /^[A-Za-z][-]?\d{2,5}$/.test(t) || /^\d{1,2}-\d{3,4}$/.test(t)) return 'room'
		var _COURSE_KW = /数学|英语|语文|物理|化学|生物|政治|历史|地理|体育|音乐|美术|信息|计算机|程序|算法|数据|网络|经济|管理|文学|力学|电路|机械|统计|马克思|毛概|思政|形势/
		var _stripped = t.replace(/[,，、\s]/g, '')
		if (/^[一-龥]{2,5}$/.test(_stripped) && !_COURSE_KW.test(t)) return 'teacher'
		return 'name'
	}

	function parseDayText(ht) {
		var t = cleanText(ht).replace(/\s+/g, '')
		if (t.indexOf('星期一') > -1 || t === '周一' || t === '一') return 1
		if (t.indexOf('星期二') > -1 || t === '周二' || t === '二') return 2
		if (t.indexOf('星期三') > -1 || t === '周三' || t === '三') return 3
		if (t.indexOf('星期四') > -1 || t === '周四' || t === '四') return 4
		if (t.indexOf('星期五') > -1 || t === '周五' || t === '五') return 5
		if (t.indexOf('星期六') > -1 || t === '周六' || t === '六') return 6
		if (t.indexOf('星期日') > -1 || t.indexOf('星期天') > -1 || t === '周日' || t === '日' || t === '天') return 7
		return 0
	}

	function parseOneGroup(lines, day, rowSection, rowEndSection, rowspan, explicitName = '') {
		var name = explicitName
		var teacher = ''
		var room = ''
		var weeks = []
		var startSec = 0
		var endSec = 0

		for (var i = 0; i < lines.length; i++) {
			var line = lines[i]
			if (name && line.replace(/[★☆●◆▲△▼▽■□◇]/g, '').trim() === name) continue
			var labeled = line.match(/^(课程名称|课程名|课程|教师|上课教师|老师|教室|上课地点|地点)[:：]\s*(.+)$/)
			if (labeled) {
				if (/^课程/.test(labeled[1])) name = labeled[2]
				else if (/教师|老师/.test(labeled[1])) teacher = labeled[2]
				else room = labeled[2]
				continue
			}
			var tp = classifyLine(line)

			if (tp === 'weeks') {
				if (!weeks.length) weeks = parseCourseWeeks(line)
				var sm = parseSectionText(line)
				if (sm) {
					startSec = sm.start
					endSec = sm.end
				}
				continue
			}

			if (tp === 'section') {
				var secM = parseSectionText(line)
				if (secM) {
					startSec = secM.start
					endSec = secM.end
				}
				continue
			}

			if (tp === 'room' && !room) {
				room = line
				continue
			}

			// 无标签课块以首个非时间/地点行作为课程名，避免短中文课程名误当教师。
			if (!name && line.length >= 2) {
				name = line.replace(/[★☆●◆▲△▼▽■□◇]/g, '').trim()
				continue
			}
			if (tp === 'teacher' && !teacher) {
				teacher = line
				continue
			}

			if (!name && line.length >= 2) {
				name = line.replace(/[★☆●◆▲△▼▽■□◇]/g, '').trim()
			}
		}

		if (!weeks.length) weeks = Array.from({ length: 16 }, function(_, i) { return i + 1 })
		if (!startSec) startSec = rowSection || 1
		if (!endSec) endSec = fallbackEndSection(startSec, rowEndSection, rowspan)

		// 合法性过滤
		if (!name || name.length < 2) return null
		if (!day || day < 1 || day > 7) return null

		// 排除明显不是课程的内容
		if (/^(学年|学期|学院|专业|班级|查询|打印|返回|提交)/.test(name)) return null

		return newCourse({
			name: name,
			teacher: teacher,
			room: room,
			day: day,
			startSection: startSec,
			endSection: endSec,
			weeks: weeks,
			source: 'qiangzhi'
		})
	}

	// ========== 1. 精确寻找课表 table ==========
	var tables = extractAllTables(html)
	var tableHtml = ''

	// 优先找真正像课表的表格：同时含周一~周日且行数较多
	for (var i = 0; i < tables.length; i++) {
		var t = tables[i]
		var hitDays = 0
		if (t.indexOf('星期一') > -1 || t.indexOf('周一') > -1) hitDays++
		if (t.indexOf('星期二') > -1 || t.indexOf('周二') > -1) hitDays++
		if (t.indexOf('星期三') > -1 || t.indexOf('周三') > -1) hitDays++
		if (t.indexOf('星期四') > -1 || t.indexOf('周四') > -1) hitDays++
		if (t.indexOf('星期五') > -1 || t.indexOf('周五') > -1) hitDays++

		var trCount = extractTableRows(t).length
		if (hitDays >= 5 && trCount >= 6) {
			tableHtml = t
			break
		}
	}

	if (!tableHtml) {
		tableHtml = findTableByIdPattern(html, /^kbtable$/i)
	}

	if (!tableHtml) {
		tableHtml = findBestScheduleTable(html, 5)
	}

	if (!tableHtml) throw new Error('未找到强智课表表格')

	var trs = extractTableRows(tableHtml)
	if (trs.length < 2) throw new Error('强智课表结构异常')

	// ========== 2. 表头映射 ==========
	var colDayMap = {}
	var headerRowIndex = -1
	var totalCols = 0

	for (var r = 0; r < trs.length; r++) {
		if (trs[r].indexOf('星期') > -1 || trs[r].indexOf('周一') > -1) {
			headerRowIndex = r
			var hCells = extractRowCells(trs[r])
			var colIdx = 0
			for (var hc = 0; hc < hCells.length; hc++) {
				var hColspan = getCellSpan(hCells[hc], 'colspan')
				var dn = parseDayText(hCells[hc])
				if (dn > 0) colDayMap[colIdx] = dn
				colIdx += hColspan
			}
			totalCols = colIdx
			break
		}
	}

	if (!totalCols) throw new Error('未识别到强智课表表头')

	// ========== 3. rowspan 跟踪 ==========
	var rowspanRemain = []
	for (var rc = 0; rc < totalCols; rc++) rowspanRemain.push(0)

	// ========== 4. 逐行解析 ==========
	for (var ri = headerRowIndex + 1; ri < trs.length; ri++) {
		var tr = trs[ri]
		var cells = extractRowCells(tr)
		if (cells.length < 1) continue

		var cellPositions = []
		var colPointer = 0
		var cellPointer = 0

		// 第一阶段：计算列位置，同步消耗被占列的 rowspan 计数
		while (colPointer < totalCols) {
			if (rowspanRemain[colPointer] > 0) {
				rowspanRemain[colPointer]--
				colPointer++
				continue
			}
			if (cellPointer >= cells.length) break

			var cellHtml = cells[cellPointer]
			var colspan = getCellSpan(cellHtml, 'colspan')
			var rowspan = getCellSpan(cellHtml, 'rowspan')

			cellPositions.push({
				cellIndex: cellPointer,
				actualCol: colPointer,
				colspan: colspan,
				rowspan: rowspan
			})
			colPointer += colspan
			cellPointer++
		}

		// 第二阶段：对本行新遇到的跨行格子，设置后续行的占位计数
		for (var rpi = 0; rpi < cellPositions.length; rpi++) {
			var rp = cellPositions[rpi]
			if (rp.rowspan > 1) {
				for (var rcs = 0; rcs < rp.colspan; rcs++) {
					if (rp.actualCol + rcs < totalCols) {
						rowspanRemain[rp.actualCol + rcs] = rp.rowspan - 1
					}
				}
			}
		}

		var rowSec = extractRowSectionRange(cells, cellPositions)
		var rowSection = rowSec ? rowSec.start : 0
		var rowEndSection = rowSec ? rowSec.end : 0

		// ========== 5. 解析课程格 ==========
		for (var pi = 0; pi < cellPositions.length; pi++) {
			var pos = cellPositions[pi]
			var day = colDayMap[pos.actualCol]
			if (!day) continue

			var cellHtml2 = cells[pos.cellIndex]
			var rowspan2 = pos.rowspan

			var blocks = extractElementsByClass(cellHtml2, 'div', /\bkbcontent\b/i)
			if (blocks.length) {
				var previousCount = courses.length
				blocks.forEach(function(block) {
					var named = block.match(/<a[^>]*>([^<]+)<\/a>/i)
					var groups = stripTags(block).split(/\n\s*[-—_=]{2,}\s*\n/).map(group => group.split('\n').map(line => line.trim()).filter(Boolean))
					groups.forEach(function(group) {
						var course = parseOneGroup(group, day, rowSection, rowEndSection, rowspan2, groups.length === 1 && named ? cleanText(named[1]) : '')
						if (course) courses.push(course)
					})
				})
				if (courses.length > previousCount) continue
			}
			var text = stripTags(cellHtml2)
			var lines = text.split('\n').map(function(x) { return x.trim() }).filter(function(x) {
				return x.length > 0
			})

			if (lines.length < 2) continue

			// 先尝试 title 属性
			var titleM = cellHtml2.match(/title="([\s\S]*?)"/i) || cellHtml2.match(/title='([\s\S]*?)'/i)
			if (titleM && titleM[1].length > 10) {
				var titleLines = decodeText(titleM[1]).split('\n').map(function(x) { return cleanText(x) }).filter(Boolean)
				var tc = parseOneGroup(titleLines, day, rowSection, rowEndSection, rowspan2)
				if (tc) {
					courses.push(tc)
					continue
				}
			}

			// 一个格子中多门课：按分隔线拆
			var groups = []
			var current = []
			for (var li = 0; li < lines.length; li++) {
				if (/^[-—_=]{2,}$/.test(lines[li])) {
					if (current.length >= 2) groups.push(current)
					current = []
				} else {
					current.push(lines[li])
				}
			}
			if (current.length >= 2) groups.push(current)
			if (groups.length === 0) groups = [lines]

			for (var gi = 0; gi < groups.length; gi++) {
				var c = parseOneGroup(groups[gi], day, rowSection, rowEndSection, rowspan2)
				if (c) courses.push(c)
			}
		}
	}

	// ========== 6. 去重 ==========
	var unique = []
	var ks = new Set()
	for (var ui = 0; ui < courses.length; ui++) {
		var c = courses[ui]
		var ws = Array.isArray(c.weeks) ? c.weeks.join(',') : ''
		var k = c.name + '|' + c.day + '|' + c.startSection + '|' + c.endSection + '|' + c.room + '|' + ws
		if (!ks.has(k)) {
			ks.add(k)
			unique.push(c)
		}
	}

	if (unique.length === 0) {
		throw new Error('强智系统课表解析失败：未检测到有效课程。请确认已打开个人课表页面，或改用 HTML 导入。')
	}

	return unique
}
