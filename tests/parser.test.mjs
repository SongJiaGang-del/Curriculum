import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { mergeDrafts, parseExcel, parseHtml, parsePayload } from '../parser/index.js'
import { parseSections, parseWeekday } from '../parser/fields.js'
import { parseClassTimes, parseTermStart, parseZhengfangJson } from '../parser/zhengfang.js'
import { formatWeeks, parseWeekText } from '../utils/weeks.js'

const XLSX = createRequire(import.meta.url)('xlsx')
const fixture = name => readFileSync(new URL('./fixtures/' + name, import.meta.url), 'utf8')
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i)
const strip = list => list.map(({ name, teacher, room, day, startSection, endSection, weeks }) => ({ name, teacher, room, day, startSection, endSection, weeks }))
const clean = result => { assert.deepEqual(result.courses.flatMap(course => course.issues), []); return strip(result.courses) }
const issuesOf = result => result.courses.flatMap(course => course.issues.map(issue => ({ course: course.name, ...issue })))
const course = (name, teacher, room, day, startSection, endSection, weeks) => ({ name, teacher, room, day, startSection, endSection, weeks })

// ---------- 周次与节次 ----------

test('周次：单周、范围、列表、单双周', () => {
	for (const text of ['5周', '第5周', '5', '第５周', '5(周)']) assert.deepEqual(parseWeekText(text), [5])
	assert.deepEqual(parseWeekText('1-2,4-10,13-16周'), [1, 2, ...range(4, 10), ...range(13, 16)])
	assert.deepEqual(parseWeekText('2,1,2,1-3周'), [1, 2, 3])
	assert.deepEqual(parseWeekText('1-8周(单),9-16周(双)'), [1, 3, 5, 7, 10, 12, 14, 16])
	assert.deepEqual(parseWeekText('1-4,7-10周(单)'), [1, 3, 7, 9])
	assert.deepEqual(parseWeekText('1-4周,7-10周(双)'), [1, 2, 3, 4, 8, 10])
})
test('周次：强智各校写法', () => {
	assert.deepEqual(parseWeekText('1-16(周)'), range(1, 16))
	assert.deepEqual(parseWeekText('1-16周(全部)'), range(1, 16))
	assert.deepEqual(parseWeekText('1-3,5-7,18(周)'), [1, 2, 3, 5, 6, 7, 18])
	assert.deepEqual(parseWeekText('1-7(单周)'), [1, 3, 5, 7])
	assert.deepEqual(parseWeekText('2-8(双)'), [2, 4, 6, 8])
	assert.deepEqual(parseWeekText('2-4,8-12双周'), [2, 4, 8, 10, 12])
	assert.deepEqual(parseWeekText('第1-8周|单周'), [1, 3, 5, 7])
})
test('周次：无法识别或留空都报错，不补默认值', () => {
	for (const text of ['', '  ', 'abc', '0周', '61周', '9-2周', '1.5周', '1-4周xyz', '1,,3周', '2周(单)', '<br>', 0]) assert.throws(() => parseWeekText(text), /周次/)
})
test('周次：显示文本可以原样读回', () => {
	for (const weeks of [[], [5], [1, 2, 4, 5, 6, 13, 14], [1, 3, 5, 7], [2, 4], [1, 4, 7, 10], range(1, 60)]) assert.deepEqual(parseWeekText(formatWeeks(weeks)), weeks)
})
test('节次：数字、列表、中文、大节', () => {
	const runs = text => parseSections(text).runs.map(run => run.start + '-' + run.end).join()
	assert.equal(runs('第1-2节'), '1-2')
	assert.equal(runs('第1节-第3节'), '1-3')
	assert.equal(runs('[01-02节]'), '1-2')
	assert.equal(runs('[01-02-03-04节]'), '1-4')
	assert.equal(runs('0304节'), '3-4')
	assert.equal(runs('第一二节'), '1-2')
	assert.equal(runs('第九十节'), '9-10')
	assert.equal(runs('第十一十二节'), '11-12')
	assert.equal(runs('第三、四节'), '3-4')
	assert.equal(runs('第一大节 (01,02小节) 08:00-09:40'), '1-2')
	assert.equal(runs('[01-02-05-06节]'), '1-2,5-6')
	assert.equal(runs('3 09:40 10:20'), '3-3')
	assert.equal(runs('08:00-09:40'), '')
	assert.equal(runs('2节-1节'), '')
	assert.deepEqual(parseSections('第二大节'), { runs: [{ start: 3, end: 4 }], inferred: true })
})
test('星期：表头可以带日期，整行筛选项不会误认为星期', () => {
	assert.equal(parseWeekday('星期一（9月28日）'), 1)
	assert.equal(parseWeekday('星期 ３'), 3)
	assert.equal(parseWeekday('周日'), 7)
	assert.equal(parseWeekday('星期一星期二星期三'), 0)
	assert.equal(parseWeekday('3'), 3) // 列表版的星期列可能只写数字；表头识别另有限制
	assert.throws(() => parseHtml('<table><tr><td>1</td><td>2</td><td>3</td></tr><tr><td>1</td><td>高等数学</td><td></td></tr></table>'), /课表表格/)
})

