// 整个软件共用的状态。先写入手机存储，成功后才更新界面，保证看到的就是存下来的。
import { applyDiff, assignColors, cleanCourse, newId } from './courses.js'
import { isoOf, parseIso } from './dates.js'
import { KEYS, cleanSchedule, loadData } from './storage.js'
import { ruleFor, validateClassTimes } from './times.js'

const copy = value => JSON.parse(JSON.stringify(value))

export function createStore(reactive, kv) {
	const { data, dropped } = loadData(kv)
	const state = reactive({ ...data, now: new Date(), dropped })
	const listeners = []

	function save(patch) {
		const plain = copy(patch), written = []
		try {
			for (const name of Object.keys(plain)) { written.push(name); kv.set(KEYS[name], plain[name]) }
		} catch (error) {
			// 写到一半失败：把已写的改回去，再告诉用户。
			for (const name of written) { try { kv.set(KEYS[name], copy(state[name])) } catch (ignored) { /* 存储已满时旧值通常还在 */ } }
			throw new Error('没有保存成功，手机存储空间可能不足')
		}
		Object.assign(state, plain)
		listeners.forEach(listener => listener(Object.keys(plain)))
	}
	const find = id => state.schedules.find(item => item.id === id)
	const active = () => find(state.activeId) || null

	function editSchedule(id, change) {
		const schedules = copy(state.schedules), schedule = schedules.find(item => item.id === id)
		if (!schedule) throw new Error('这份课表已经不在了')
		const result = change(schedule)
		schedule.colors = assignColors(schedule.courses, schedule.colors)
		schedule.updatedAt = new Date().toISOString()
		save({ schedules })
		return result
	}
	/** 返回撤销函数。 */
	function undoable(names, action) {
		const before = copy(names.reduce((all, name) => ({ ...all, [name]: state[name] }), {}))
		action()
		return () => save(before)
	}
	function addSchedule(raw) {
		const { schedule } = cleanSchedule({ ...raw, id: newId(), createdAt: undefined, updatedAt: undefined })
		save({ schedules: [copy(schedule), ...copy(state.schedules)], activeId: schedule.id })
		return schedule.id
	}

	return {
		state, active, find,
		onSave(listener) { listeners.push(listener) },
		tick() { state.now = new Date() },

		addSchedule,
		select(id) { if (find(id) && id !== state.activeId) save({ activeId: id }) },
		rename(id, name) {
			const value = String(name || '').trim().slice(0, 40)
			if (!value) throw new Error('请填写课表名称')
			editSchedule(id, schedule => { schedule.name = value })
		},
		removeSchedule(id) {
			return undoable(['schedules', 'activeId'], () => {
				const schedules = state.schedules.filter(item => item.id !== id)
				save({ schedules, activeId: state.activeId === id ? schedules[0]?.id || '' : state.activeId })
			})
		},
		setTermStart(id, iso) {
			if (!parseIso(iso)) throw new Error('请选择开学日期')
			editSchedule(id, schedule => { schedule.termStart = iso; delete schedule.termGuess })
		},
		confirmTerm(id) { editSchedule(id, schedule => { delete schedule.termGuess }) },

		/** 新增或修改；没有课表时自动建一份。color 省略则自动配色。 */
		saveCourse(raw, color) {
			const course = cleanCourse(raw)
			if (!active()) addSchedule({ name: '我的课表' })
			editSchedule(state.activeId, schedule => {
				const index = schedule.courses.findIndex(item => item.id === course.id)
				if (index < 0) schedule.courses.push(course)
				else schedule.courses[index] = course
				if (Number.isInteger(color)) schedule.colors = { ...schedule.colors, [course.name]: color }
			})
			return course.id
		},
		removeCourse(id) {
			return undoable(['schedules'], () => editSchedule(state.activeId, schedule => { schedule.courses = schedule.courses.filter(item => item.id !== id) }))
		},
		/** 导入：entries 来自 diffCourses，写进已有课表；否则 courses 建成新课表。返回撤销函数。 */
		importCourses({ id, entries, ignored, name, courses, termStart, classTimes }) {
			if (classTimes?.length) { const error = validateClassTimes(classTimes); if (error) throw new Error(error) }
			return undoable(['schedules', 'activeId', 'classTimes', 'rule'], () => {
				const target = id && find(id), schedules = copy(state.schedules)
				const raw = target ? { ...copy(target), courses: applyDiff(entries, ignored) } : { name, courses }
				const { schedule, dropped: bad } = cleanSchedule(raw)
				if (bad) throw new Error('有 ' + bad + ' 条课程信息不完整，请补全后再保存')
				if (termStart) { schedule.termStart = termStart; delete schedule.termGuess }
				schedule.updatedAt = new Date().toISOString()
				if (target) schedules[schedules.findIndex(item => item.id === id)] = schedule
				else schedules.unshift(schedule)
				save({ schedules, activeId: schedule.id, ...(classTimes?.length ? { classTimes, rule: ruleFor(classTimes, state.rule) } : {}) })
			})
		},
		setClassTimes(classTimes, rule) {
			const error = validateClassTimes(classTimes)
			if (error) throw new Error(error)
			save({ classTimes: classTimes.map((slot, i) => ({ section: i + 1, start: slot.start, end: slot.end })), rule: ruleFor(classTimes, rule || state.rule) })
		},
		setSettings(patch) { save({ settings: { ...state.settings, ...patch } }) },
		setRemind(patch) { save({ remind: { ...state.remind, ...patch } }) },
		saveSchool(school) { save({ schools: [school, ...state.schools.filter(item => item.id !== school.id)] }) },
		removeSchool(id) { return undoable(['schools'], () => save({ schools: state.schools.filter(item => item.id !== id) })) },

		/** 备份只含课表、作息和学校，不含本机的提醒状态。 */
		exportAll() {
			return { app: 'curriculum', version: 3, exportedAt: isoOf(new Date()), schedules: copy(state.schedules), activeId: state.activeId, classTimes: copy(state.classTimes), rule: copy(state.rule), schools: copy(state.schools), theme: state.settings.theme }
		},
		/** mode: merge 加到现有课表后面 / replace 全部换成备份里的。返回撤销函数。 */
		restore(backup, mode) {
			return undoable(['schedules', 'activeId', 'classTimes', 'rule', 'schools', 'settings'], () => {
				const classTimes = backup.classTimes || state.classTimes
				if (mode === 'replace') return save({ schedules: backup.schedules, activeId: backup.activeId, classTimes, rule: ruleFor(classTimes, backup.rule || state.rule), schools: backup.schools, settings: { ...state.settings, theme: backup.theme || state.settings.theme } })
				const ids = new Set(state.schedules.map(item => item.id))
				const extra = backup.schedules.map(item => ids.has(item.id) ? { ...item, id: newId() } : item)
				save({ schedules: copy(state.schedules).concat(extra), activeId: state.activeId || extra[0]?.id || '' })
			})
		}
	}
}
