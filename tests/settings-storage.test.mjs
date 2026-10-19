import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import vm from 'node:vm'

const storageSource = await readFile(new URL('../utils/storage.js', import.meta.url), 'utf8')
const storage = await import('data:text/javascript;base64,' + Buffer.from(storageSource).toString('base64'))
const settingsSource = await readFile(new URL('../pages/setting/setting.vue', import.meta.url), 'utf8')

function settingsHarness() {
	const keys = storage.getKeys()
	const state = new Map([
		[keys.schedules, [{ id: 'a', name: '课表A', termStart: '2026-09-07', courses: [] }, { id: 'b', name: '课表B', termStart: '2026-08-31', courses: [] }]],
		[keys.activeScheduleId, 'a'], [keys.termStart, '2026-09-01'], [keys.classTimes, storage.getDefaultClassTimes()]
	])
	const dialogs = [], callbacks = {}
	const read = key => structuredClone(state.get(key) ?? '')
	const write = (key, value) => state.set(key, structuredClone(value))
	const uni = { getStorageSync: read, setStorageSync: write, removeStorageSync: key => state.delete(key), showToast() {}, showModal: options => dialogs.push(options) }
	globalThis.uni = uni
	const getSchedules = () => read(keys.schedules)
	const updateSchedule = (id, values) => write(keys.schedules, getSchedules().map(item => item.id === id ? { ...item, ...values } : item))
	const dependencies = {
		...storage, uni, Date, console,
		ref: value => ({ value }), reactive: value => value, computed: callback => ({ get value() { return callback() } }),
		onLoad: callback => { callbacks.load = callback }, onShow: callback => { callbacks.show = callback },
		getSchedules, getActiveScheduleId: () => read(keys.activeScheduleId), setActiveScheduleId: id => write(keys.activeScheduleId, id),
		getScheduleTermStart: id => getSchedules().find(item => item.id === id)?.termStart || '',
		setScheduleTermStart: (id, termStart) => updateSchedule(id, { termStart }),
		renameSchedule: (id, name) => updateSchedule(id, { name }),
		addSchedule: name => { const item = { id: 'created', name, courses: [] }; write(keys.schedules, [item, ...getSchedules()]); write(keys.activeScheduleId, item.id); return item },
		deleteSchedule: id => { const remaining = getSchedules().filter(item => item.id !== id); write(keys.schedules, remaining); if (read(keys.activeScheduleId) === id) write(keys.activeScheduleId, remaining[0]?.id || '') },
		calcWeekNo: (current, start) => Math.floor((Date.UTC(current.getFullYear(), current.getMonth(), current.getDate()) - Date.UTC(start.getFullYear(), start.getMonth(), start.getDate())) / 604800000) + 1,
		isoToday: () => '2026-09-30', getEffectiveToday: () => new Date(2026, 8, 30), toISODateOnly: storage.toISODate,
		setCalibratedDate: iso => write(keys.calibratedDate, iso), clearCalibratedDate: () => write(keys.calibratedDate, '')
	}
	const script = settingsSource.match(/<script setup>([\s\S]*?)<\/script>/)[1].replace(/^import .+$/gm, '')
	const exposed = 'refreshAll, refreshSchedules, saveDate, switchSchedule, selectTab, delSchedule, saveTimes, handleStartTimeChange, rememberStartTime, applyGenerate, resetTimes, saveScheduleName, openAdd, openRename, termStart, calDate, editingScheduleId, dateError, dateDirty, activeId, schedules, times, gen, timesError, nameEditor, computedWeekText, tab'
	const api = vm.runInNewContext('(function(){' + script + '\nreturn {' + exposed + '};})()', dependencies)
	callbacks.load({})
	return { api, keys, state, read, write, dialogs, callbacks }
}

test('default timing remains 5+4+4 and 13 sections', () => {
	const list = storage.getDefaultClassTimes()
	assert.equal(list.length, 13)
	assert.equal(list[0].start, '08:00')
	assert.equal(list[4].end, '12:00')
	assert.equal(list[5].start, '13:30')
	assert.equal(list[9].start, '18:30')
	assert.equal(storage.validateClassTimes(list), '')
})

