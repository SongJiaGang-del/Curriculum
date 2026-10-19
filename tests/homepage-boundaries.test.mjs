import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import vm from 'node:vm'

const moduleUrl = source => 'data:text/javascript;base64,' + Buffer.from(source).toString('base64')
const readSource = path => readFile(new URL('../' + path, import.meta.url), 'utf8')
const storageUrl = moduleUrl(await readSource('utils/storage.js'))
const timetableUrl = moduleUrl((await readSource('utils/timetable.js')).replace("'./storage'", JSON.stringify(storageUrl)))
const weeksUrl = moduleUrl((await readSource('utils/weeks.js')).replace("'./timetable'", JSON.stringify(timetableUrl)))
const dateUrl = moduleUrl((await readSource('utils/date.js')).replace("'./storage'", JSON.stringify(storageUrl)))
const storage = await import(storageUrl)
const timetable = await import(timetableUrl)
const weeks = await import(weeksUrl)
const dates = await import(dateUrl)
const homeSource = await readSource('pages/index/index.vue')

function homeHarness(course) {
	const keys = storage.getKeys()
	const state = new Map([
		[keys.schedules, [{ id: 'schedule', name: '导入课表', termStart: '2026-09-07', courses: Array.isArray(course) ? course : [course] }]],
		[keys.activeScheduleId, 'schedule'], [keys.classTimes, storage.getDefaultClassTimes()],
		[keys.termStart, '2026-09-07'], [keys.calibratedDate, '2026-09-07'],
		[keys.calibratedBaseDate, storage.toISODate(new Date())]
	])
	const modalRequests = []
	const uni = {
		getStorageSync: key => structuredClone(state.get(key) ?? ''),
		setStorageSync: (key, value) => state.set(key, structuredClone(value)),
		removeStorageSync: key => state.delete(key), showToast() {}, showModal: options => modalRequests.push(options), navigateTo() {}
	}
	globalThis.uni = uni
	const dependencies = {
		...storage, ...timetable, ...weeks, ...dates, uni, Date,
		ref: value => ({ value }), reactive: value => value,
		computed: callback => ({ get value() { return callback() } }), nextTick: callback => callback(),
		onMounted() {}, onUnmounted() {}, onShow() {}, setInterval() { return 1 }, clearInterval() {}
	}
	const script = homeSource.match(/<script setup>([\s\S]*?)<\/script>/)[1].replace(/^import .+$/gm, '')
	const exposed = 'refresh, openEdit, saveCourse, editor, groupedCourses, sectionCount, sectionRows, sectionOptions, boardHeight, groupStyle, maxWeek, displayWeek, viewWeek, weekPickerOpen, selectWeek, moveWeek, goCurrent, onTouchStart, onTouchMove, onTouchEnd, cancelWeekSwipe, onCellTap, openCourse, onLongPress, requestDelete, modal, toggleWeekPicker'
	const api = vm.runInNewContext('(function(){' + script + '\nreturn {' + exposed + '};})()', dependencies)
	api.refresh()
	return { api, state, keys, modalRequests }
}

test('imported sections 25-26 remain visible and editable with a 13-section default timetable', () => {
	const course = { id: 'imported', name: '高节次导入课程', day: 1, startSection: 25, endSection: 26, weeks: [1], source: 'excel', importRef: 'preserve' }
	const { api, state, keys } = homeHarness(course)
	assert.equal(api.sectionCount.value, 26)
	assert.equal(api.sectionRows.value.length, 26)
	assert.ok(api.sectionOptions.value.includes(26))
	const group = api.groupedCourses.value[1][0]
	const style = api.groupStyle(group)
	assert.ok(parseFloat(style.top) + parseFloat(style.height) <= api.boardHeight.value)
	api.openEdit(course)
	api.editor.form.name = '改名后的导入课程'
	api.saveCourse()
	assert.equal(api.editor.error, '')
	const saved = state.get(keys.schedules)[0].courses[0]
	assert.equal(saved.name, '改名后的导入课程')
	assert.equal(saved.startSection, 25)
	assert.equal(saved.endSection, 26)
	assert.equal(saved.id, 'imported')
	assert.equal(saved.importRef, 'preserve')
})

test('section 30 is available while an edit beyond 30 cannot persist', () => {
	const course = { id: 'last', name: '第30节', day: 1, startSection: 30, endSection: 30, weeks: [1], source: 'html' }
	const { api, state, keys } = homeHarness(course)
	assert.equal(api.sectionCount.value, 30)
	api.openEdit(course)
	api.editor.form.name = '第30节已改名'
	api.saveCourse()
	assert.equal(api.editor.error, '')
	api.openEdit(state.get(keys.schedules)[0].courses[0])
	api.editor.form.endSection = 31
	api.saveCourse()
	assert.match(api.editor.error, /范围/)
	assert.equal(state.get(keys.schedules)[0].courses[0].endSection, 30)
})

const swipeCourse = weeks => ({ id:'swipe',name:'周次测试课程',day:1,startSection:1,endSection:2,weeks })
const startTouch = (x,y) => ({touches:[{clientX:x,clientY:y}]})
const endTouch = (x,y) => ({changedTouches:[{clientX:x,clientY:y}]})
function swipe(api,from,to) { api.onTouchStart(startTouch(...from));api.onTouchMove({...startTouch(...to),preventDefault(){}});api.onTouchEnd(endTouch(...to)) }

