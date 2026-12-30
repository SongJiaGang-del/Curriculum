import test from 'node:test'
import assert from 'node:assert/strict'
import { applyDiff, assignColors, cleanCourse, conflictsOf, diffCourses, layoutDay, splitRoom, weekCount } from '../utils/courses.js'
import { dayAgenda, nextClass, occurrences } from '../utils/agenda.js'
import { isoOf, termStartFor, weekDates, weekNumber } from '../utils/dates.js'
import { KEYS, loadData } from '../utils/storage.js'
import { createStore } from '../utils/store-core.js'
import { DEFAULT_RULE, generateClassTimes, longBreaks, ruleFor, shiftFrom, validateClassTimes } from '../utils/times.js'
import { isBackupText, isShareText, parseBackup, parseShareText, toBackupText, toIcs, toShareText } from '../utils/transfer.js'

const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i)
const make = (name, day, start, end, weeks, more = {}) => cleanCourse({ id: name + day + start, name, day, startSection: start, endSection: end, weeks, source: 'zhengfang', ...more })
const memory = (initial = {}) => { const map = new Map(Object.entries(initial)); return { map, get: key => map.get(key), set: (key, value) => map.set(key, JSON.parse(JSON.stringify(value))), remove: key => map.delete(key) } }
const store = initial => { const kv = memory(initial); return Object.assign(createStore(value => value, kv), { kv }) }
const times = generateClassTimes(DEFAULT_RULE)

