import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

// Exercise the page's actual validation, without mounting a browser or replacing it.
function readValidator(file, name) {
	const source = readFileSync(new URL(file, import.meta.url), 'utf8')
	const start = source.indexOf('function ' + name + '(courses) {')
	assert.ok(start >= 0, 'Missing page validation function: ' + name)
	const end = source.indexOf('\n}', start)
	assert.ok(end > start, 'Missing page validation function end: ' + name)
	const declaration = source.slice(start, end + 2)
	return new Function('preview', 'refreshTarget', declaration + '; return ' + name)(
		{ courses: [], open: false }, () => {}
	)
}

const course = weeks => ({
	id: 'audit-unlimited-weeks', name: 'AUDIT不限周次', teacher: '', room: 'A101',
	day: 1, startSection: 1, endSection: 2, weeks
})

for (const [label, file, name] of [
	['import preview', '../pages/import/import.vue', 'openPreview'],
	['webview preview', '../pages/import/webview.vue', 'validateImportedCourses']
]) {
	test(label + ' accepts explicit unlimited weeks without filling in a range', () => {
		const validate = readValidator(file, name)
		const input = course([])
		assert.doesNotThrow(() => validate([input]))
		assert.deepEqual(input.weeks, [])
	})

	test(label + ' keeps integer week boundaries valid', () => {
		const validate = readValidator(file, name)
		assert.doesNotThrow(() => validate([course([1, 60])]))
	})

	test(label + ' rejects missing, non-array and invalid week values', () => {
		const validate = readValidator(file, name)
		for (const weeks of [undefined, null, {}, '1-16', [0], [61], [1.5], ['1'], [NaN]]) {
			assert.throws(() => validate([course(weeks)]), /周次无效/)
		}
	})

	test(label + ' still rejects an empty course collection', () => {
		const validate = readValidator(file, name)
		assert.throws(() => validate([]), /未检测到有效课程/)
	})

	test(label + ' identifies the course and invalid field instead of returning partial results', () => {
		const validate = readValidator(file, name)
		for (const [field, patch] of [
			['星期', { day: 8 }], ['开始节次', { startSection: 0 }],
			['结束节次', { endSection: 31 }], ['周次', { weeks: [1, 61] }]
		]) {
			const bad = { ...course([1]), name: 'AUDIT定位课程', ...patch }
			assert.throws(() => validate([course([1]), bad]), error => error.message.includes('AUDIT定位课程') && error.message.includes(field + '无效'))
		}
	})

	test(label + ' uses an index for missing names and bounds diagnostic name text', () => {
		const validate = readValidator(file, name)
		assert.throws(() => validate([course([1]), { ...course([1]), name: '' }]), /第 2 门课程：课程名称无效/)
		const longName = '<table>' + 'private course data '.repeat(1000) + '</table>'
		assert.throws(() => validate([{ ...course(null), name: longName }]), error => error.message.length < 200 && !error.message.includes(longName) && error.message.includes('周次无效'))
	})
}
