// 分享与备份。分享用普通文字：没装软件的同学也看得懂，粘贴回来又能原样读取。
import { WEEKDAYS, isoOf, parseIso } from './dates.js'
import { cleanCourse } from './courses.js'
import { cleanSchedule } from './storage.js'
import { validateClassTimes } from './times.js'
import { formatWeeks, parseWeekText } from './weeks.js'

const field = value => String(value || '').replace(/\s*[|｜]\s*/g, '／').replace(/\s+/g, ' ').trim()

export function toShareText(schedule) {
	const lines = schedule.courses.slice().sort((a, b) => a.day - b.day || a.startSection - b.startSection || (a.weeks[0] || 0) - (b.weeks[0] || 0)).map(course => {
		const sections = course.startSection === course.endSection ? course.startSection : course.startSection + '-' + course.endSection
		return [WEEKDAYS[course.day - 1] + ' ' + sections + '节 ' + formatWeeks(course.weeks), field(course.name), field(course.teacher), field(course.room)].join(' | ').replace(/(?: \| )+$/, '')
	})
	const head = '【课表】' + field(schedule.name) + '（共 ' + lines.length + ' 条' + (parseIso(schedule.termStart) ? '，' + schedule.termStart + ' 开学' : '') + '）'
	return [head, ...lines, '复制全部文字，在课表软件里选「导入 - 粘贴内容」即可添加'].join('\n')
}

export const isShareText = text => /【课表】/.test(String(text || '')) && !/<table/i.test(text)

export function parseShareText(input) {
	const text = String(input || '').replace(/\r\n?/g, '\n')
	const head = text.match(/【课表】(.*)（共\s*(\d+)\s*条(?:[，,]\s*(\d{4}-\d{2}-\d{2})\s*开学)?）/)
	if (!head) throw new Error('分享内容不完整，请从「【课表】」开始完整复制')
	const courses = [], bad = []
	for (const line of text.slice(head.index + head[0].length).split('\n')) {
		const match = line.trim().match(/^周([一二三四五六日天])\s*(\d{1,2})(?:-(\d{1,2}))?节\s*([^|｜]*)[|｜](.*)$/)
		if (!match) { if (/^周[一二三四五六日天]\s*\d/.test(line.trim())) bad.push(line.trim()); continue }
		const [name = '', teacher = '', room = ''] = match[5].split(/[|｜]/).map(part => part.trim())
		try {
			courses.push({ ...cleanCourse({ name, teacher, room, day: '一二三四五六日'.indexOf(match[1].replace('天', '日')) + 1, startSection: match[2], endSection: match[3] || match[2], weeks: parseWeekText(match[4]), source: 'share' }), issues: [] })
		} catch (error) { bad.push(line.trim()) }
	}
	if (!courses.length) throw new Error('分享内容里没有读到课程，请完整复制后重试')
	const notices = []
	if (bad.length) notices.push('有 ' + bad.length + ' 行没读懂：' + bad.join('；').slice(0, 200))
	if (Number(head[2]) !== courses.length + bad.length) notices.push('分享时共 ' + head[2] + ' 条，这里只有 ' + (courses.length + bad.length) + ' 条，文字可能没有复制完整')
	return { name: head[1].trim(), courses, notices, termStart: parseIso(head[3]) ? head[3] : '', classTimes: [], source: 'share' }
}

export const toBackupText = data => JSON.stringify(data)
export const backupFileName = (date = new Date()) => '课表备份-' + isoOf(date) + '.json'
export const isBackupText = text => /^\s*\{[\s\S]*"app"\s*:\s*"curriculum"/.test(String(text || ''))

/** 读备份；只接受本软件的格式，坏条目会计数。 */
export function parseBackup(text) {
	let raw
	try { raw = JSON.parse(String(text || '').replace(/^\uFEFF/, '').trim()) } catch (error) { throw new Error('备份内容不完整，请重新选择文件或完整复制') }
	if (raw?.app !== 'curriculum' || !Array.isArray(raw.schedules)) throw new Error('这不是课表软件的备份')
	if (Number(raw.version) > 3) throw new Error('这份备份来自更新的版本，请先更新软件')
	let dropped = 0
	const schedules = raw.schedules.map(item => { const result = cleanSchedule(item); dropped += result.dropped; return result.schedule })
	if (!schedules.length) throw new Error('备份里没有课表')
	return {
		schedules, dropped,
		activeId: schedules.some(item => item.id === raw.activeId) ? raw.activeId : schedules[0].id,
		classTimes: validateClassTimes(raw.classTimes) ? null : raw.classTimes.map((slot, i) => ({ section: i + 1, start: slot.start, end: slot.end })),
		rule: raw.rule && typeof raw.rule === 'object' ? raw.rule : null,
		schools: Array.isArray(raw.schools) ? raw.schools.filter(item => item?.id && item?.name && /^https?:\/\//.test(item?.url)) : [],
		theme: ['auto', 'light', 'dark'].includes(raw.theme) ? raw.theme : '',
		exportedAt: String(raw.exportedAt || '').slice(0, 10),
		count: schedules.reduce((sum, item) => sum + item.courses.length, 0)
	}
}

// ---------- 日历文件（网页版的提醒方式） ----------

const icsText = value => String(value || '').replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1')
const pad = number => String(number).padStart(2, '0')
const local = date => date.getFullYear() + pad(date.getMonth() + 1) + pad(date.getDate()) + 'T' + pad(date.getHours()) + pad(date.getMinutes()) + '00'
const utc = date => date.toISOString().replace(/[-:]|\.\d+/g, '')

// 每行不超过 75 字节，按字符边界折行。
function fold(line) {
	let result = '', size = 0
	for (const ch of line) {
		const code = ch.codePointAt(0), bytes = code < 128 ? 1 : code < 2048 ? 2 : code < 65536 ? 3 : 4
		if (size + bytes > 73) { result += '\r\n '; size = 1 }
		result += ch
		size += bytes
	}
	return result
}

/** cancelled 时生成同样 UID 的取消文件，导入后日历会撤掉之前的日程。 */
export function toIcs(items, lead, { cancelled = false, now = new Date() } = {}) {
	const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Curriculum//Timetable//ZH', 'CALSCALE:GREGORIAN', 'METHOD:' + (cancelled ? 'CANCEL' : 'PUBLISH'), 'X-WR-CALNAME:课表提醒']
	for (const item of items) {
		lines.push('BEGIN:VEVENT', 'UID:' + item.uid + '@curriculum', 'DTSTAMP:' + utc(now), 'SEQUENCE:' + (cancelled ? 1 : 0), 'DTSTART:' + local(item.start), 'DTEND:' + local(item.end), 'SUMMARY:' + icsText(item.title))
		if (item.room) lines.push('LOCATION:' + icsText(item.room))
		if (item.teacher) lines.push('DESCRIPTION:' + icsText(item.teacher))
		if (cancelled) lines.push('STATUS:CANCELLED')
		else lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:-PT' + lead + 'M', 'DESCRIPTION:' + icsText(item.title), 'END:VALARM')
		lines.push('END:VEVENT')
	}
	return lines.concat('END:VCALENDAR').map(fold).join('\r\n') + '\r\n'
}
