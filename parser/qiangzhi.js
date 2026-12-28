// 强智教务。课表页 xskb_list.do 的 #kbtable，每格 div.kbcontent 里是完整信息，
// 同格的 kbcontent1 是缩略副本；页面还有第二个 #kbtable（页脚周次表），靠星期表头排除。
import { toIsoDate } from '../utils/dates.js'
import { decodeEntities, elementsByClass, findAll, getAttr, tidy, toLines, toText } from './html.js'
import { cleanName, makeDrafts, parseSections, readBlock } from './fields.js'
import { findWeekHeader, spanSections } from './zhengfang.js'

const SOURCE = 'qiangzhi'

export function findQiangzhiTable(tables) {
	const candidates = tables.filter(table => findWeekHeader(table.rows, 5))
	return candidates.find(table => /kbcontent/i.test(table.html)) || candidates[0] || null
}

// <font title="老师">张三</font>：强智用 title 标明每一项是什么。
function titledFields(html) {
	const fields = {}
	for (const match of findAll(html, /<(font|span)\b[^>]*\btitle\s*=[^>]*>([\s\S]*?)<\/\1>/gi)) {
		const title = decodeEntities(getAttr(match[0].match(/^<[^>]*>/)[0], 'title')).replace(/\s+/g, '')
		const value = toText(match[2]).replace(/\s+/g, ' ')
		const key = /周次/.test(title) ? 'time' : /^(?:老师|教师|任课教师|授课教师)$/.test(title) ? 'teacher'
			: /^(?:教室|上课地点|地点)$/.test(title) ? 'room' : /^(?:教学楼|楼)$/.test(title) ? 'building'
				: /^(?:课程名称|课程名|课程)$/.test(title) ? 'name' : ''
		if (key && value && !fields[key]) fields[key] = value
	}
	return fields
}

function readGroup(html, context) {
	const fields = titledFields(html)
	if (!fields.time) return readBlock(html, context)
	const own = /节/.test(fields.time) ? parseSections(fields.time) : { runs: [] }
	const room = fields.building && fields.room && !fields.room.includes(fields.building) ? fields.building + ' ' + fields.room : fields.room || fields.building
	const intro = toLines(html.split(/<(?:font|span)\b[^>]*\btitle\s*=/i)[0])
	return makeDrafts({
		name: fields.name || cleanName(intro[0]), teacher: String(fields.teacher || '').replace(/^任课教师[:：]/, ''), room,
		day: context.day, sections: own.runs.length ? own.runs : context.sections, inferred: own.runs.length ? own.inferred : context.inferred,
		sectionText: own.runs.length ? fields.time : context.sectionText,
		weekText: fields.time, raw: toText(html), source: SOURCE
	})
}

export function parseQiangzhi(table) {
	const { grid, header, days } = findWeekHeader(table.rows, 1) || {}
	if (!grid) throw new Error('没有在表格里找到星期表头')
	const drafts = [], notices = grid.overlap ? ['课表里有重叠的合并单元格，请仔细核对'] : []
	for (let r = header + 1; r < grid.length; r++) {
		const first = grid[r][0] ? toText(grid[r][0].cell.html) : ''
		if (/^备注/.test(first)) {
			const note = grid[r].filter((slot, i) => slot && slot.row === r && slot.col === i).map(slot => toText(slot.cell.html)).join(' ').replace(/^备注\s*[:：]?\s*/, '').replace(/\s+/g, ' ').trim()
			if (note) notices.push('课表备注（未加入课表）：' + note)
			continue
		}
		grid[r].forEach((slot, col) => {
			if (!slot || slot.row !== r || slot.col !== col || !days[col]) return
			const html = slot.cell.html
			if (!toText(html)) return
			const context = { day: days[col], ...spanSections(grid, slot, days), source: SOURCE }
			let blocks = elementsByClass(html, 'div', 'kbcontent')
			if (!blocks.some(block => toText(block.html))) blocks = elementsByClass(html, 'div', 'kbcontent1')
			for (const block of blocks.length ? blocks : [{ html }]) {
				// 同一时间的多门课用一串横线或 <hr> 隔开。
				for (const group of block.html.split(/<hr\b[^>]*>|(?:<br\s*\/?>\s*)?[-—_=]{5,}(?:\s*<br\s*\/?>)?/i)) {
					if (toLines(group).length < 2) continue
					drafts.push(...readGroup(group, context))
				}
			}
		})
	}
	return { drafts, notices }
}

/** 教学周历 jxzl_query：第一行第一个带日期 title 的格子就是开学周。 */
export function parseQiangzhiCalendar(tables) {
	for (const table of tables) {
		for (const cells of table.rows) {
			if (!/^第?1周?$/.test(toText(cells[0]?.html).replace(/\s+/g, ''))) continue
			for (const cell of cells) {
				const match = tidy(getAttr(cell.open, 'title')).match(/^(\d{4})[年-](\d{1,2})[月-](\d{1,2})日?$/)
				if (match) return toIsoDate(match[1], match[2], match[3])
			}
		}
	}
	return ''
}

