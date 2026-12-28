// 桌面小组件：把接下来的课写给原生端，由它按当前时间显示。
import { occurrences } from './agenda.js'
import { splitRoom } from './courses.js'
import { native } from './native.js'
import store, { schedule, state } from './store.js'

const plain = value => String(value || '').replace(/[\t\r\n]+/g, ' ')

/** 第一行是没有课时的说明，其余每行一节课：开始、结束（毫秒）、课程、门牌、楼名。 */
export function widgetText(current, classTimes, now) {
	if (!current || !current.courses.length) return '还没有课表，点这里导入'
	if (!current.termStart) return '点这里设置本周是第几周'
	const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
	const lines = occurrences({ schedule: current, classTimes, from: new Date(today - 1) }).map(item => {
		const room = splitRoom(item.room)
		return [item.start.getTime(), item.end.getTime(), plain(item.title), plain(room.main) || '教室待定', plain(room.sub)].join('\t')
	})
	return ['本学期的课都上完了', ...lines].join('\n')
}

export function refreshWidget() {
	// #ifdef APP-PLUS
	try { native('saveWidget', widgetText(schedule.value, state.classTimes, new Date())) } catch (error) { console.warn('widget', error && error.message) }
	// #endif
}

export function initWidget() {
	// #ifdef APP-PLUS
	let timer = null
	store.onSave(names => {
		if (!names.some(name => name === 'schedules' || name === 'activeId' || name === 'classTimes')) return
		clearTimeout(timer)
		timer = setTimeout(refreshWidget, 400)
	})
	setTimeout(refreshWidget, 1200)
	// #endif
}
