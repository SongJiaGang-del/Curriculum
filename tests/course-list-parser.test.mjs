import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'

// Synthetic structural reproductions, not original-site HTML or device acceptance.
// The screenshot did not expose a complete weekday; Monday is only a test assumption.
const moduleSource = name => readFileSync(new URL('../utils/' + name, import.meta.url), 'utf8')
  .replace(/^import[^\n]*$/gm, '').replace(/^export \{[^\n]*$/gm, '').replace(/^export (?=(?:async )?function)/gm, '')
const api = new Function('XLSX', ['timetable.js','weeks.js','parse.js'].map(moduleSource).join('\n') + '\nreturn {parseHtmlToCourses,parseZhengfangHTML,parseQiangzhiHTML,parseWeekText,getHtmlImportNotices};')(createRequire(import.meta.url)('xlsx'))
const synthetic = readFileSync(new URL('./fixtures/zhengfang-list-synthetic.html', import.meta.url), 'utf8')
const firstName = '数字图像与视频处理'
const strip = list => list.map(({name,teacher,room,day,startSection,endSection,weeks})=>({name,teacher,room,day,startSection,endSection,weeks}))
const expected = [
 {name:firstName,teacher:'王忠',room:'现代教育技术中心楼 504B',day:1,startSection:6,endSection:8,weeks:Array.from({length:16},(_,i)=>i+1)},
 {name:'合成后续课程',teacher:'测试教师',room:'合成楼 A102',day:1,startSection:9,endSection:10,weeks:[1,3,5,7,10,12,14,16]}
]
const metadata = '周数：1-16周 校区：钱塘校区 上课地点：现代教育技术中心楼 504B 教师：王忠 教学班：(2026-2027-1)-AB05350-04 周学时：3 总学时：48 学分：3'
const gridStream = '<table id="kbgrid_table_0"><tr><th>节次</th><th>星期一</th><th>星期二</th></tr><tr><td>6-8节</td><td><div class="timetable_con"><a>'+firstName+'★</a><br>'+metadata+'</div></td><td></td></tr></table>'

test('streaming Zhou-shu label cuts off unrelated metadata before strict week parsing',()=>{
 assert.deepEqual(strip(api.parseZhengfangHTML(gridStream)),[expected[0]])
})
test('synthetic list chooses schedule table after query form and carries rowspan weekday',()=>{
 assert.deepEqual(strip(api.parseHtmlToCourses(synthetic)),expected)
 assert.deepEqual(strip(api.parseZhengfangHTML(synthetic)),expected)
})
test('list parser uses headers rather than a hardcoded table id',()=>{
 assert.deepEqual(strip(api.parseHtmlToCourses(synthetic.replace('id="kbgrid_table_0"','id="personal-list-2026"'))),expected)
})
test('compact multiple ranges in a flowing labeled field remain complete',()=>{
 const input=synthetic.replace('<span>1-16周</span>','<span>1-2,4-10,13-16周</span>')
 assert.deepEqual(api.parseHtmlToCourses(input)[0].weeks,[1,2,4,5,6,7,8,9,10,13,14,15,16])
})
test('split label spans and full-width weekdays are normalized structurally',()=>{
 const input=synthetic.replace('<span>周数：</span>','<span>周</span><span>数</span><span>：</span>').replace('星期一','星期 １')
 assert.deepEqual(strip(api.parseHtmlToCourses(input)),expected)
})
test('title metadata stops teacher and room at the next label',()=>{
 const input='<table><tr><th>星期</th><th>节次</th><th>课程信息</th></tr><tr><td>周一</td><td>6-8</td><td><div title="课程名称：'+firstName+'★ '+metadata+'">查看课程</div></td></tr></table>'
 assert.deepEqual(strip(api.parseHtmlToCourses(input)),[expected[0]])
})
test('missing weekday is an explicit error and not Monday by default',()=>{
 assert.throws(()=>api.parseHtmlToCourses(synthetic.replace('>星期一<','>星期<')),error=>error.message.includes(firstName)&&/星期/.test(error.message))
})
test('missing section is an explicit error and not taken from years or hours',()=>{
 assert.throws(()=>api.parseHtmlToCourses(synthetic.replace('<td>6-8</td>','<td></td>')),error=>error.message.includes(firstName)&&/节次/.test(error.message))
})
test('missing weeks do not default to a full semester',()=>{
 const input=synthetic.replace('<span>周数：</span><span>1-16周</span>','')
 assert.throws(()=>api.parseHtmlToCourses(input),error=>error.message.includes(firstName)&&/周/.test(error.message))
})
test('an invalid later course aborts the whole import with name and field excerpt',()=>{
 const input=synthetic.replace('周次：1-8周(单),9-16周(双)','周次：abc')
 assert.throws(()=>api.parseHtmlToCourses(input),error=>/合成后续课程/.test(error.message)&&/abc/.test(error.message))
})
test('manual strict parsing is not weakened to accept garbage or metadata',()=>{
 assert.throws(()=>api.parseWeekText('abc'),/周次/)
 assert.throws(()=>api.parseWeekText(metadata),/周次/)
 assert.deepEqual(api.parseWeekText('5周'),[5])
})

// Captured from the user's open school page on 2026-10-07. Only the timetable
// tables are retained; the name/student-number heading is removed from both.
const live = readFileSync(new URL('./fixtures/zhengfang-live-anonymized.html', import.meta.url), 'utf8')
const liveGrid = live.slice(0, live.indexOf('<table id="kblist_table"'))
const liveList = live.slice(live.indexOf('<table id="kblist_table"'))
const range = (a,b) => Array.from({length:b-a+1},(_,i)=>a+i)
const liveExpected = [
 {name:'数字图像与视频处理',teacher:'王忠',room:'现代教育技术中心楼 504B',day:1,startSection:6,endSection:8,weeks:range(1,16)},
 {name:'结构化面试实践',teacher:'冯柳琴',room:'敬业楼南105',day:1,startSection:10,endSection:11,weeks:range(1,16)},
 {name:'跨媒体数据可视化',teacher:'张随雨',room:'现代教育技术中心楼 506',day:3,startSection:3,endSection:5,weeks:[1,2,...range(4,10),...range(13,16)]},
 {name:'跨媒体数据可视化',teacher:'杨阳',room:'现代教育技术中心楼 506',day:3,startSection:3,endSection:5,weeks:[11,12]},
 {name:'Web前端开发基础',teacher:'隋慧芸',room:'现代教育技术中心楼 504A',day:3,startSection:6,endSection:8,weeks:[1,2,...range(4,16)]},
 {name:'数据库技术与应用',teacher:'隋慧芸',room:'现代教育技术中心楼 504B',day:3,startSection:10,endSection:12,weeks:[1,2,...range(4,16)]},
 {name:'网站策划与设计',teacher:'荆丽茜',room:'创新楼130',day:5,startSection:1,endSection:2,weeks:range(1,16)},
 {name:'跨媒体数据可视化',teacher:'张随雨',room:'现代教育技术中心楼 506',day:6,startSection:3,endSection:5,weeks:[3]},
 {name:'Web前端开发基础',teacher:'隋慧芸',room:'现代教育技术中心楼 504A',day:6,startSection:6,endSection:8,weeks:[3]},
 {name:'数据库技术与应用',teacher:'隋慧芸',room:'现代教育技术中心楼 504B',day:6,startSection:10,endSection:12,weeks:[3]}
]
const ordered = courses => strip(courses).sort((a,b)=>a.day-b.day || a.startSection-b.startSection || a.weeks[0]-b.weeks[0])

test('live school list carries weekday/section merges across separate rows and skips empty weekday markers',()=>{
 assert.deepEqual(strip(api.parseZhengfangHTML(liveList)),liveExpected)
})
test('live page with both visible grid and hidden list produces exactly the ten scheduled entries',()=>{
 assert.deepEqual(strip(api.parseHtmlToCourses(live)),liveExpected)
})
test('live grid and list retain the same days, sections, teachers, rooms and week exceptions',()=>{
 assert.deepEqual(ordered(api.parseZhengfangHTML(liveGrid)),ordered(liveExpected))
 assert.deepEqual(ordered(api.parseZhengfangHTML(liveList)),ordered(liveExpected))
})
test('zero rowspan on a course-bearing row is still rejected instead of dropping the course',()=>{
 assert.throws(()=>api.parseHtmlToCourses(synthetic.replace('rowspan = "2"','rowspan="0"')),/rowspan/)
})
test('live practice footer is reported once, without inventing a weekday or section',()=>{
 const notices=api.getHtmlImportNotices(live)
 assert.equal(notices.length,1)
 assert.match(notices[0],/未提供固定星期和节次/)
 assert.match(notices[0],/专业应用基础实践/)
 assert.equal(api.getHtmlImportNotices(synthetic).length,0)
})
