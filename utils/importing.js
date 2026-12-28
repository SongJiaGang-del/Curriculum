// 导入过程中各页面共用的草稿。只放在内存里，保存后清空。
import { reactive } from 'vue'
import * as XLSX from 'xlsx'
import { parseExcel, parseHtml, SOURCE_NAMES } from '../parser/index.js'
import { newId } from './courses.js'
import { utf8 } from './files.js'
import { isBackupText, isShareText, parseShareText } from './transfer.js'

export const draft = reactive({ result: null, backup: '' })

export function receive(result) {
	draft.result = {
		name: '', ...result,
		label: SOURCE_NAMES[result.source] || '导入的内容',
		courses: result.courses.map(course => ({ ...course, id: newId(), weeks: course.weeks || [], issues: course.issues || [] }))
	}
}

/** 认出粘贴的是什么；返回接下来要去的页面。 */
export function receiveText(text) {
	const value = String(text || '').trim()
	if (!value) throw new Error('还没有粘贴内容')
	if (isBackupText(value)) { draft.backup = value; return '/pages/settings/backup?restore=1' }
	if (isShareText(value)) receive(parseShareText(value))
	else if (/<(?:table|tr|td)\b/i.test(value)) receive(parseHtml(value))
	else throw new Error('没有认出课表。请粘贴同学分享的课表文字，或课表网页的内容')
	return '/pages/import/review'
}

export function receiveFile(buffer, name = '') {
	const head = new Uint8Array(buffer.slice(0, 64)), start = String.fromCharCode(...head).replace(/^\u00ef\u00bb\u00bf/, '').trim()
	// 前 64 字节按单字节看，“【”是 e3 80 90。
	if (/^(?:[{<]|\u00e3\u0080\u0090)/.test(start) || /\.(?:json|txt|html?)$/i.test(name)) return receiveText(utf8(buffer))
	receive(parseExcel(XLSX, buffer))
	return '/pages/import/review'
}
