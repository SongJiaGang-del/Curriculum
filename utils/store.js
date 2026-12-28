import { computed, reactive } from 'vue'
import { createStore } from './store-core.js'
import { uniStorage } from './storage.js'
import { weekCount } from './courses.js'
import { weekNumber } from './dates.js'

const store = createStore(reactive, uniStorage)
export default store
export const state = store.state

export const schedule = computed(() => store.active())
/** 今天是第几周；没有课表或没设开学日期时为 null，开学前小于 1。 */
export const currentWeek = computed(() => schedule.value ? weekNumber(state.now, schedule.value.termStart) : null)
export const totalWeeks = computed(() => schedule.value ? weekCount(schedule.value.courses) : 16)
/** 一屏要画多少节：作息表与课程取大。 */
export const sectionCount = computed(() => Math.max(state.classTimes.length, ...(schedule.value ? schedule.value.courses.map(course => course.endSection) : [0])))
