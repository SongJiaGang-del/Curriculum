// Run: node --experimental-vm-modules tests/utils-regression.mjs
// Exercises current utility modules with in-memory storage/FileReader; not browser acceptance.
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import vm from 'node:vm'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const XLSX = createRequire(import.meta.url)('xlsx')
const storage = new Map()
const clone = value => value === undefined ? undefined : JSON.parse(JSON.stringify(value))
const context = vm.createContext({
	console, Date, setTimeout, clearTimeout,
	uni: {
		getStorageSync: key => clone(storage.get(key)),
		setStorageSync: (key, value) => storage.set(key, clone(value)),
		removeStorageSync: key => storage.delete(key)
	},
	FileReader: class {
		readAsArrayBuffer(file) { this.result = file.buffer; this.onload() }
	}
})
const modules = new Map()
async function load(file) {
	if (modules.has(file)) return modules.get(file)
	const module = new vm.SourceTextModule(await fs.readFile(file, 'utf8'), { context, identifier: file })
	modules.set(file, module)
	await module.link(async (specifier, owner) => {
		if (specifier === 'xlsx') {
			if (!modules.has('xlsx')) modules.set('xlsx', new vm.SyntheticModule(Object.keys(XLSX), function () {
				for (const key of Object.keys(XLSX)) this.setExport(key, XLSX[key])
			}, { context }))
			return modules.get('xlsx')
		}
		const target = path.resolve(path.dirname(owner.identifier), specifier + (path.extname(specifier) ? '' : '.js'))
		return load(target)
	})
	return module
}
async function api(file) {
	const module = await load(path.join(root, 'utils', file))
	if (module.status !== 'evaluated') await module.evaluate()
	return module.namespace
}
const week = await api('weeks.js')
const parse = await api('parse.js')
const dates = await api('date.js')
const timetable = await api('timetable.js')
const results = []
async function check(name, run) {
	try { await run(); results.push({ name, status: 'PASS' }) }
	catch (error) { results.push({ name, status: 'FAIL', error: error.message }); console.error(name, error.stack) }
}
const plain = value => JSON.parse(JSON.stringify(value))
const range = (start, end) => Array.from({ length: end - start + 1 }, (_, i) => start + i)

for (const text of ['5周', '第5周', '5', '第５周']) {
	await check('single week: ' + text, () => assert.deepEqual(plain(week.parseWeekText(text)), [5]))
}
await check('blank defaults only', () => assert.deepEqual(plain(week.parseWeekText('  ')), range(1, 16)))
await check('compact range union', () => assert.deepEqual(plain(week.parseWeekText('1-2,4-10,13-16周')), [1,2,4,5,6,7,8,9,10,13,14,15,16]))
await check('duplicate weeks deduplicate', () => assert.deepEqual(plain(week.parseWeekText('2,1,2,1-3周')), [1,2,3]))
await check('segment odd/even', () => assert.deepEqual(plain(week.parseWeekText('1-8周(单),9-16周(双)')), [1,3,5,7,10,12,14,16]))
await check('shared parity compact list', () => assert.deepEqual(plain(week.parseWeekText('1-4,7-10周(单)')), [1,3,7,9]))
await check('explicit unfiltered segment retained', () => assert.deepEqual(plain(week.parseWeekText('1-4周,7-10周(双)')), [1,2,3,4,8,10]))
await check('unlimited round trip', () => assert.deepEqual(plain(week.parseWeekText(week.formatWeeksText([]))), []))
for (const text of ['abc', '0周', '61周', '9-2周', '1.5周', '1-4周xyz', '1,,3周', '2周(单)']) {
	await check('reject invalid weeks: ' + text, () => assert.throws(() => week.parseWeekText(text)))
}
await check('numeric zero is invalid, not empty', () => assert.throws(()=>week.parseWeekText(0)))
await check('markup-only value is invalid, not empty', () => assert.throws(()=>week.parseWeekText('<br>')))
for (const weeks of [[5], [1,2,4,5,6,7,8,9,10,13,14,15,16], [1,3,5,7,9,11,13,15], [2,4], [1,4,7,10], range(1,60)]) {
	await check('lossless display: ' + weeks.join(','), () => assert.deepEqual(plain(week.parseWeekText(week.formatWeeksText(weeks))), weeks))
}

