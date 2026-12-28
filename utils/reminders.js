// 上课提醒。
// App：在系统日历里单独建一个“课表提醒”日历，关闭时把整个日历删掉，不会留下任何日程。
// 网页版：导出 .ics 文件；关闭时导出同一批日程的取消文件。
import { occurrences } from './agenda.js'
import { native } from './native.js'
import store, { schedule, state } from './store.js'

export const LEADS = [5, 10, 15, 20, 30, 45]

export function plan(options = state.remind) {
	return schedule.value ? occurrences({ schedule: schedule.value, classTimes: state.classTimes, from: new Date(), firstOnly: options.firstOnly }) : []
}
const toRow = item => ({ title: item.title, room: item.room, note: [item.teacher, item.note].filter(Boolean).join('　'), start: item.start.getTime(), end: item.end.getTime() })
const describe = items => { const last = items[items.length - 1]; return last ? (last.start.getMonth() + 1) + '月' + last.start.getDate() + '日' : '' }

// #ifdef APP-PLUS
function permission() {
	return new Promise((resolve, reject) => {
		plus.android.requestPermissions(['android.permission.READ_CALENDAR', 'android.permission.WRITE_CALENDAR'], result => {
			if (result.granted.length === 2) resolve()
			else reject(new Error(result.deniedAlways.length ? '日历权限被关闭了，请到系统设置里允许「课表」使用日历' : '需要日历权限才能设置提醒'))
		}, () => reject(new Error('没能申请日历权限，请到系统设置里允许「课表」使用日历')))
	})
}
function write(options) {
	const items = plan(options), rows = items.map(toRow), signature = JSON.stringify([options.lead, rows.map(row => [row.title, row.room, row.note, row.start, row.end])])
	if (options.on && signature === state.remind.signature) return state.remind.count
	const answer = String(native('syncCalendar', JSON.stringify(rows), options.lead))
	if (!/^ok:\d+$/.test(answer)) store.setRemind({ signature: '' })
	if (!/^ok:\d+$/.test(answer)) throw new Error(answer.replace(/^error:/, '') || '没能写入系统日历')
	store.setRemind({ lead: options.lead, firstOnly: options.firstOnly, on: true, signature, count: items.length, until: describe(items) })
	return items.length
}
// #endif

/** 开启或按新设置重写；返回写入的次数。 */
export async function turnOn(options) {
	const next = { ...state.remind, ...options }
	if (!schedule.value || !schedule.value.termStart) throw new Error('请先设置本周是第几周')
	if (!plan(next).length) throw new Error('后面没有要提醒的课')
	// #ifdef APP-PLUS
	await permission()
	return write({ ...next, on: state.remind.on })
	// #endif
	// #ifndef APP-PLUS
	return 0
	// #endif
}

/** 关闭提醒，并确认系统日历里一条都不剩。 */
export async function turnOff() {
	// #ifdef APP-PLUS
	await permission()
	const left = Number(native('clearCalendar'))
	if (left !== 0) throw new Error('还有 ' + left + ' 条没有删掉，请再点一次')
	// #endif
	store.setRemind({ on: false, signature: '', count: 0, until: '' })
}

export function initReminders() {
	// #ifdef APP-PLUS
	let timer = null
	const refresh = () => {
		if (!state.remind.on) return
		// 课表改动后自动重写；没有日历权限或写入失败时在提醒页显示。
		try { write({ ...state.remind }); state.remindError = '' } catch (error) { state.remindError = error && error.message || '日历没有更新' }
	}
	store.onSave(names => {
		if (!names.some(name => name === 'schedules' || name === 'activeId' || name === 'classTimes')) return
		clearTimeout(timer)
		timer = setTimeout(refresh, 1500)
	})
	// #endif
}