test('week choices follow parsed course weeks, cap at 30 and default only without explicit weeks',()=>{
	for(const [courses,expected] of [
		[[swipeCourse([1,3,5])],5],[[swipeCourse([16]),swipeCourse([24])],24],
		[[swipeCourse([31,60])],30],[[swipeCourse([])],16],[[],16],
		[[swipeCourse([0,-1,1.5,NaN])],16]
	]) assert.equal(homeHarness(courses).api.maxWeek.value,expected)
})

test('week selection, arrows and return cannot display outside parsed week limits',()=>{
	const {api}=homeHarness(swipeCourse([1,3]))
	api.selectWeek(3);assert.equal(api.displayWeek.value,3)
	api.moveWeek(1);assert.equal(api.displayWeek.value,3)
	api.selectWeek(4);api.selectWeek(0);api.selectWeek(1.5);assert.equal(api.displayWeek.value,3)
	api.moveWeek(-99);assert.equal(api.displayWeek.value,1)
	api.viewWeek.value=60;assert.equal(api.displayWeek.value,3)
	api.goCurrent();assert.equal(api.displayWeek.value,1)
})

test('left and right finger swipes change exactly one week and respect both ends',()=>{
	const {api}=homeHarness(swipeCourse([1,2,3]))
	swipe(api,[260,400],[60,410]);assert.equal(api.displayWeek.value,2)
	swipe(api,[260,400],[60,400]);assert.equal(api.displayWeek.value,3)
	swipe(api,[260,400],[20,400]);assert.equal(api.displayWeek.value,3)
	swipe(api,[40,400],[250,400]);assert.equal(api.displayWeek.value,2)
	swipe(api,[40,400],[250,400]);swipe(api,[40,400],[250,400]);assert.equal(api.displayWeek.value,1)
})

test('vertical scrolling, short drags and a cancelled or multi-touch gesture do not change weeks',()=>{
	const {api}=homeHarness(swipeCourse([1,16]))
	swipe(api,[200,300],[210,550]);assert.equal(api.displayWeek.value,1)
	swipe(api,[200,300],[170,302]);assert.equal(api.displayWeek.value,1)
	api.onTouchStart(startTouch(260,400));api.cancelWeekSwipe();api.onTouchEnd(endTouch(50,400));assert.equal(api.displayWeek.value,1)
	api.onTouchStart({touches:[{clientX:260,clientY:400},{clientX:200,clientY:400}]});api.onTouchEnd(endTouch(50,400));assert.equal(api.displayWeek.value,1)
	api.onTouchStart(startTouch(260,400));api.onTouchMove({...startTouch(258,440),preventDefault(){}});api.onTouchEnd(endTouch(40,450));assert.equal(api.displayWeek.value,1)
})

test('a swipe cannot open course details, trigger a double tap or reopen the week dropdown',()=>{
	const {api}=homeHarness(swipeCourse([1,16]))
	api.onCellTap(1,1)
	swipe(api,[260,400],[50,400])
	api.onCellTap(1,1);api.onCellTap(1,1);api.openCourse(swipeCourse([1,16]));api.toggleWeekPicker()
	assert.equal(api.modal.value,'')
	assert.equal(api.weekPickerOpen.value,false)
})

test('an open week chooser or course dialog blocks background week gestures',()=>{
	const {api}=homeHarness(swipeCourse([1,16]))
	api.toggleWeekPicker();assert.equal(api.weekPickerOpen.value,true)
	swipe(api,[260,400],[50,400]);assert.equal(api.displayWeek.value,1)
	api.selectWeek(12);assert.equal(api.weekPickerOpen.value,false);assert.equal(api.displayWeek.value,12)
	api.openCourse(swipeCourse([1,16]));assert.equal(api.modal.value,'course')
	swipe(api,[260,400],[50,400]);assert.equal(api.displayWeek.value,12)
})

test('a lingering agenda swipe cannot trigger a long-press deletion confirmation',()=>{
	const {api,modalRequests}=homeHarness(swipeCourse([1,16]))
	api.onTouchStart(startTouch(260,400))
	api.requestDelete(swipeCourse([1,16]))
	assert.equal(modalRequests.length,0)
	api.onTouchMove({...startTouch(200,402),preventDefault(){}})
	api.requestDelete(swipeCourse([1,16]))
	assert.equal(modalRequests.length,0)
	api.onTouchEnd(endTouch(50,402))
	api.requestDelete(swipeCourse([1,16]))
	assert.equal(modalRequests.length,0)
	assert.equal(api.modal.value,'')
})

test('a stationary long press opens deletion confirmation only after finger release',()=>{
	const {api,modalRequests}=homeHarness(swipeCourse([1,16]))
	api.onTouchStart(startTouch(260,400))
	api.requestDelete(swipeCourse([1,16]))
	assert.equal(modalRequests.length,0)
	api.onTouchEnd(endTouch(260,400))
	assert.equal(modalRequests.length,1)
	assert.equal(modalRequests[0].title,'删除课程')
	api.openCourse(swipeCourse([1,16]))
	assert.equal(api.modal.value,'')
})

test('switching to a shorter schedule immediately clamps any previously viewed week',()=>{
	const {api,state,keys}=homeHarness(swipeCourse([24]))
	api.selectWeek(24)
	state.set(keys.schedules,[{id:'schedule',name:'短课表',termStart:'2026-09-07',courses:[swipeCourse([4])]}])
	api.refresh();assert.equal(api.maxWeek.value,4);assert.equal(api.displayWeek.value,4)
})