const courses = [
	{ name: '课程甲', teacher: '张老师', room: 'A101', day: 1, startSection: 1, endSection: 2, weeks: range(1,8) },
	{ name: '课程乙', teacher: '李老师', room: 'B202', day: 1, startSection: 1, endSection: 2, weeks: range(9,16) },
	{ name: '课程丙', teacher: '王老师', room: 'C303', day: 3, startSection: 3, endSection: 5, weeks: [1,2,4,5,6,7,8,9,10,13,14,15,16] },
	{ name: '课程丁', teacher: '赵老师', room: 'D404', day: 7, startSection: 10, endSection: 12, weeks: [1,3,5,7,9,11,13,15] }
]
const header = ['节次', '周一', '周二', '周三', '周四', '周五', '周六', '周日']
const cell = c => `${c.name}@${c.teacher}@${c.room}@${week.formatWeeksText(c.weeks)}@${c.startSection}-${c.endSection}节`
const matrix = [header, ['1-2节', cell(courses[0]) + ';' + cell(courses[1]), '', '', '', '', '', ''], ['3-5节', '', '', cell(courses[2]), '', '', '', ''], ['10-12节', '', '', '', '', '', '', cell(courses[3])]]
const toHtml = rows => '<table>' + rows.map((row, r) => '<tr>' + row.map(v => `<${r ? 'td' : 'th'}>${v}</${r ? 'td' : 'th'}>`).join('') + '</tr>').join('') + '</table>'
const fields = list => plain(list).map(({ name,teacher,room,day,startSection,endSection,weeks }) => ({ name,teacher,room,day,startSection,endSection,weeks }))
await check('generic HTML baseline', () => assert.deepEqual(fields(parse.parseHtmlToCourses(toHtml(matrix))), courses))
await check('generic HTML br delimiter', () => assert.deepEqual(fields(parse.parseHtmlToCourses(toHtml(matrix).replace(';', '<br>'))), courses))
await check('generic HTML compact week ranges', () => assert.deepEqual(fields(parse.parseHtmlToCourses(toHtml(matrix).replace('1-2、4-10、13-16周', '1-2,4-10,13-16周'))), courses))
async function excel(rows) {
	const workbook = XLSX.utils.book_new()
	XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(rows), '课表')
	const buffer = XLSX.write(workbook, { type: 'array', bookType: 'xlsx' })
	return parse.parseExcelFileToCourses({ file: { buffer, size: buffer.byteLength } })
}
await check('Excel baseline workbook', async () => assert.deepEqual(fields(await excel(matrix)), courses))
await check('Excel empty teacher keeps positions', async () => assert.deepEqual(fields(await excel([header, ['1', '空教师@@A102@9-16周@3-4节']])), [{ name:'空教师',teacher:'',room:'A102',day:1,startSection:3,endSection:4,weeks:range(9,16) }]))
await check('Excel empty room keeps positions', async () => assert.deepEqual(fields(await excel([header, ['1', '空教室@李老师@@5周@3-4节']])), [{ name:'空教室',teacher:'李老师',room:'',day:1,startSection:3,endSection:4,weeks:[5] }]))
await check('Excel invalid weeks fail import', async () => assert.rejects(excel([header, ['1', '异常课@@@abc@1-2节']]), /周次/))

const courseBlock = (c, system, combined = false) => `<div class="${system === 'qiangzhi' ? 'kbcontent' : 'timetable_con'}"><a>${c.name}</a><br>${c.teacher}<br>${c.room}<br>${week.formatWeeksText(c.weeks)}${combined ? `(${c.startSection}-${c.endSection}节)` : `<br>${c.startSection}-${c.endSection}节`}</div>`
function mergedTable(system, spaces = false, combined = false) {
	const attr = (key, n) => `${key}${spaces ? ' = ' : '='}"${n}"`
	let html = `<table id="${system === 'qiangzhi' ? 'kbtable' : 'kbgrid_table_0'}"><tr><th ${attr('colspan',2)}>节次</th>${header.slice(1).map(x=>`<th>${x}</th>`).join('')}</tr>`
	for (let section = 1; section <= 12; section++) {
		html += '<tr>'
		if ([1,6,10].includes(section)) html += `<th ${attr('rowspan',section===1?5:section===6?4:3)}>${section===1?'上午':section===6?'下午':'晚上'}</th>`
		html += `<th>第${section}节</th>`
		for (let day = 1; day <= 7; day++) {
			const matching = courses.filter(c=>c.day===day&&c.startSection===section)
			if (courses.some(c=>c.day===day&&c.startSection<section&&c.endSection>=section)) continue
			html += matching.length ? `<td ${attr('rowspan',matching[0].endSection-section+1)}>${matching.map(c=>courseBlock(c,system,combined)).join('')}</td>` : '<td></td>'
		}
		html += '</tr>'
	}
	return html + '</table>'
}
for (const system of ['zhengfang','qiangzhi']) {
	for (const spaces of [false,true]) {
		await check(`${system} merged table spaces=${spaces}`, () => assert.deepEqual(fields(parse.parseHtmlToCourses(mergedTable(system,spaces))), courses))
	}
	await check(`${system} combined weeks and sections`, () => assert.deepEqual(fields(parse.parseHtmlToCourses(mergedTable(system,false,true))), courses))
}
await check('Zhengfang title metadata and nested table', () => {
	const html = '<table id="kbgrid_table_0"><tr><th>节次</th><th>星期一</th><th>星期二</th></tr><tr><td>1-2节</td><td><div class="timetable_con" title="课程名称：高等数学&#13;教师：张三&#13;教室：A101&#13;1-16周(单)">高等数学<br>张三<br>A101<br>1-16周(单)<table><tr><td>嵌套</td></tr></table></div></td><td></td></tr></table>'
	assert.deepEqual(fields(parse.parseHtmlToCourses(html)), [{name:'高等数学',teacher:'张三',room:'A101',day:1,startSection:1,endSection:2,weeks:[1,3,5,7,9,11,13,15]}])
})
await check('Zhengfang labeled single week title', () => {
	const html = '<table id="kbgrid_table_0"><tr><th>节次</th><th>星期一</th></tr><tr><td>3-4节</td><td title="课程名称：高等数学&#13;教师：张三&#13;教室：A101&#13;周次：5">高等数学</td></tr></table>'
	assert.deepEqual(fields(parse.parseHtmlToCourses(html)), [{name:'高等数学',teacher:'张三',room:'A101',day:1,startSection:3,endSection:4,weeks:[5]}])
})
await check('Qiangzhi separated courses stay separate', () => {
	const html = '<table id="kbtable"><tr><th>节次</th><th>周一</th></tr><tr><td>1-2节</td><td><div class="kbcontent">高数<br>张老师<br>A101<br>1-8周<hr>英语<br>李老师<br>B202<br>9-16周</div></td></tr></table>'
	assert.deepEqual(fields(parse.parseHtmlToCourses(html)), [{...courses[0],name:'高数'}, {...courses[1],name:'英语'}])
})
await check('generic plain names still supported', () => assert.equal(parse.parseHtmlToCourses('<table><tr><th>节次</th><th>周一</th></tr><tr><td>1</td><td>高等数学</td></tr></table>')[0].name,'高等数学'))
await check('invalid weeks in known portal abort whole import', () => assert.throws(()=>parse.parseHtmlToCourses(mergedTable('zhengfang').replace('1-8周','0-8周')), /周次/))
await check('HTML input limit is explicit', () => assert.throws(()=>parse.parseHtmlToCourses('x'.repeat(5*1024*1024+1)), /过大/))
await check('Excel file limit before read', async () => assert.rejects(parse.parseExcelFileToCourses({size:10*1024*1024+1}), /10MB/))