// ---------- 正方 ----------

const live = fixture('zhengfang-live-anonymized.html')
const liveGrid = live.slice(0, live.indexOf('<table id="kblist_table"'))
const liveList = live.slice(live.indexOf('<table id="kblist_table"'))
const liveExpected = [
	course('数字图像与视频处理', '王忠', '现代教育技术中心楼 504B', 1, 6, 8, range(1, 16)),
	course('结构化面试实践', '冯柳琴', '敬业楼南105', 1, 10, 11, range(1, 16)),
	course('跨媒体数据可视化', '张随雨', '现代教育技术中心楼 506', 3, 3, 5, [1, 2, ...range(4, 10), ...range(13, 16)]),
	course('跨媒体数据可视化', '杨阳', '现代教育技术中心楼 506', 3, 3, 5, [11, 12]),
	course('Web前端开发基础', '隋慧芸', '现代教育技术中心楼 504A', 3, 6, 8, [1, 2, ...range(4, 16)]),
	course('数据库技术与应用', '隋慧芸', '现代教育技术中心楼 504B', 3, 10, 12, [1, 2, ...range(4, 16)]),
	course('网站策划与设计', '荆丽茜', '创新楼130', 5, 1, 2, range(1, 16)),
	course('跨媒体数据可视化', '张随雨', '现代教育技术中心楼 506', 6, 3, 5, [3]),
	course('Web前端开发基础', '隋慧芸', '现代教育技术中心楼 504A', 6, 6, 8, [3]),
	course('数据库技术与应用', '隋慧芸', '现代教育技术中心楼 504B', 6, 10, 12, [3])
]
test('真实课表：整页、列表版、表格版得到同样的十条安排', () => {
	for (const html of [live, liveList, liveGrid]) assert.deepEqual(clean(parseHtml(html)), liveExpected)
	assert.equal(parseHtml(live).source, 'zhengfang')
})
test('真实课表：没有固定时间的实践课只提示一次', () => {
	const { notices } = parseHtml(live)
	assert.equal(notices.length, 1)
	assert.match(notices[0], /没有固定上课时间.*专业应用基础实践/)
})