test('周数：每周从周一开始，开学前为 0 或负数，没设开学日期时不编造', () => {
	assert.equal(weekNumber(new Date(2026, 9, 5), '2026-10-05'), 1)
	assert.equal(weekNumber(new Date(2026, 9, 11, 23, 59), '2026-10-05'), 1)
	assert.equal(weekNumber(new Date(2026, 9, 12), '2026-10-07'), 2)
	assert.equal(weekNumber(new Date(2026, 9, 4), '2026-10-05'), 0)
	assert.equal(weekNumber(new Date(), ''), null)
	assert.equal(termStartFor(new Date(2026, 11, 28), 13), '2026-10-05')
	assert.deepEqual(weekDates('2026-12-28', 1).map(d => d.short), ['12/28', '12/29', '12/30', '12/31', '1/1', '1/2', '1/3'])
})
test('作息：生成、停用时段、平移、校验', () => {
	assert.equal(times.length, 13)
	assert.deepEqual([times[0], times[5], times[12]], [{ section: 1, start: '08:00', end: '08:40' }, { section: 6, start: '13:30', end: '14:10' }, { section: 13, start: '21:00', end: '21:40' }])
	assert.equal(generateClassTimes({ ...DEFAULT_RULE, eveningSections: 0, eveningStart: '' }).length, 9)
	assert.deepEqual(longBreaks(times), [5, 9])
	const moved = shiftFrom(times, 1, '09:00')
	assert.deepEqual([moved[0].start, moved[1].start, moved[4].end, moved[5].start], ['08:00', '09:00', '12:10', '13:30'])
	assert.throws(() => generateClassTimes({ ...DEFAULT_RULE, classMin: 0 }), /每节时长/)
	assert.throws(() => generateClassTimes({ ...DEFAULT_RULE, eveningStart: '23:00' }), /超出当天/)
	assert.match(validateClassTimes([{ start: '08:00', end: '09:00' }, { start: '08:30', end: '10:00' }]), /重叠/)
})
const school = [['08:30', '09:15'], ['09:20', '10:05'], ['10:25', '11:10'], ['11:15', '12:00'], ['14:00', '14:45'], ['14:50', '15:35'], ['15:55', '16:40'], ['16:45', '17:30'], ['19:00', '19:45'], ['19:50', '20:35']].map(([start, end], i) => ({ section: i + 1, start, end }))
const schoolRule = { morningStart: '08:30', morningSections: 4, afternoonStart: '14:00', afternoonSections: 4, eveningStart: '19:00', eveningSections: 2, classMin: 45, breakMin: 5 }
test('作息规则始终概括实际时间：自己设的规则不变，对不上时重新推算', () => {
	for (const rule of [DEFAULT_RULE, { ...DEFAULT_RULE, afternoonSections: 8, eveningSections: 0 }, { ...DEFAULT_RULE, morningSections: 0 }]) assert.deepEqual(ruleFor(generateClassTimes(rule), rule), rule)
	assert.deepEqual(ruleFor(school, DEFAULT_RULE), schoolRule)
	// 节数总和碰巧相同也不能沿用。
	assert.deepEqual(ruleFor(school, { ...DEFAULT_RULE, eveningSections: 1 }), schoolRule)
	assert.deepEqual(ruleFor(school.slice(4, 8), DEFAULT_RULE), { ...schoolRule, morningStart: '08:00', morningSections: 0, eveningStart: '18:30', eveningSections: 0 })
	// 晚饭间隔不长时按钟点分。
	const short = generateClassTimes({ ...schoolRule, eveningStart: '17:50' })
	assert.deepEqual([ruleFor(short.slice(0, 8), {}).eveningSections, ruleFor(school.slice(0, 8).concat({ start: '18:00', end: '18:45' }), {}).eveningSections], [0, 1])
	// 逐节修改：下午第一节推迟，时段的开始时间跟着变，节数不变。
	assert.deepEqual(ruleFor(shiftFrom(times, 5, '14:00'), DEFAULT_RULE, true), { ...DEFAULT_RULE, afternoonStart: '14:00' })
})
test('导入学校作息后设置页与课表一致，能一起撤销；旧版本留下的不一致读取时纠正', () => {
	const s = store(), undo = s.importCourses({ name: '新课表', courses: [make('物理', 2, 5, 6, [1])], classTimes: school })
	assert.deepEqual([s.state.classTimes, s.state.rule, s.kv.get(KEYS.rule)], [school, schoolRule, schoolRule])
	undo()
	assert.deepEqual([s.state.classTimes, s.state.rule], [times, DEFAULT_RULE])
	const stale = loadData(memory({ [KEYS.version]: 3, [KEYS.classTimes]: school, [KEYS.rule]: DEFAULT_RULE })).data
	assert.deepEqual([stale.classTimes, stale.rule], [school, schoolRule])
	s.restore({ schedules: [], activeId: '', classTimes: school, rule: null, schools: [] }, 'replace')
	assert.deepEqual(s.state.rule, schoolRule)
})
test('教室拆成楼名和门牌号', () => {
	const cases = { '现代教育技术中心楼 504B': ['504B', '现代教育技术中心楼'], '敬业楼南105': ['南105', '敬业楼'], '创新楼130': ['130', '创新楼'], '教1-203': ['203', '教1'], 'A101': ['A101', ''], '田径场': ['田径场', ''], '': ['', ''] }
	for (const [room, [main, sub]] of Object.entries(cases)) assert.deepEqual(splitRoom(room), { main, sub })
})
test('配色：八门以内不重复，已定的颜色不变', () => {
	const courses = '甲乙丙丁戊己庚辛'.split('').map((name, i) => make(name, 1, i + 1, i + 1, []))
	const colors = assignColors(courses)
	assert.equal(new Set(Object.values(colors)).size, 8)
	assert.deepEqual(assignColors(courses.slice().reverse(), colors), colors)
	assert.equal(assignColors([...courses, make('壬', 2, 1, 1, [])], colors).甲, colors.甲)
})
test('排布：并排、超过两门计数、其他周只填空位', () => {
	const list = [make('A', 1, 1, 2, [1]), make('B', 1, 2, 3, [1]), make('C', 1, 5, 6, [1]), make('D', 1, 5, 6, [2]), make('E', 1, 8, 9, [3]), make('F', 1, 8, 9, [2])]
	const view = (week, other) => layoutDay(list, 1, week, other).map(b => b.course.name + b.lane + '/' + b.lanes + (b.other ? '*' : '')).join()
	assert.equal(view(1, false), 'A0/2,B1/2,C0/1')
	assert.equal(view(1, true), 'A0/2,B1/2,C0/1,F0/1*')
	const crowded = layoutDay([1, 2, 3].map(i => make('X' + i, 1, 1, 2, [])), 1, 1)
	assert.deepEqual([crowded.length, crowded[0].more, crowded[0].ids.length], [2, 1, 3])
	assert.equal(weekCount(list), 3)
	assert.equal(weekCount([make('A', 1, 1, 1, [])]), 16)
})
test('冲突：只在周次真的重叠时提示', () => {
	const a = make('A', 1, 1, 2, [1, 2, 3]), b = make('B', 1, 2, 3, [3, 4]), c = make('C', 1, 1, 1, [9])
	assert.deepEqual(conflictsOf([a, b, c], a).map(item => [item.course.name, item.weeks]), [['B', [3]]])
})

