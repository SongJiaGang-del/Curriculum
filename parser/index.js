// 取课入口。所有来源最后都得到同一种结果：
// { courses, notices, termStart, classTimes, source }
// courses 是草稿：issues 非空表示有字段没读准，需要用户在核对页补充。
import { cleanSource, getAttr, parseTables, toGrid, toText } from './html.js'
import { findZhengfangList, parseClassTimes, parseTermStart, parseZhengfangGrid, parseZhengfangJson, parseZhengfangList, readPractice } from './zhengfang.js'
import { findQiangzhiTable, parseQiangzhi, parseQiangzhiCalendar } from './qiangzhi.js'
import { parseMatrix, parseWorkbook, tableToMatrix } from './matrix.js'

export const SOURCE_NAMES = { zhengfang: '正方教务', qiangzhi: '强智教务', excel: 'Excel 文件', html: '网页表格', manual: '手动添加', share: '分享的课表' }

const identity = course => [course.name, course.teacher, course.room, course.day, course.startSection, course.endSection].join('|')

/** 完全相同的去重；只有周次不同的合并周次。带问题的草稿不参与合并。 */
export function mergeDrafts(drafts) {
	const result = [], index = new Map()
	for (const draft of drafts) {
		const key = identity(draft), previous = index.get(key)
		if (previous && !previous.issues.length && !draft.issues.length && previous.weeks.length && draft.weeks.length) {
			previous.weeks = Array.from(new Set(previous.weeks.concat(draft.weeks))).sort((a, b) => a - b)
			continue
		}
		if (previous && JSON.stringify([previous.weeks, previous.issues]) === JSON.stringify([draft.weeks, draft.issues])) continue
		index.set(key, draft)
		result.push(draft)
	}
	return result
}

function finish(source, drafts, notices = [], extra = {}) {
	const courses = mergeDrafts(drafts).sort((a, b) => (a.day || 9) - (b.day || 9) || a.startSection - b.startSection || (a.weeks[0] || 0) - (b.weeks[0] || 0))
	if (!courses.length) throw new Error('没有读到课程，请确认打开的是个人课表，并且已选对学年学期')
	return { courses, notices: Array.from(new Set(notices)), termStart: '', classTimes: [], source, ...extra }
}

export function parseHtml(html, system = 'auto') {
	const source = cleanSource(html)
	const { tables, unclosed } = parseTables(source)
	if (!tables.length) throw new Error(unclosed ? '表格不完整，请复制到 </table> 为止' : '内容里没有表格，请复制包含 <table> 的课表代码')

	const list = findZhengfangList(tables)
	if (list) {
		const { drafts, notices } = parseZhengfangList(list)
		if (drafts.length) return finish('zhengfang', drafts, notices.concat(readPractice(tables)))
	}
	const byId = pattern => tables.find(table => pattern.test(getAttr(table.open, 'id')))
	const grid = byId(/^kbgrid_table_0$/i) || byId(/^(?:kbgrid_table_\d+|table_kb|table1)$/i) || tables.find(table => /class\s*=\s*["'][^"']*timetable_con/i.test(table.html))
	if (grid && system !== 'qiangzhi') {
		const { drafts, notices } = parseZhengfangGrid(grid)
		if (drafts.length) return finish('zhengfang', drafts, notices.concat(readPractice(tables)))
	}
	const qiangzhi = system === 'qiangzhi' || byId(/^kbtable$/i) || tables.some(table => /class\s*=\s*["'][^"']*kbcontent/i.test(table.html))
	if (qiangzhi) {
		const table = findQiangzhiTable(tables) || byId(/^kbtable$/i)
		if (table) {
			const { drafts, notices } = parseQiangzhi(table)
			if (drafts.length) return finish('qiangzhi', drafts, notices)
		}
	}
	// 其他系统：挑表头星期最多、行数最多的表格。
	const ranked = tables.map(table => ({ table, score: weekdayCount(table) * 100 + Math.min(table.rows.length, 40) })).filter(item => item.score >= 100).sort((a, b) => b.score - a.score)
	if (!ranked.length) throw new Error('没有找到课表表格，请确认内容里有星期和节次')
	const best = ranked[0].table
	const drafts = /@/.test(toText(best.html)) || !/<br\b|title\s*=/i.test(best.html)
		? parseMatrix(tableToMatrix(best, toGrid), 'html')
		: parseZhengfangGrid(best).drafts.map(draft => ({ ...draft, source: 'html' }))
	return finish('html', drafts, readPractice(tables))
}

function weekdayCount(table) {
	const text = table.rows.slice(0, 12).flat().map(cell => toText(cell.html).replace(/\s+/g, '')).filter(value => value.length < 16).join('|')
	return ['一', '二', '三', '四', '五', '六', '日'].filter(day => new RegExp('(?:星期|周)' + (day === '日' ? '[日天]' : day)).test(text)).length
}

export function parseExcel(XLSX, buffer) {
	return finish('excel', parseWorkbook(XLSX, buffer))
}

const scheduleKey = course => [course.name, course.day, course.startSection, course.endSection, course.weeks.join(',')].join('|')

/**
 * App 内从教务页面取回的内容。
 * payload: { system, html, api: { courses, weeks, times }, calendar }
 */
export function parsePayload(payload) {
	const { system = 'auto', html = '', api = {}, calendar = '' } = payload || {}
	let primary = null, fallback = null, failure = null
	if (api.courses) {
		try {
			const { drafts, notices } = parseZhengfangJson(api.courses)
			primary = finish('zhengfang', drafts, notices)
		} catch (error) { failure = error }
	}
	if (html) {
		try { fallback = parseHtml(html, system) }
		catch (error) { failure = failure || error }
	}
	const result = primary || fallback
	if (!result) throw failure || new Error('没有读到课表，请打开个人课表页面后重试')
	if (primary && fallback) {
		const shown = new Set(fallback.courses.map(scheduleKey)), read = new Set(primary.courses.map(scheduleKey))
		const differ = primary.courses.filter(item => !shown.has(scheduleKey(item))).length + fallback.courses.filter(item => !read.has(scheduleKey(item))).length
		if (differ) result.notices.unshift('系统数据和网页表格有 ' + differ + ' 处不同，已采用系统数据，请重点核对时间和周次')
	}
	result.termStart = parseTermStart(api.weeks)
	if (!result.termStart && calendar) {
		try { result.termStart = parseQiangzhiCalendar(parseTables(cleanSource(calendar)).tables) } catch (error) { /* 周历读不到就让用户自己选 */ }
	}
	result.classTimes = parseClassTimes(api.times)
	return result
}