test('clock values reject impossible and backwards ranges', () => {
	assert.equal(storage.parseTimeToMinutes('00:00'), 0)
	assert.equal(storage.parseTimeToMinutes('23:59'), 1439)
	for (const value of ['99:99', '24:00', '12:60', '8:00', '', null]) assert.equal(storage.parseTimeToMinutes(value), null)
	assert.match(storage.validateClassTimes([{ start: '09:00', end: '08:00' }]), /晚于/)
	assert.match(storage.validateClassTimes([{ start: '08:00', end: '08:00' }]), /晚于/)
	assert.match(storage.validateClassTimes([{ start: '08:00', end: '09:00' }, { start: '08:50', end: '09:30' }]), /重叠/)
})

test('zero breaks are preserved and unused periods may have zero sections', () => {
	const list = storage.generateClassTimes('08:00', 3, '13:30', 0, '18:30', 0, 40, 0)
	assert.deepEqual(list.map(item => item.start), ['08:00', '08:40', '09:20'])
	assert.equal(storage.generateClassTimes('00:00', 30, '13:30', 0, '18:30', 0, 1, 0).length, 30)
	assert.equal(storage.generateClassTimes('08:00', 1, '13:30', 0, '18:30', 0, 40, 10).length, 1)
})

test('generation rejects fractional, missing, excessive, overlapping and overnight rules', () => {
	const invalid = [
		['99:99', 5, '13:30', 4, '18:30', 4, 40, 10],
		['08:00', 1.5, '13:30', 4, '18:30', 4, 40, 10],
		['08:00', 31, '13:30', 0, '18:30', 0, 1, 0],
		['08:00', 0, '13:30', 0, '18:30', 0, 40, 10],
		['08:00', 5, '13:30', 4, '18:30', 4, '', 10],
		['08:00', 5, '13:30', 4, '18:30', 4, 0, 10],
		['08:00', 5, '13:30', 4, '18:30', 4, 40, -1],
		['08:00', 5, '09:30', 4, '18:30', 4, 40, 10],
		['23:30', 1, '13:30', 0, '18:30', 0, 40, 0]
	]
	for (const args of invalid) assert.throws(() => storage.generateClassTimes(...args))
})

test('saving invalid times leaves persisted class times untouched', () => {
	const { api, read, keys } = settingsHarness()
	const original = read(keys.classTimes)
	api.times.value[0].start = '99:99'
	api.saveTimes()
	assert.match(api.timesError.value, /有效时间/)
	assert.deepEqual(read(keys.classTimes), original)
	api.resetTimes()
	api.times.value[0].end = '07:00'
	api.saveTimes()
	assert.match(api.timesError.value, /晚于/)
	assert.deepEqual(read(keys.classTimes), original)
})

test('unapplied generation changes cannot save old times with new rules', () => {
	const { api, read, keys } = settingsHarness()
	const persisted = read(keys.classTimes)
	api.times.value[0].end = '08:35'
	api.gen.morningSections = 4
	api.saveTimes()
	assert.match(api.timesError.value, /先.*生成时间表/)
	assert.deepEqual(read(keys.classTimes), persisted)
	assert.equal(read(keys.classTimeRule), '')
	assert.equal(api.times.value.length, 13)
	assert.equal(api.times.value[0].end, '08:35', 'blocked save must retain manual draft')
	api.applyGenerate()
	assert.equal(api.times.value.length, 12)
	api.times.value[0].end = '08:35'
	api.saveTimes()
	assert.equal(api.timesError.value, '')
	assert.equal(read(keys.classTimes).length, 12)
	assert.equal(read(keys.classTimeRule).morningSections, 4)
	assert.equal(read(keys.classTimes)[0].end, '08:35')
})

test('30-section rules save consistently and 31 sections are rejected', () => {
	const { api, read, keys } = settingsHarness()
	Object.assign(api.gen, { morningStart: '00:00', morningSections: 30, afternoonSections: 0, eveningSections: 0, classMin: 1, breakMin: 0 })
	api.applyGenerate()
	api.saveTimes()
	assert.equal(api.timesError.value, '')
	assert.equal(read(keys.classTimes).length, 30)
	assert.equal(read(keys.classTimeRule).morningSections, 30)
	api.gen.morningSections = 31
	api.applyGenerate()
	assert.match(api.timesError.value, /30/)
	assert.equal(read(keys.classTimes).length, 30)
	assert.equal(api.times.value.length, 30)
})

