// 正方教务。两种来源：系统接口返回的 JSON，以及页面上的列表版 / 表格版课表。
import { toIsoDate } from '../utils/dates.js'
import { validateClassTimes, parseClock, formatClock } from '../utils/times.js'
import { compact, elementsByClass, getAttr, getSpan, toGrid, toLines, toText } from './html.js'
import { isTimeLine, makeDrafts, parseSections, parseWeekday, readBlock } from './fields.js'

const SOURCE = 'zhengfang'
const text = value => String(value ?? '').replace(/\s+/g, ' ').trim()

/** 课表接口 xskbcx_cxXsgrkb：kbList 为排好时间的课，sjkList 为没有固定时间的实践课。 */
export function parseZhengfangJson(data) {
	if (!data || !Array.isArray(data.kbList)) throw new Error('教务系统没有返回课表数据')
	const drafts = data.kbList.flatMap(item => {
		const sections = parseSections(text(item.jcs) || text(item.jc))
		return makeDrafts({
			name: item.kcmc, teacher: text(item.xm), room: text(item.cdmc),
			day: Number(item.xqj) || 0, dayText: text(item.xqjmc || item.xqj),
			sections: sections.runs, inferred: sections.inferred, sectionText: text(item.jcs || item.jc),
			weekText: text(item.zcd), raw: [item.kcmc, item.xqjmc, item.jc || item.jcs, item.zcd].map(text).filter(Boolean).join(' '), source: SOURCE
		})
	})
	const notices = (Array.isArray(data.sjkList) ? data.sjkList : []).map(item => {
		const name = text(item.kcmc || item.sjkcgs)
		const detail = [item.jsxm || item.xm, item.qsjsz || item.zcd].map(text).filter(Boolean).join('，')
		return name ? '「' + name + '」' + (detail ? '（' + detail + '）' : '') + '没有固定上课时间，未加入课表' : ''
	}).filter(Boolean)
	return { drafts, notices }
}

/** 教学周接口：找到第 1 周的起始日期。 */
export function parseTermStart(rows) {
	const list = Array.isArray(rows) ? rows : rows && (rows.items || rows.rows || rows.data)
	if (!Array.isArray(list)) return ''
	for (const row of list) {
		if (!row || !/^第?1周?$/.test(text(row.zs ?? row.zcmc ?? row.zc))) continue
		for (const key of ['rq', 'zcrq', 'ksrq']) {
			const match = text(row[key]).match(/^(\d{4})-(\d{1,2})-(\d{1,2})/)
			const iso = match && toIsoDate(match[1], match[2], match[3])
			if (iso) return iso
		}
	}
	return ''
}

/** 日节次接口：每节课起止时间。必须从第 1 节连续且通过校验才采用。 */
export function parseClassTimes(rows) {
	const list = Array.isArray(rows) ? rows : rows && (rows.items || rows.rows || rows.data)
	if (!Array.isArray(list)) return []
	const slots = new Map()
	for (const row of list) {
		if (!row) continue
		const section = Number(/^\d+$/.test(text(row.jcmc)) ? row.jcmc : row.jcdm)
		const start = parseClock(text(row.qssj).slice(0, 5)), end = parseClock(text(row.jssj).slice(0, 5))
		if (!Number.isInteger(section) || start === null || end === null) return []
		const slot = { section, start: formatClock(start), end: formatClock(end) }
		const previous = slots.get(section)
		// 不同校区作息不同，无法判断用哪一份时不自动套用。
		if (previous && (previous.start !== slot.start || previous.end !== slot.end)) return []
		slots.set(section, slot)
	}
	const times = Array.from(slots.values()).sort((a, b) => a.section - b.section)
	return times.length && times.every((slot, i) => slot.section === i + 1) && !validateClassTimes(times) ? times : []
}

export function findZhengfangList(tables) {
	for (const table of tables) {
		for (let row = 0; row < table.rows.length; row++) {
			const columns = {}
			let col = 0
			for (const cell of table.rows[row]) {
				const label = compact(cell.html)
				if (/^(?:星期|上课星期|周几)$/.test(label)) columns.day = col
				if (/^(?:节次|上课节次|课节)$/.test(label)) columns.sections = col
				if (/^(?:课表信息|课程信息|课程安排|课程详情)$/.test(label)) columns.info = col
				col += getSpan(cell, 'colspan')
			}
			if (columns.day !== undefined && columns.sections !== undefined && columns.info !== undefined) return { rows: table.rows.slice(row + 1), columns }
		}
	}
	return null
}

const isPractice = cells => cells.length === 1 && /^(?:实践|其[它他])课程\s*[:：]/.test(toText(cells[0].html)) && getSpan(cells[0], 'colspan') > 1

