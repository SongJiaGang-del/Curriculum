// 普通表格（Excel、网页通用表格）：横向为星期，纵向为节次。
import { tidy, toText } from './html.js'
import { makeDrafts, parseSections, parseWeekday, readLabels, readPlainLines } from './fields.js'

const MAX_EXCEL = 10 * 1024 * 1024

function readCell(value, context) {
	const text = tidy(value)
	if (/@/.test(text)) {
		// 课程@教师@教室@周次@节次，空着的字段保留位置。
		return text.split(/\n|；|;|\|/).map(item => item.trim()).filter(Boolean).flatMap(item => {
			const [name, teacher, room, weekText, sectionText] = item.split('@').map(part => part.trim())
			const own = parseSections(sectionText)
			return makeDrafts({ name, teacher, room, day: context.day, sections: own.runs.length ? own.runs : context.sections, inferred: own.runs.length ? own.inferred : context.inferred, sectionText: sectionText || context.sectionText, weekText, raw: item, source: context.source })
		})
	}
	return text.split(/\n\s*\n|；|;|\n\s*[-—_=]{3,}\s*\n/).filter(part => part.trim()).flatMap(part => {
		const { fields } = readLabels(part)
		if (fields.name || fields.weeks) {
			const own = parseSections(fields.sections || '')
			return makeDrafts({ name: fields.name || part.split('\n')[0], teacher: fields.teacher, room: fields.room, day: context.day, sections: own.runs.length ? own.runs : context.sections, inferred: context.inferred, sectionText: fields.sections || context.sectionText, weekText: fields.weeks, raw: part, source: context.source })
		}
		return readPlainLines(part.split('\n'), context)
	})
}

/** cells[行][列] = { text, rowspan }；被合并覆盖的位置为 null。 */
export function parseMatrix(cells, source) {
	let header = -1, days = {}
	for (let r = 0; r < Math.min(cells.length, 12) && header < 0; r++) {
		const found = {}
		cells[r].forEach((cell, col) => {
			const label = String(cell?.text ?? '').replace(/\s+/g, '')
			const day = parseWeekday(label)
			if (day && !/^\d$/.test(label)) found[col] = day
		})
		if (Object.keys(found).length) { header = r; days = found }
	}
	if (header < 0) throw new Error('没有找到星期表头。第一行需要写周一、周二……周日')
	const labelOf = r => {
		for (let col = 0; col < 3; col++) {
			if (days[col] || !cells[r]?.[col]) continue
			const sections = parseSections(cells[r][col].text)
			if (sections.runs.length) return { sections: sections.runs, inferred: sections.inferred, sectionText: tidy(cells[r][col].text) }
		}
		return { sections: [], inferred: false, sectionText: '' }
	}
	const drafts = []
	for (let r = header + 1; r < cells.length; r++) {
		for (const col of Object.keys(days).map(Number)) {
			const cell = cells[r][col]
			if (!cell || !tidy(cell.text)) continue
			const context = { day: days[col], ...labelOf(r), source }
			if (cell.rowspan > 1 && context.sections.length === 1) {
				const last = labelOf(r + cell.rowspan - 1).sections
				context.sections = [{ start: context.sections[0].start, end: last.length ? last[last.length - 1].end : context.sections[0].end + cell.rowspan - 1 }]
			}
			drafts.push(...readCell(cell.text, context))
		}
	}
	return joinRows(drafts)
}

// 按节逐行填写的表格，同一门课会连续出现几行，合成一条。
function joinRows(drafts) {
	const result = []
	const key = item => [item.name, item.teacher, item.room, item.day, item.weeks.join(',')].join('|')
	for (const item of drafts.slice().sort((a, b) => a.day - b.day || a.startSection - b.startSection)) {
		const previous = result.find(other => key(other) === key(item) && item.startSection && other.endSection >= item.startSection - 1 && other.startSection <= item.startSection)
		if (previous) previous.endSection = Math.max(previous.endSection, item.endSection)
		else result.push(item)
	}
	return result
}

export function tableToMatrix(table, toGrid) {
	return toGrid(table.rows).map((slots, r) => Array.from(slots, (slot, col) => slot && slot.row === r && slot.col === col
		? { text: toText(slot.cell.html), rowspan: slot.rowspan } : null))
}

export function parseWorkbook(XLSX, buffer) {
	const size = buffer?.byteLength ?? 0
	if (!size) throw new Error('文件是空的')
	if (size > MAX_EXCEL) throw new Error('文件超过 10MB，请只保留课表工作表')
	const book = XLSX.read(buffer, { type: 'array' })
	const errors = []
	// 学校导出的文件常把说明放在第一张表，逐张找能读出课程的那张。
	for (const name of book.SheetNames || []) {
		const sheet = book.Sheets[name]
		const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, raw: false, defval: '', blankrows: true })
		const cells = rows.map(row => Array.from(row, text => ({ text: String(text ?? ''), rowspan: 1 })))
		const offset = sheet['!ref'] ? XLSX.utils.decode_range(sheet['!ref']).s : { r: 0, c: 0 }
		for (const { s, e } of sheet['!merges'] || []) {
			for (let r = s.r; r <= e.r; r++) for (let c = s.c; c <= e.c; c++) if ((r !== s.r || c !== s.c) && cells[r - offset.r]) cells[r - offset.r][c - offset.c] = null
			const origin = cells[s.r - offset.r]?.[s.c - offset.c]
			if (origin) origin.rowspan = e.r - s.r + 1
		}
		try {
			const drafts = parseMatrix(cells, 'excel')
			if (drafts.length) return drafts
			errors.push(new Error('表格里没有课程'))
		} catch (error) { errors.push(error) }
	}
	throw errors[0] || new Error('文件里没有工作表')
}