test('start-time adjustment retains zero-minute breaks and does not change another period', () => {
	const { api } = settingsHarness()
	api.gen.breakMin = 0
	api.applyGenerate()
	api.times.value[0].start = '08:10'
	api.handleStartTimeChange(api.times.value[0])
	assert.equal(api.times.value[0].end, '08:50')
	assert.equal(api.times.value[1].start, '08:50')
	assert.equal(api.times.value[5].start, '13:30')
	api.times.value[0].end = '08:45'
	api.rememberStartTime(api.times.value[0])
	api.handleStartTimeChange(api.times.value[0])
	assert.equal(api.times.value[0].end, '08:45')
})

test('switching schedules loads the selected term date before saving', () => {
	const { api, read, keys } = settingsHarness()
	api.switchSchedule('b')
	assert.equal(api.editingScheduleId.value, 'b')
	assert.equal(api.termStart.value, '2026-08-31')
	api.termStart.value = '2026-09-14'
	api.saveDate()
	assert.equal(read(keys.schedules).find(item => item.id === 'a').termStart, '2026-09-07')
	assert.equal(read(keys.schedules).find(item => item.id === 'b').termStart, '2026-09-14')
	assert.equal(read(keys.termStart), '2026-09-01')
})

test('a stale date editor cannot write its draft into a newly active schedule', () => {
	const { api, read, write, keys } = settingsHarness()
	api.termStart.value = '2026-09-21'
	write(keys.activeScheduleId, 'b')
	api.saveDate()
	assert.match(api.dateError.value, /已改变/)
	assert.equal(api.termStart.value, '2026-08-31')
	assert.equal(read(keys.schedules).find(item => item.id === 'a').termStart, '2026-09-07')
	assert.equal(read(keys.schedules).find(item => item.id === 'b').termStart, '2026-08-31')
})

test('invalid calendar dates do not persist and non-Monday dates are valid', () => {
	const { api, read, keys } = settingsHarness()
	api.termStart.value = '2026-02-30'
	api.saveDate()
	assert.match(api.dateError.value, /有效/)
	assert.equal(read(keys.schedules)[0].termStart, '2026-09-07')
	api.termStart.value = '2026-09-01'
	api.saveDate()
	assert.equal(read(keys.schedules)[0].termStart, '2026-09-01')
})

test('deletion requires both confirmations and only removes the selected ID', () => {
	const { api, dialogs, read, keys } = settingsHarness()
	api.delSchedule(read(keys.schedules)[0])
	assert.equal(dialogs.length, 1)
	dialogs[0].success({ confirm: true })
	assert.equal(dialogs.length, 2)
	assert.equal(read(keys.schedules).length, 2)
	dialogs[1].success({ confirm: false })
	assert.equal(read(keys.schedules).length, 2)
	api.delSchedule(read(keys.schedules)[0])
	dialogs[2].success({ confirm: true })
	dialogs[3].success({ confirm: true })
	assert.deepEqual(read(keys.schedules).map(item => item.id), ['b'])
})

test('deleting another schedule preserves the active schedule date draft', () => {
	const { api, dialogs, read, keys } = settingsHarness()
	api.termStart.value = '2026-09-21'
	api.calDate.value = '2026-10-01'
	api.delSchedule(read(keys.schedules).find(item => item.id === 'b'))
	dialogs[0].success({ confirm: true })
	dialogs[1].success({ confirm: true })
	assert.deepEqual(read(keys.schedules).map(item => item.id), ['a'])
	assert.equal(api.editingScheduleId.value, 'a')
	assert.equal(api.termStart.value, '2026-09-21')
	assert.equal(api.calDate.value, '2026-10-01')
	assert.equal(api.dateDirty.value, true)
	assert.equal(read(keys.schedules)[0].termStart, '2026-09-07', 'deleting B must not save the draft of A')
})
