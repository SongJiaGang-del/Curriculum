// 课程落到具体日期和钟点：今日页、提醒和桌面小组件共用。
import { addDays, isoOf, mondayOf, parseIso, weekNumber, weekdayOf } from './dates.js'
import { coursesOn, lastWeek } from './courses.js'
import { parseClock } from './times.js'

export const minutesOf = date => date.getHours() * 60 + date.getMinutes()

/** 某节课的起止分钟数；作息表没有这一节时返回 null。 */
export function clockOf(course, classTimes) {
	const start = parseClock(classTimes[course.startSection - 1]?.start), end = parseClock(classTimes[course.endSection - 1]?.end)
	return start === null || end === null ? null : { start, end, startText: classTimes[course.startSection - 1].start, endText: classTimes[course.endSection - 1].end }
}

/** 某一天的课，带钟点与状态：done 已结束 / now 上课中 / next 下一节 / later / unknown 没有作息。 */
export function dayAgenda(schedule, classTimes, date, now = null) {
	const week = weekNumber(date, schedule?.termStart)
	if (!schedule || week === null || week < 1) return []
	const today = now && isoOf(now) === isoOf(date), minute = now ? minutesOf(now) : 0
	let hasNext = false
	return coursesOn(schedule.courses, weekdayOf(date), week).map(course => {
		const clock = clockOf(course, classTimes)
		let state = 'later'
		if (!clock) state = 'unknown'
		else if (today && minute >= clock.end) state = 'done'
		else if (today && minute >= clock.start) state = 'now'
		else if (today && !hasNext) { state = 'next'; hasNext = true }
		return { course, clock, state }
	})
}

/** 从 now 往后找最近的一节课（含正在上的），最多看 60 天。 */
export function nextClass(schedule, classTimes, now) {
	if (!schedule || !schedule.courses.length || !parseIso(schedule.termStart)) return null
	for (let offset = 0; offset < 60; offset++) {
		const date = addDays(now, offset)
		const found = dayAgenda(schedule, classTimes, date, now).find(item => offset ? true : item.state === 'now' || item.state === 'next')
		if (found) return { ...found, date, offset }
	}
	return null
}

export function durationText(minutes) {
	if (minutes < 60) return minutes + ' 分钟'
	const rest = minutes % 60
	return Math.floor(minutes / 60) + ' 小时' + (rest ? ' ' + rest + ' 分钟' : '')
}

/**
 * 从 from 起到学期结束的每一次课，供日历提醒使用。
 * firstOnly：每天只取第一节。没写周次的课按学期最后一周（没有则 20 周）截止。
 */
export function occurrences({ schedule, classTimes, from, firstOnly = false }) {
	const start = parseIso(schedule?.termStart)
	if (!start) return []
	const weeks = Math.min(60, lastWeek(schedule.courses) || 20), monday = mondayOf(start), result = []
	for (let day = 0; day < weeks * 7; day++) {
		const date = addDays(monday, day)
		let items = dayAgenda(schedule, classTimes, date).filter(item => item.clock)
		if (firstOnly) items = items.slice(0, 1)
		for (const { course, clock } of items) {
			const at = minutes => new Date(date.getFullYear(), date.getMonth(), date.getDate(), Math.floor(minutes / 60), minutes % 60)
			const begin = at(clock.start)
			if (begin <= from) continue
			result.push({ uid: course.id + '-' + isoOf(date), title: course.name, room: course.room, teacher: course.teacher, note: course.note || '', start: begin, end: at(clock.end) })
		}
	}
	return result
}