/** 列表版：星期 / 节次 / 课表信息 三列。 */
export function parseZhengfangList(list) {
	const rows = list.rows.filter(cells => !isPractice(cells))
	const grid = toGrid(rows), drafts = [], { columns } = list
	grid.forEach((slots, r) => {
		if (slots.marker) return
		const info = slots[columns.info]
		if (!info || info.row !== r) return
		const infoText = toText(info.cell.html)
		if (!infoText && !/title\s*=/i.test(info.cell.html)) return
		if (/^(?:暂无(?:课程|课表|数据)|无课|无课程|--?)[。！]?\s*$/.test(infoText)) return
		const dayText = slots[columns.day] ? toText(slots[columns.day].cell.html) : ''
		const sectionText = slots[columns.sections] ? toText(slots[columns.sections].cell.html) : ''
		const sections = parseSections(sectionText)
		const only = sections.runs[0]
		if (sections.runs.length === 1 && only.start === only.end && info.rowspan > 1) only.end += info.rowspan - 1
		const blocks = ['timetable_con', 'kbcontent', 'course-item'].map(name => elementsByClass(info.cell.html, 'div', name)).find(found => found.length)
		for (const block of blocks || [{ html: info.cell.html, open: '' }]) {
			drafts.push(...readBlock(block.html, { day: parseWeekday(dayText), dayText, sections: sections.runs, inferred: sections.inferred, sectionText, preferRow: true, source: SOURCE }, getAttr(block.open, 'title')))
		}
	})
	return { drafts, notices: grid.overlap ? ['课表里有重叠的合并单元格，请仔细核对'] : [] }
}

export function readPractice(tables) {
	const notices = []
	for (const table of tables) {
		for (const cells of table.rows) {
			if (!isPractice(cells)) continue
			const note = '以下课程没有固定上课时间，未加入课表：' + toText(cells[0].html).replace(/^[^:：]*[:：]\s*/, '').replace(/\s+/g, ' ').replace(/[;；\s]+$/, '')
			if (!notices.includes(note)) notices.push(note)
		}
	}
	return notices
}

/** 表头里找到每一列对应的星期。返回 { header, days: { 列号: 星期 } }。 */
export function findWeekHeader(rows, minimum = 2) {
	const grid = toGrid(rows)
	for (let r = 0; r < Math.min(grid.length, 12); r++) {
		const days = {}
		let named = 0
		grid[r].forEach((slot, col) => {
			const label = slot && slot.col === col ? compact(slot.cell.html) : ''
			const day = /^\d+$/.test(label) ? 0 : parseWeekday(label)
			if (!day) return
			days[col] = day
			if (/^(?:周|星期|礼拜)/.test(label)) named++
		})
		// 只写“一、二、三”的表头要凑够五天才算数。
		const count = Object.keys(days).length
		if (count >= minimum && (named || count >= 5)) return { grid, header: r, days }
	}
	return null
}

/** 某一行的节次：看前三列，“08:00”之类的钟点不算。 */
export function rowSections(slots, days) {
	for (let col = 0; col < Math.min(3, slots.length); col++) {
		if (!slots[col] || days[col]) continue
		const sectionText = toLines(slots[col].cell.html).join(' ')
		const sections = parseSections(sectionText)
		if (sections.runs.length) return { sections: sections.runs, inferred: sections.inferred, sectionText }
	}
	return { sections: [], inferred: false, sectionText: '' }
}

/** 单元格跨行时，节次取首行到末行。 */
export function spanSections(grid, slot, days) {
	const first = rowSections(grid[slot.row], days)
	if (slot.rowspan <= 1 || first.sections.length !== 1) return first
	const last = rowSections(grid[Math.min(grid.length - 1, slot.row + slot.rowspan - 1)], days)
	const end = last.sections.length ? last.sections[last.sections.length - 1].end : first.sections[0].end + slot.rowspan - 1
	return { ...first, sections: [{ start: first.sections[0].start, end: Math.max(first.sections[0].end, end) }] }
}

/** 表格版：横向为星期，纵向为节次。 */
export function parseZhengfangGrid(table) {
	const found = findWeekHeader(table.rows, 1)
	if (!found) throw new Error('没有在表格里找到星期表头')
	const { grid, header, days } = found, drafts = []
	for (let r = header + 1; r < grid.length; r++) {
		grid[r].forEach((slot, col) => {
			if (!slot || slot.row !== r || slot.col !== col || !days[col]) return
			const html = slot.cell.html, titleText = getAttr(slot.cell.open, 'title')
			if (!toText(html) && !titleText) return
			const context = { day: days[col], ...spanSections(grid, slot, days), source: SOURCE }
			const blocks = ['timetable_con', 'kbcontent'].map(name => elementsByClass(html, 'div', name)).find(list => list.length)
				|| separateDivs(html)
			if (blocks) {
				for (const block of blocks) drafts.push(...trimCampus(readBlock(block.html, context, getAttr(block.open, 'title')), block.html))
				return
			}
			// 旧版正方没有课程块，同格多门课之间空一行。
			const groups = html.split(/(?:<br\s*\/?>\s*){2,}/i).filter(part => toText(part))
			for (const group of groups.length ? groups : [html]) {
				if (toLines(group).length < 2 && !titleText && !/title\s*=/i.test(group)) continue
				drafts.push(...trimCampus(readBlock(group, context, groups.length > 1 ? '' : titleText), group))
			}
		})
	}
	return { drafts, notices: grid.overlap ? ['课表里有重叠的合并单元格，请仔细核对'] : [] }
}

// 从网页复制来的表格可能丢了样式名；格子里并列的几个 div 各有上课时间，就是几门课。
function separateDivs(html) {
	const divs = elementsByClass(html, 'div', '')
	return divs.length > 1 && divs.every(div => toLines(div.html).some(isTimeLine)) ? divs : null
}

// 表格版把校区写在地点前面：“钱塘校区 创新楼130”。
function trimCampus(drafts, html) {
	if (/校区\s*[:：]/.test(toText(html))) return drafts
	return drafts.map(draft => ({ ...draft, room: draft.room.replace(/^\S*校区\s+(?=\S)/, '') }))
}