test('重新导入：没变、变化、新增、移除、自己添加的分得清', () => {
	const old = [make('高数', 1, 1, 2, range(1, 16), { room: 'A1', note: '带计算器' }), make('英语', 2, 3, 4, range(1, 8)), make('体育', 3, 5, 6, range(1, 16)), make('社团', 5, 9, 10, [], { source: 'manual' })]
	const incoming = [make('高数', 1, 1, 2, range(1, 16), { id: 'n1', room: 'B9' }), make('英语', 2, 3, 4, range(1, 8), { id: 'n2' }), make('物理', 4, 1, 2, [1], { id: 'n3' })]
	const entries = diffCourses(old, incoming)
	assert.deepEqual(entries.map(e => e.type + ':' + (e.after || e.before).name), ['changed:高数', 'added:物理', 'removed:体育', 'kept:社团', 'same:英语'])
	assert.deepEqual(entries[0].fields, [{ field: 'room', label: '教室' }])
	const merged = applyDiff(entries)
	assert.deepEqual(merged.map(c => c.name), ['高数', '英语', '物理', '社团'])
	assert.deepEqual([merged[0].id, merged[0].room, merged[0].note], ['高数11', 'B9', '带计算器'])
	const picky = applyDiff(entries, [0, 1, 2])
	assert.deepEqual(picky.map(c => c.name + c.room), ['高数A1', '英语', '体育', '社团'])
})
test('重新导入：同名课调到别的时间算变化，一对一匹配', () => {
	const entries = diffCourses([make('高数', 1, 1, 2, [1]), make('高数', 3, 1, 2, [1])], [make('高数', 3, 1, 2, [1], { id: 'x' }), make('高数', 5, 3, 4, [1], { id: 'y' })])
	assert.deepEqual(entries.map(e => [e.type, e.before.day, e.after.day]), [['changed', 1, 5], ['same', 3, 3]])
})

const legacy = () => ({
	[KEYS.schedules]: [{ id: 'a', name: '大三上', createdAt: 'x', updatedAt: 'y', termStart: '2026-10-05', courses: [make('高数', 1, 1, 2, [1, 2]), { id: 'bad', name: '', day: 9 }] }, { id: 'b', name: '旧课表', courses: [] }],
	[KEYS.activeId]: 'a', [KEYS.classTimes]: times, 'curriculum:termStart': '2026-09-07'
})
test('旧数据：课表原样保留，坏条目剔除，缺开学日期的继承后标记待确认，并留下原始副本', () => {
	const kv = memory(legacy()), { data, dropped } = loadData(kv, new Date(2026, 11, 28))
	assert.deepEqual(data.schedules.map(s => [s.id, s.termStart, !!s.termGuess, s.courses.length]), [['a', '2026-10-05', false, 1], ['b', '2026-09-07', true, 0]])
	assert.equal(dropped, 1)
	assert.equal(kv.get(KEYS.before).schedules[0].courses.length, 2)
	assert.equal(kv.get('curriculum:termStart'), undefined)
	const again = loadData(kv, new Date(2026, 11, 29))
	assert.deepEqual(again.data.schedules, data.schedules)
	assert.equal(again.dropped, 0)
})
test('旧数据：日期校准换算成开学日期，周数和以前一致', () => {
	// 12 月 28 日时把“今天”校准为 10 月 19 日（第 3 周）；一周后应为第 4 周。
	const kv = memory({ ...legacy(), 'curriculum:calibratedDate': '2026-10-19', 'curriculum:calibratedBaseDate': '2026-12-28' })
	const { data } = loadData(kv, new Date(2027, 0, 4))
	assert.equal(weekNumber(new Date(2027, 0, 4), data.schedules[0].termStart), 4)
})
test('全新安装：没有课表，也不假装今天是第 1 周', () => {
	const { data } = loadData(memory())
	assert.deepEqual([data.schedules, data.activeId, data.classTimes.length], [[], '', 13])
})