test('真实课表：从网页复制后丢了 id、class、title 也不丢课', () => {
	const bare = html => html.replace(/\s(?:id|class|title|style|data-[\w-]+)\s*=\s*(?:"[^"]*"|'[^']*')/gi, '')
	for (const html of [live, liveList, liveGrid]) assert.deepEqual(clean(parseHtml(bare(html))), liveExpected)
})
test('一格里有两组时间又分不开时，标出来让人核对', () => {
	const result = parseHtml('<table><tr><th>节次</th><th>星期一</th><th>星期二</th></tr><tr><td>1-2节</td><td>高等数学<br>1-8周<br>张三<br>大学英语<br>9-16周<br>李四</td><td></td></tr></table>')
	assert.match(issuesOf(result)[0].message, /多组上课时间/)
})

const synthetic = fixture('zhengfang-list-synthetic.html')
const syntheticExpected = [
	course('数字图像与视频处理', '王忠', '现代教育技术中心楼 504B', 1, 6, 8, range(1, 16)),
	course('合成后续课程', '测试教师', '合成楼 A102', 1, 9, 10, [1, 3, 5, 7, 10, 12, 14, 16])
]
test('列表版：避开查询表格，星期跨行继承，表格 id 不影响识别', () => {
	assert.deepEqual(clean(parseHtml(synthetic)), syntheticExpected)
	assert.deepEqual(clean(parseHtml(synthetic.replace('id="kbgrid_table_0"', 'id="personal-list-2026"'))), syntheticExpected)
	assert.deepEqual(clean(parseHtml(synthetic.replace('<span>周数：</span>', '<span>周</span><span>数</span><span>：</span>').replace('星期一', '星期 １'))), syntheticExpected)
})
test('列表版：缺星期、缺节次、缺周次、周次写错，只标记那一门并保留其余课程', () => {
	const cases = [
		[synthetic.replace('>星期一<', '>星期<'), '数字图像与视频处理', 'day'],
		[synthetic.replace('<td>6-8</td>', '<td></td>'), '数字图像与视频处理', 'section'],
		[synthetic.replace('<span>周数：</span><span>1-16周</span>', ''), '数字图像与视频处理', 'weeks'],
		[synthetic.replace('周次：1-8周(单),9-16周(双)', '周次：abc'), '合成后续课程', 'weeks']
	]
	for (const [html, name, field] of cases) {
		const result = parseHtml(html)
		assert.equal(result.courses.length, 2)
		assert.ok(issuesOf(result).some(issue => issue.course === name && issue.field === field), name + ' ' + field)
	}
	const wrong = parseHtml(cases[3][0]).courses.find(item => item.name === '合成后续课程')
	assert.deepEqual(wrong.weeks, [])
	assert.match(wrong.issues[0].raw, /abc/)
})
test('有课的行出现 rowspan="0" 属于无效表格', () => {
	assert.throws(() => parseHtml(synthetic.replace('rowspan = "2"', 'rowspan="0"')), /rowspan/)
})
test('title 里的字段到下一个标签为止', () => {
	const meta = '周数：1-16周 校区：钱塘校区 上课地点：现代教育技术中心楼 504B 教师：王忠 教学班：(2026-2027-1)-AB05350-04 周学时：3 总学时：48 学分：3'
	const html = '<table><tr><th>星期</th><th>节次</th><th>课程信息</th></tr><tr><td>周一</td><td>6-8</td><td><div title="课程名称：数字图像与视频处理★ ' + meta + '">查看课程</div></td></tr></table>'
	assert.deepEqual(clean(parseHtml(html)), [syntheticExpected[0]])
	const grid = '<table id="kbgrid_table_0"><tr><th>节次</th><th>星期一</th><th>星期二</th></tr><tr><td>6-8节</td><td><div class="timetable_con"><a>数字图像与视频处理★</a><br>' + meta + '</div></td><td></td></tr></table>'
	assert.deepEqual(clean(parseHtml(grid)), [syntheticExpected[0]])
})
test('旧版正方：周一第1,2节{第1-16周|单周}，同格两门课空行隔开', () => {
	const html = '<table id="Table1"><tr><td>时间</td><td>星期一</td><td>星期二</td></tr><tr><td>第1节</td><td rowspan="2">高等数学<br>周一第1,2节{第1-16周|单周}<br>张三<br>教学楼101<br><br>大学英语<br>周一第1,2节{第2-16周|双周}<br>李四<br>外语楼203</td><td>&nbsp;</td></tr><tr><td>第2节</td><td>&nbsp;</td></tr></table>'
	assert.deepEqual(clean(parseHtml(html)), [
		course('高等数学', '张三', '教学楼101', 1, 1, 2, [1, 3, 5, 7, 9, 11, 13, 15]),
		course('大学英语', '李四', '外语楼203', 1, 1, 2, [2, 4, 6, 8, 10, 12, 14, 16])
	])
})
test('正方：教师、节次来自 title 元数据', () => {
	const html = title => '<table id="kbgrid_table_0"><tr><th>节次</th><th>星期一</th><th>星期二</th></tr><tr><td>1-2节</td><td title="' + title + '">高等数学</td><td></td></tr></table>'
	assert.deepEqual(clean(parseHtml(html('课程名称：高等数学&#13;教师：张三&#13;教室：A101&#13;1-16周(单)'))), [course('高等数学', '张三', 'A101', 1, 1, 2, [1, 3, 5, 7, 9, 11, 13, 15])])
	assert.deepEqual(clean(parseHtml(html('课程名称：高等数学&#13;教师：张三&#13;教室：A101&#13;周次：5'))), [course('高等数学', '张三', 'A101', 1, 1, 2, [5])])
})
test('正方：没有周次时标记出来，不再默认 1-16 周', () => {
	const result = parseHtml('<table id="kbgrid_table_0"><tr><th>节次</th><th>星期一</th><th>星期二</th></tr><tr><td>1-2节</td><td><div class="timetable_con"><a>高等数学</a><br>张三<br>教一楼101</div></td><td></td></tr></table>')
	assert.deepEqual(strip(result.courses), [course('高等数学', '张三', '教一楼101', 1, 1, 2, [])])
	assert.deepEqual(issuesOf(result).map(issue => issue.field), ['weeks'])
})

const zfItem = (kcmc, xm, cdmc, xqj, jcs, zcd) => ({ kcmc, xm, cdmc, xqj: String(xqj), xqjmc: '星期' + '一二三四五六日'[xqj - 1], jcs, jc: jcs + '节', zcd })
const zfApi = { kbList: liveExpected.map(c => zfItem(c.name, c.teacher, c.room, c.day, c.startSection + '-' + c.endSection, formatWeeks(c.weeks).replace(/、/g, ',').replace('第', ''))), sjkList: [{ kcmc: '专业应用基础实践', jsxm: '王忠', qsjsz: '1-3周' }] }
const zfWeeks = [{ zs: '2', rq: '2026-10-12/2026-10-18' }, { zs: '1', rq: '2026-10-05/2026-10-11' }]
const zfTimes = [{ jcmc: '1', qssj: '08:00', jssj: '08:45' }, { jcmc: '2', qssj: '08:55', jssj: '09:40' }, { jcmc: '3', qssj: '10:00:00', jssj: '10:45:00' }]
test('正方接口：课程、实践课、开学日期、作息', () => {
	const result = parsePayload({ system: 'zhengfang', api: { courses: zfApi, weeks: zfWeeks, times: zfTimes } })
	assert.deepEqual(clean(result), liveExpected)
	assert.match(result.notices.join(), /专业应用基础实践.*王忠.*没有固定上课时间/)
	assert.equal(result.termStart, '2026-10-05')
	assert.deepEqual(result.classTimes.map(slot => slot.start + '-' + slot.end), ['08:00-08:45', '08:55-09:40', '10:00-10:45'])
})
test('正方接口与网页一致时不提示，不一致时提示核对', () => {
	assert.ok(!parsePayload({ html: live, api: { courses: zfApi } }).notices.some(note => /不同/.test(note)))
	const changed = { kbList: [{ ...zfApi.kbList[0], zcd: '1-8周' }, ...zfApi.kbList.slice(1)] }
	const result = parsePayload({ html: live, api: { courses: changed } })
	assert.match(result.notices[0], /2 处不同/)
	assert.deepEqual(result.courses[0].weeks, range(1, 8))
})
test('正方接口失效时改用网页表格；两边都没有时说明原因', () => {
	assert.deepEqual(clean(parsePayload({ html: live, api: { courses: { kbList: [] } } })), liveExpected)
	assert.deepEqual(clean(parsePayload({ html: live, api: { courses: '<html>登录</html>' } })), liveExpected)
	assert.throws(() => parsePayload({ api: { courses: { kbList: [] } } }), /没有读到课程/)
	assert.throws(() => parsePayload({}), /个人课表/)
})
test('正方接口：同一门课不同周次合并，节次不连续拆成两条', () => {
	const { drafts } = parseZhengfangJson({ kbList: [zfItem('体育', '赵', '操场', 5, '7-8', '1-4周'), zfItem('体育', '赵', '操场', 5, '7-8', '6-8周'), zfItem('实验', '钱', 'B1', 2, '1-2,5-6', '1周')] })
	const merged = mergeDrafts(drafts)
	assert.deepEqual(merged.map(item => [item.name, item.startSection, item.endSection, item.weeks]), [['体育', 7, 8, [1, 2, 3, 4, 6, 7, 8]], ['实验', 1, 2, [1]], ['实验', 5, 6, [1]]])
})
test('开学日期和作息只采用可信的数据', () => {
	assert.equal(parseTermStart([{ zs: '1', rq: '2026-02-30' }]), '')
	assert.equal(parseTermStart({ items: [{ zcmc: '第1周', zcrq: '2026-9-7' }] }), '2026-09-07')
	assert.equal(parseTermStart('<html>'), '')
	assert.deepEqual(parseClassTimes([{ jcmc: '1', qssj: '08:00', jssj: '08:45' }, { jcmc: '1', qssj: '08:30', jssj: '09:15' }]), [])
	assert.deepEqual(parseClassTimes([{ jcmc: '2', qssj: '08:00', jssj: '08:45' }]), [])
	assert.deepEqual(parseClassTimes(null), [])
})

// ---------- 强智 ----------

const weekHead = '<tr><th>节次</th>' + ['一', '二', '三', '四', '五', '六', '日'].map(d => '<th>星期' + d + '</th>').join('') + '</tr>'
const qzCell = (name, teacher, time, room) => name + '<br/><font title="老师">' + teacher + '</font><br/><font title="周次(节次)">' + time + '</font><br/><font title="教室">' + room + '</font><br/>'
const qzRow = (label, cells) => '<tr><th>' + label + '</th>' + range(1, 7).map(day => '<td><div id="x-' + day + '-1" class="kbcontent1">' + (cells[day] ? '缩略' : '&nbsp;') + '</div><div id="x-' + day + '-2" style="display:none;" class="kbcontent">' + (cells[day] || '&nbsp;') + '</div></td>').join('') + '</tr>'
const qzPage = rows => '<html><!-- <table id="kbtable">' + weekHead + '</table> --><table id="kbtable">' + weekHead + rows + '<tr><th>备注:</th><td colspan="7">军事训练 第1-2周</td></tr></table><table id="kbtable"><tr><td>1</td><td>2</td></tr></table></html>'
test('强智：周次(节次) 的常见写法全部能读', () => {
	const cases = { '1-16(周)[01-02节]': [range(1, 16), 1, 2], '1-8,10-16(周)[03-04节]': [[...range(1, 8), ...range(10, 16)], 3, 4], '9(周)[03-04-05节]': [[9], 3, 5], '1-15周(单)[01-02节]': [[1, 3, 5, 7, 9, 11, 13, 15], 1, 2], '2-6(双)[01-02节]': [[2, 4, 6], 1, 2], '1-16周(全部)[01-02节]': [range(1, 16), 1, 2], '1-5(单周)[11-12节]': [[1, 3, 5], 11, 12] }
	for (const [time, [weeks, start, end]] of Object.entries(cases)) {
		assert.deepEqual(clean(parseHtml(qzPage(qzRow('第一二节', { 1: qzCell('高等数学', '张三', time, '博学楼101') })))), [course('高等数学', '张三', '博学楼101', 1, start, end, weeks)], time)
	}
})
test('强智：同格多门课、缩略副本、注释里的旧表、页脚周次表', () => {
	const result = parseHtml(qzPage(qzRow('第一二节', { 3: qzCell('大学英语', '李四副教授', '1-8(周)[01-02节]', '田径场') + '---------------------<br/>' + qzCell('形势与政策', '王五', '9-16(周)[01-02节]', '教1-203') }) + qzRow('第三四节', { 5: qzCell('体育', '赵六', '1-16(周)', '') })))
	assert.deepEqual(clean(result), [
		course('大学英语', '李四副教授', '田径场', 3, 1, 2, range(1, 8)),
		course('形势与政策', '王五', '教1-203', 3, 1, 2, range(9, 16)),
		course('体育', '赵六', '', 5, 3, 4, range(1, 16))
	])
	assert.equal(result.source, 'qiangzhi')
	assert.match(result.notices[0], /军事训练/)
})
test('强智：中文节次行不会全部落到第 1-2 节', () => {
	const rows = ['第一二节', '第三四节', '第五六节', '第九十节'].map((label, i) => qzRow(label, { 1: '课程' + '甲乙丙丁'[i] + '<br>1-16周<br>博学楼10' + i })).join('')
	assert.deepEqual(clean(parseHtml(qzPage(rows))).map(item => item.startSection + '-' + item.endSection), ['1-2', '3-4', '5-6', '9-10'])
})
test('强智：开学日期来自教学周历', () => {
	const calendar = '<table id="kbtable"><tr><th>周次</th><th>星期一</th></tr><tr><td>1</td><td title="2025年9月1日">1</td></tr><tr><td>2</td><td title="2025年9月8日">8</td></tr></table>'
	const html = qzPage(qzRow('第一二节', { 1: qzCell('高等数学', '张三', '1-16(周)[01-02节]', 'A101') }))
	assert.equal(parsePayload({ system: 'qiangzhi', html, calendar }).termStart, '2025-09-01')
	assert.equal(parsePayload({ system: 'qiangzhi', html, calendar: '<html>请登录</html>' }).termStart, '')
})

// ---------- 通用表格与 Excel ----------

const courses = [
	course('课程甲', '张老师', 'A101', 1, 1, 2, range(1, 8)), course('课程乙', '李老师', 'B202', 1, 1, 2, range(9, 16)),
	course('课程丙', '王老师', 'C303', 3, 3, 5, [1, 2, ...range(4, 10), ...range(13, 16)]), course('课程丁', '赵老师', 'D404', 7, 10, 12, [1, 3, 5, 7, 9, 11, 13, 15])
]
const header = ['节次', '周一', '周二', '周三', '周四', '周五', '周六', '周日']
const cell = c => [c.name, c.teacher, c.room, formatWeeks(c.weeks), c.startSection + '-' + c.endSection + '节'].join('@')
const matrix = [header, ['1-2节', cell(courses[0]) + ';' + cell(courses[1]), '', '', '', '', '', ''], ['3-5节', '', '', cell(courses[2]), '', '', '', ''], ['10-12节', '', '', '', '', '', '', cell(courses[3])]]
const toHtml = rows => '<table>' + rows.map((row, r) => '<tr>' + row.map(v => r ? '<td>' + v + '</td>' : '<th>' + v + '</th>').join('') + '</tr>').join('') + '</table>'
const excel = (rows, merges) => {
	const book = XLSX.utils.book_new(), sheet = XLSX.utils.aoa_to_sheet(rows)
	if (merges) sheet['!merges'] = merges
	XLSX.utils.book_append_sheet(book, sheet, '课表')
	return parseExcel(XLSX, XLSX.write(book, { type: 'array', bookType: 'xlsx' }))
}
test('通用网页表格：分号、换行、紧凑周次', () => {
	assert.deepEqual(clean(parseHtml(toHtml(matrix))), courses)
	assert.deepEqual(clean(parseHtml(toHtml(matrix).replace(';', '<br>'))), courses)
	assert.deepEqual(clean(parseHtml(toHtml(matrix).replace('1-2、4-10、13-16周', '1-2,4-10,13-16周'))), courses)
})
const block = (c, name) => '<div class="' + name + '"><a>' + c.name + '</a><br>' + c.teacher + '<br>' + c.room + '<br>' + formatWeeks(c.weeks) + '</div>'
test('合并表格：左侧时段列、跨行课程、属性带空格', () => {
	for (const [id, name] of [['kbgrid_table_0', 'timetable_con'], ['kbtable', 'kbcontent']]) for (const eq of ['=', ' = ']) {
		let html = '<table id="' + id + '"><tr><th colspan' + eq + '"2">节次</th>' + header.slice(1).map(x => '<th>' + x + '</th>').join('') + '</tr>'
		for (let section = 1; section <= 12; section++) {
			html += '<tr>' + ({ 1: '<th rowspan' + eq + '"5">上午</th>', 6: '<th rowspan' + eq + '"4">下午</th>', 10: '<th rowspan' + eq + '"3">晚上</th>' }[section] || '') + '<th>第' + section + '节</th>'
			for (let day = 1; day <= 7; day++) {
				if (courses.some(c => c.day === day && c.startSection < section && c.endSection >= section)) continue
				const here = courses.filter(c => c.day === day && c.startSection === section)
				html += here.length ? '<td rowspan' + eq + '"' + (here[0].endSection - section + 1) + '">' + here.map(c => block(c, name)).join('') + '</td>' : '<td></td>'
			}
			html += '</tr>'
		}
		assert.deepEqual(clean(parseHtml(html + '</table>')), courses, id + eq)
	}
})
test('Excel：标准格式、空字段、标题行、合并单元格、逐节填写', () => {
	assert.deepEqual(clean(excel(matrix)), courses)
	assert.deepEqual(clean(excel([header, ['1', '空教师@@A102@9-16周@3-4节']])), [course('空教师', '', 'A102', 1, 3, 4, range(9, 16))])
	assert.deepEqual(clean(excel([header, ['1', '空教室@李老师@@5周@3-4节']])), [course('空教室', '李老师', '', 1, 3, 4, [5])])
	assert.deepEqual(clean(excel([['2026 学年课表'], ['节次', '周一', '周三'], ['1', '', '英语@李@A1@1-8周@1-2节']])), [course('英语', '李', 'A1', 3, 1, 2, range(1, 8))])
	assert.deepEqual(clean(excel([['节次', '周一'], ['1', '高等数学\n张三\n1-16周\n博学楼101'], ['2', '']], [{ s: { r: 1, c: 1 }, e: { r: 2, c: 1 } }])), [course('高等数学', '张三', '博学楼101', 1, 1, 2, range(1, 16))])
	assert.deepEqual(clean(excel([['节次', '周一'], ['1', '英语@李@A1@1-8周'], ['2', '英语@李@A1@1-8周']])), [course('英语', '李', 'A1', 1, 1, 2, range(1, 8))])
})
test('Excel：周次缺失或写错时标记，不默认 1-16 周', () => {
	assert.deepEqual(issuesOf(excel([header, ['1', '异常课@@@abc@1-2节']])).map(issue => issue.field + ':' + issue.raw), ['weeks:abc'])
	const plain = parseHtml('<table><tr><th>节次</th><th>周一</th></tr><tr><td>1</td><td>高等数学</td></tr></table>')
	assert.equal(plain.courses[0].name, '高等数学')
	assert.deepEqual(issuesOf(plain).map(issue => issue.field), ['weeks'])
})
test('无效输入给出能照着做的提示', () => {
	assert.throws(() => parseHtml(''), /粘贴/)
	assert.throws(() => parseHtml('x'.repeat(5 * 1024 * 1024 + 1)), /过大/)
	assert.throws(() => parseHtml('<div>hello</div>'), /没有表格/)
	assert.throws(() => parseHtml('<table><tr><td>星期一'), /不完整/)
	assert.throws(() => parseHtml('<table><tr><td>姓名</td></tr></table>'), /课表表格/)
	assert.throws(() => parseExcel(XLSX, new ArrayBuffer(0)), /空的/)
	assert.throws(() => excel([['姓名', '学号'], ['a', '1']]), /星期表头/)
})
test('大体积页面在一秒内读完', () => {
	const noise = '<div class="x">' + 'a'.repeat(200) + '</div>'
	const started = performance.now()
	assert.deepEqual(clean(parseHtml(noise.repeat(18000) + live)), liveExpected)
	assert.ok(performance.now() - started < 1000)
})