await check('course update preserves identity and provenance', () => {
	storage.clear()
	const schedule = timetable.addSchedule('测试')
	const original = {...courses[0], id:'stable-id',source:'excel',createdAt:'2026-09-01T00:00:00Z',custom:'keep'}
	timetable.appendCourseToActive(original)
	const result = timetable.updateCourseInActive('stable-id',{name:'更新课程',weeks:[5,5],id:'replace',source:'manual',createdAt:'replace'})
	assert.equal(result.id,'stable-id'); assert.equal(result.source,'excel'); assert.equal(result.createdAt,original.createdAt); assert.equal(result.custom,'keep')
	assert.deepEqual(plain(result.weeks),[5]); assert.equal(timetable.getActiveSchedule().courses[0].name,'更新课程')
	assert.equal(timetable.getActiveScheduleId(),schedule.id)
})
await check('invalid update leaves storage untouched', () => {
	const before = JSON.stringify(timetable.getSchedules())
	assert.throws(()=>timetable.updateCourseInActive('stable-id',{day:8}))
	assert.equal(JSON.stringify(timetable.getSchedules()),before)
	assert.equal(timetable.updateCourseInActive('missing',{name:'x'}),null)
})
function clock(iso) {
	context.Date = class extends Date { constructor(...args) { super(...(args.length ? args : [iso])) } static now() { return new Date(iso).getTime() } }
}
await check('calibration follows elapsed calendar days', () => {
	storage.clear(); clock('2026-09-30T12:00:00')
	dates.setCalibratedDate('2026-10-30')
	assert.equal(dates.toISODateOnly(dates.getEffectiveToday()),'2026-10-30')
	clock('2026-10-02T12:00:00')
	assert.equal(dates.toISODateOnly(dates.getEffectiveToday()),'2026-11-01')
	dates.clearCalibratedDate(); assert.equal(dates.toISODateOnly(dates.getEffectiveToday()),'2026-10-02')
})
await check('invalid calibration does not persist normalized date', () => {
	const before = [...storage]
	assert.throws(()=>dates.setCalibratedDate('2026-02-30'))
	assert.deepEqual([...storage],before)
})
await check('term start parses local date without UTC shift', () => {
	storage.clear(); dates.setTermStartDate('2026-09-28')
	assert.equal(dates.toISODateOnly(dates.getTermStartDate()),'2026-09-28')
})
await check('week boundary uses calendar days across DST', () => {
	assert.equal(dates.calcWeekNo(new Date(2026,2,9),new Date(2026,2,2)),2)
})
await check('calibration does not lose DST forward day', () => {
	storage.clear(); clock('2026-03-07T12:00:00'); dates.setCalibratedDate('2026-04-01')
	clock('2026-03-09T12:00:00')
	assert.equal(dates.toISODateOnly(dates.getEffectiveToday()),'2026-04-03')
})
console.log(JSON.stringify({ environment: 'Node utility regression; not browser acceptance', timezone: process.env.TZ || Intl.DateTimeFormat().resolvedOptions().timeZone, passed: results.filter(x=>x.status==='PASS').length, failed: results.filter(x=>x.status==='FAIL').length, results }, null, 2))
if (results.some(x=>x.status==='FAIL')) process.exitCode=1