test('保存课程：自动建课表、改名、删除可撤销', () => {
	const s = store()
	const id = s.saveCourse({ name: ' 高数 ', day: 1, startSection: 1, endSection: 2, weeks: [2, 1], source: 'manual' }, 5)
	assert.equal(s.active().courses[0].name, '高数')
	assert.equal(s.active().colors.高数, 5)
	s.saveCourse({ ...s.active().courses[0], room: 'A1' })
	assert.equal(s.active().courses.length, 1)
	const undo = s.removeCourse(id)
	assert.equal(s.active().courses.length, 0)
	undo()
	assert.equal(s.active().courses[0].room, 'A1')
	assert.deepEqual(s.kv.get(KEYS.schedules), s.state.schedules)
	assert.throws(() => s.saveCourse({ name: '', day: 1, startSection: 1 }), /名称/)
	assert.throws(() => s.saveCourse({ name: 'x', day: 1, startSection: 3, endSection: 2 }), /节次/)
})
test('写入失败时界面数据不变，并说明原因', () => {
	const s = store(legacy()), before = JSON.stringify(s.state.schedules)
	s.kv.set = () => { throw new Error('quota') }
	assert.throws(() => s.saveCourse({ name: 'x', day: 1, startSection: 3, endSection: 4 }), /没有保存成功/)
	assert.equal(JSON.stringify(s.state.schedules), before)
})
test('导入：更新现有课表或建新课表，都能一步撤销', () => {
	const s = store(legacy()), incoming = [make('物理', 2, 1, 2, [1])]
	const undo = s.importCourses({ id: 'a', entries: diffCourses(s.find('a').courses, incoming), termStart: '2026-10-12', classTimes: times.slice(0, 4) })
	assert.deepEqual([s.active().courses.map(c => c.name), s.active().termStart, s.state.classTimes.length], [['物理'], '2026-10-12', 4])
	undo()
	assert.deepEqual([s.active().courses.map(c => c.name), s.active().termStart, s.state.classTimes.length], [['高数'], '2026-10-05', 13])
	s.importCourses({ name: '大三下', courses: incoming })
	assert.deepEqual([s.state.schedules.length, s.active().name, s.active().termStart], [3, '大三下', ''])
	const undoDelete = s.removeSchedule(s.state.activeId)
	assert.equal(s.state.schedules.length, 2)
	undoDelete()
	assert.equal(s.active().name, '大三下')
})

