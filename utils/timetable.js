import { getKeys, getStorage, setStorage } from './storage'

function uid() {
	return `${Date.now()}_${Math.random().toString(16).slice(2)}`
}

export function getSchedules() {
	const KEYS = getKeys()
	return getStorage(KEYS.schedules, [])
}

export function saveSchedules(list) {
	const KEYS = getKeys()
	setStorage(KEYS.schedules, list)
}

export function getActiveScheduleId() {
	const KEYS = getKeys()
	return getStorage(KEYS.activeScheduleId, '')
}

export function setActiveScheduleId(id) {
	const KEYS = getKeys()
	setStorage(KEYS.activeScheduleId, id)
}

export function getActiveSchedule() {
	const schedules = getSchedules()
	const id = getActiveScheduleId()
	if (!id) return null
	return schedules.find(s => s.id === id) || null
}

export function ensureActiveSchedule() {
	const schedules = getSchedules()
	let id = getActiveScheduleId()
	let active = id ? schedules.find(s => s.id === id) : null
	if (active) return active
	if (schedules.length === 0) return null
	id = schedules[0].id
	setActiveScheduleId(id)
	return schedules[0]
}

export function createEmptySchedule(name = '新课表') {
	const now = new Date()
	return {
		id: uid(),
		name,
		createdAt: now.toISOString(),
		updatedAt: now.toISOString(),
		courses: []
	}
}

export function addSchedule(name) {
	const schedules = getSchedules()
	const s = createEmptySchedule(name)
	schedules.unshift(s)
	saveSchedules(schedules)
	setActiveScheduleId(s.id)
	return s
}

export function deleteSchedule(id) {
	const schedules = getSchedules().filter(s => s.id !== id)
	saveSchedules(schedules)
	const active = getActiveScheduleId()
	if (active === id) {
		setActiveScheduleId(schedules[0]?.id || '')
	}
}

export function renameSchedule(id, name) {
	
	const KEYS = getKeys()
	const list = getStorage(KEYS.schedules, [])
	const target = list.find(s => s.id === id)
	if (target) {
		target.name = name
		setStorage(KEYS.schedules, list)
	}
}

export function upsertCoursesToActive(courses) {
	const schedules = getSchedules()
	const id = getActiveScheduleId()
	const s = schedules.find(it => it.id === id)
	if (!s) return
	s.courses = Array.isArray(courses) ? courses : []
	s.updatedAt = new Date().toISOString()
	saveSchedules(schedules)
}

export function appendCourseToActive(course) {
	const schedules = getSchedules()
	const id = getActiveScheduleId()
	const s = schedules.find(it => it.id === id)
	if (!s) return
	const c = course?.id ? course : newCourse(course)
	s.courses = Array.isArray(s.courses) ? [...s.courses, c] : [c]
	s.updatedAt = new Date().toISOString()
	saveSchedules(schedules)
	return c
}

export function removeCourseFromActive(courseId) {
	const schedules = getSchedules()
	const id = getActiveScheduleId()
	const s = schedules.find(it => it.id === id)
	if (!s) return
	s.courses = (s.courses || []).filter(c => c.id !== courseId)
	s.updatedAt = new Date().toISOString()
	saveSchedules(schedules)
}

export function updateCourseInActive(courseId, partial = {}) {
	const schedules = getSchedules()
	const active = schedules.find(s => s.id === getActiveScheduleId())
	const index = active?.courses?.findIndex(c => c.id === courseId) ?? -1
	if (index < 0) return null
	const previous = active.courses[index]
	const updated = { ...previous }
	for (const key of ['name', 'teacher', 'room']) {
		if (Object.prototype.hasOwnProperty.call(partial, key)) updated[key] = String(partial[key] ?? '').trim()
	}
	for (const key of ['day', 'startSection', 'endSection']) {
		if (Object.prototype.hasOwnProperty.call(partial, key)) updated[key] = Number(partial[key])
	}
	if (!updated.name || !Number.isInteger(updated.day) || updated.day < 1 || updated.day > 7
		|| !Number.isInteger(updated.startSection) || updated.startSection < 1
		|| !Number.isInteger(updated.endSection) || updated.endSection < updated.startSection) {
		throw new Error('课程名称、星期或节次无效')
	}
	if (Object.prototype.hasOwnProperty.call(partial, 'weeks')) {
		if (!Array.isArray(partial.weeks) || partial.weeks.some(w => !Number.isInteger(Number(w)) || Number(w) < 1 || Number(w) > 60)) {
			throw new Error('周次必须为1-60之间的整数')
		}
		updated.weeks = normalizeWeeks(partial.weeks)
	}
	active.courses[index] = updated
	active.updatedAt = new Date().toISOString()
	saveSchedules(schedules)
	return updated
}

export function getCourseColor(name) {
	// 通过课程名 hash 成稳定颜色
	const palette = [
		'#2563eb',
		'#7c3aed',
		'#db2777',
		'#ea580c',
		'#16a34a',
		'#0891b2',
		'#b45309',
		'#4f46e5',
		'#0f766e',
		'#be123c',
		'#ca8a04',
		'#475569',
		'#059669',
		'#c026d3',
		'#dc2626',
		'#0d9488'
	]
	let h = 5381
	for (let i = 0; i < (name || '').length; i++) {
		h = ((h << 5) + h) ^ name.charCodeAt(i)
		h = h >>> 0
	}
	return palette[h % palette.length]
}

export function normalizeWeeks(weeks) {
	const set = new Set()
		; (Array.isArray(weeks) ? weeks : []).forEach(w => {
			const n = Number(w)
			if (Number.isInteger(n) && n >= 1 && n <= 60) set.add(n)
		})
	return Array.from(set).sort((a, b) => a - b)
}

export function newCourse(partial) {
	return {
		id: uid(),
		name: partial?.name || '',
		teacher: partial?.teacher || '',
		room: partial?.room || '',
		day: Number(partial?.day || 1), // 1-7
		startSection: Number(partial?.startSection || 1),
		endSection: Number(partial?.endSection || partial?.startSection || 1),
		weeks: normalizeWeeks(partial?.weeks || []),
		source: partial?.source || ''
	}
}

export function setScheduleTermStart(scheduleId, termStart) {
	var list = getSchedules()
	var target = list.find(function(s) { return s.id === scheduleId })
	if (target) {
		target.termStart = termStart
		saveSchedules(list)
	}
}

export function getScheduleTermStart(scheduleId) {
	var list = getSchedules()
	var target = list.find(function(s) { return s.id === scheduleId })
	return target && target.termStart ? target.termStart : ''
}
