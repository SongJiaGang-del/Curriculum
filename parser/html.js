// 极简 HTML 读取：只认识表格和带 class 的块。小程序与 App 逻辑层都没有 DOMParser。

const MAX_HTML = 5 * 1024 * 1024
const ATTRS = '(?:"[^"]*"|\'[^\']*\'|[^\'">])*'

/** 全部匹配。App 逻辑层的旧引擎没有 String.matchAll。 */
export function findAll(text, pattern) {
	const regex = new RegExp(pattern.source, pattern.flags.includes('g') ? pattern.flags : pattern.flags + 'g'), found = []
	for (let match = regex.exec(text); match; match = regex.exec(text)) {
		found.push(match)
		if (match[0] === '') regex.lastIndex++
	}
	return found
}

export function cleanSource(html) {
	const text = String(html || '').trim()
	if (!text) throw new Error('没有内容，请粘贴课表 HTML')
	if (text.length > MAX_HTML) throw new Error('内容过大，请只复制课表表格')
	// 教务页面常把旧模板留在注释里，先去掉，免得读出两份课程。
	return text.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style|noscript)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '')
}

export function decodeEntities(text) {
	return String(text ?? '')
		.replace(/&#(?:x([\da-f]+)|(\d+));/gi, (_, hex, dec) => {
			const code = parseInt(hex || dec, hex ? 16 : 10)
			return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : ''
		})
		.replace(/&nbsp;/gi, ' ').replace(/&quot;/gi, '"').replace(/&apos;/gi, "'")
		.replace(/&lt;/gi, '<').replace(/&gt;/gi, '>').replace(/&amp;/gi, '&')
}

export function getAttr(openTag, name) {
	const match = String(openTag || '').match(new RegExp('\\s' + name + '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\'|([^\\s>]+))', 'i'))
	return match ? match[1] ?? match[2] ?? match[3] ?? '' : ''
}

export function hasClass(openTag, name) {
	return getAttr(openTag, 'class').split(/\s+/).includes(name)
}

// 转为纯文本。源码里的换行只是空白，换行类标签才是换行；图标字体与零宽字符去掉。
export function toText(html) {
	return tidy(decodeEntities(String(html ?? '')
		.replace(/\s+/g, ' ')
		.replace(/<hr\b[^>]*>/gi, '\n-----\n')
		.replace(/<br\s*\/?>|<p\b[^>]*>|<\/(?:div|p|h[1-6]|li|tr)>/gi, '\n')
		.replace(/<[^>]*>/g, '')))
}

// title 属性、Excel 单元格这类本来就是文本的内容：换行保留。
export function tidy(text) {
	return String(text ?? '')
		.replace(/\r\n?/g, '\n')
		.replace(/[\u200b-\u200d\ufeff\ue000-\uf8ff]/g, '')
		.replace(/[\u00a0\u3000]/g, ' ')
		.trim()
}

export function toLines(html) {
	return toText(html).split('\n').map(line => line.replace(/\s+/g, ' ').trim()).filter(Boolean)
}

export const compact = html => toText(html).replace(/\s+/g, '')

// 一遍扫描得到全部表格（含嵌套），未闭合的单元格和行按浏览器规则自动闭合。
export function parseTables(html) {
	const source = String(html || '')
	const pattern = new RegExp('<(/?)(table|tr|td|th)(?=[\\s>/])' + ATTRS + '>', 'gi')
	const done = [], stack = []
	let unclosed = false, match
	const closeCell = (table, end) => {
		if (!table.cell) return
		table.cell.html = source.slice(table.cell.start, end)
		table.cell = null
	}
	const closeRow = (table, end) => { closeCell(table, end); table.row = null }
	while ((match = pattern.exec(source))) {
		const closing = match[1] === '/', tag = match[2].toLowerCase(), at = match.index, after = pattern.lastIndex
		if (tag === 'table') {
			if (!closing) {
				if (stack.length >= 32) throw new Error('表格嵌套过深，请只复制课表区域')
				stack.push({ open: match[0], start: at, rows: [], row: null, cell: null })
				continue
			}
			const table = stack.pop()
			if (!table) continue
			closeRow(table, at)
			table.html = source.slice(table.start, after)
			done.push(table)
			if (done.length > 256) throw new Error('表格数量过多，请只复制课表区域')
			continue
		}
		const table = stack[stack.length - 1]
		if (!table) continue
		if (tag === 'tr') {
			closeRow(table, at)
			if (!closing) table.rows.push(table.row = [])
			continue
		}
		closeCell(table, at)
		if (closing) continue
		if (!table.row) table.rows.push(table.row = [])
		table.cell = { tag, open: match[0], start: after, html: '' }
		table.row.push(table.cell)
	}
	if (stack.length) unclosed = true
	// 源码顺序，外层在前。
	done.sort((a, b) => a.start - b.start)
	return { tables: done, unclosed }
}

export function getSpan(cell, name) {
	const value = getAttr(cell.open, name).trim()
	if (!value) return 1
	const span = Number(value)
	if (!Number.isInteger(span) || span < 1 || span > 1000) throw new Error('表格合并跨度无效（' + name + '="' + value.slice(0, 12) + '"），请复制完整课表')
	return span
}

// 展开 rowspan / colspan。返回 grid[行][列] = { cell, row, col, rowspan, colspan }，row/col 是原始格子的位置。
export function toGrid(rows) {
	const grid = rows.map(() => [])
	let overlap = false
	rows.forEach((cells, r) => {
		// 正方列表用单独一格 rowspan="0" 表示当天没课，不能向下延伸。
		if (cells.length === 1 && getAttr(cells[0].open, 'rowspan').trim() === '0') {
			grid[r].marker = true
			return
		}
		let col = 0
		for (const cell of cells) {
			while (grid[r][col]) col++
			const rowspan = getSpan(cell, 'rowspan'), colspan = getSpan(cell, 'colspan')
			const slot = { cell, row: r, col, rowspan, colspan }
			for (let y = r; y < Math.min(rows.length, r + rowspan); y++) {
				for (let x = col; x < col + colspan; x++) {
					if (grid[y][x]) overlap = true
					else grid[y][x] = slot
				}
			}
			col += colspan
		}
	})
	grid.overlap = overlap
	return grid
}

// 取出带指定 class 的块（按标签配对，支持嵌套同名标签）。
export function elementsByClass(html, tag, className) {
	const source = String(html || ''), found = []
	const pattern = new RegExp('<(/?)' + tag + '(?=[\\s>/])' + ATTRS + '>', 'gi')
	let match, depth = 0, current = null
	while ((match = pattern.exec(source))) {
		if (match[1] !== '/') {
			if (current) depth++
			else if (!className || hasClass(match[0], className)) { current = { open: match[0], from: pattern.lastIndex }; depth = 1 }
		} else if (current && --depth === 0) {
			found.push({ open: current.open, html: source.slice(current.from, match.index) })
			current = null
		}
	}
	return found
}