const schedule = { name: '大三|上', termStart: '2026-10-05', courses: [make('Web 前端', 3, 6, 8, [1, 2, ...range(4, 16)], { teacher: '隋老师', room: '中心楼 504A' }), make('体育', 1, 5, 5, [1, 3, 5]), make('自习', 7, 1, 2, [], { room: '图书馆' })] }
test('分享文字：能读懂，也能原样导回', () => {
	const text = toShareText(schedule)
	assert.match(text, /周三 6-8节 1-2、4-16周 \| Web 前端 \| 隋老师 \| 中心楼 504A/)
	assert.ok(isShareText(text) && !isBackupText(text))
	const result = parseShareText('同学发来的：\n' + text.replace(/\n/g, '\r\n') + '\n谢谢')
	const pick = c => [c.name, c.teacher, c.room, c.day, c.startSection, c.endSection, c.weeks]
	assert.deepEqual(result.courses.map(pick), [schedule.courses[1], schedule.courses[0], schedule.courses[2]].map(pick))
	assert.deepEqual([result.name, result.termStart, result.notices], ['大三／上', '2026-10-05', []])
	assert.match(parseShareText(text.replace(/周日.*\n/, '')).notices[0], /没有复制完整/)
	assert.match(parseShareText(text.replace('1-5周(单)', '??')).notices[0], /1 行没读懂/)
	assert.throws(() => parseShareText('你好'), /完整复制/)
})
test('备份：全部换成备份或加到后面，可以撤销；拒绝别的文件', () => {
	const s = store(legacy()), text = toBackupText(s.exportAll()), backup = parseBackup(text)
	assert.deepEqual([backup.schedules, backup.count], [s.state.schedules, 1])
	const other = store()
	other.saveCourse({ name: '自己的', day: 1, startSection: 1, endSection: 1 })
	const undo = other.restore(parseBackup(text), 'replace')
	assert.deepEqual(other.state.schedules.map(x => x.name), ['大三上', '旧课表'])
	undo()
	assert.deepEqual(other.state.schedules.map(x => x.name), ['我的课表'])
	other.restore(parseBackup(text), 'merge'); other.restore(parseBackup(text), 'merge')
	assert.equal(new Set(other.state.schedules.map(x => x.id)).size, 5)
	assert.throws(() => parseBackup('{}'), /不是/)
	assert.throws(() => parseBackup(text.slice(0, 50)), /不完整/)
	assert.throws(() => parseBackup(text.replace('"version":3', '"version":9')), /更新的版本/)
})

test('今日：状态、下一节、跨到明天', () => {
	const plan = { termStart: '2026-10-05', courses: [make('一', 1, 1, 2, []), make('二', 1, 6, 7, []), make('三', 2, 1, 1, []), make('晚', 1, 14, 15, [])] }
	const states = (h, m) => dayAgenda(plan, times, new Date(2026, 9, 12), new Date(2026, 9, 12, h, m)).map(x => x.state).join()
	assert.equal(states(7, 0), 'next,later,unknown')
	assert.equal(states(8, 0), 'now,next,unknown')
	assert.equal(states(9, 30), 'done,next,unknown')
	assert.equal(nextClass(plan, times, new Date(2026, 9, 12, 20, 0)).course.name, '三')
	assert.equal(nextClass({ ...plan, termStart: '' }, times, new Date()), null)
})
test('提醒：逐次展开、跳过已过去的、每天只取第一节', () => {
	const plan = { termStart: '2026-10-05', courses: [make('一', 1, 1, 2, [1, 2, 3]), make('二', 1, 6, 7, [2])] }
	const all = occurrences({ schedule: plan, classTimes: times, from: new Date(2026, 9, 5, 12) })
	assert.deepEqual(all.map(x => x.title + isoOf(x.start) + ' ' + x.start.getHours()), ['一2026-10-12 8', '二2026-10-12 13', '一2026-10-19 8'])
	assert.equal(occurrences({ schedule: plan, classTimes: times, from: new Date(2026, 0, 1), firstOnly: true }).length, 3)
	const ics = toIcs(all, 20), cancel = toIcs(all, 20, { cancelled: true })
	assert.match(ics, /DTSTART:20261012T080000\r\n/)
	assert.match(ics, /TRIGGER:-PT20M/)
	assert.deepEqual(ics.match(/UID:.*/g), cancel.match(/UID:.*/g))
	assert.ok(!/VALARM/.test(cancel) && /METHOD:CANCEL/.test(cancel))
	assert.ok(ics.split('\r\n').every(line => Buffer.byteLength(line) <= 75))
})
