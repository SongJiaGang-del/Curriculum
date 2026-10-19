import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import { createRequire } from 'node:module'

const LIMIT = 5 * 1024 * 1024
const chunkTitle = value => '__JW_J__' + JSON.stringify(value).replace(/[\u0000-\u0020\u007f-\uffff]/g, ch => '\\u' + ch.charCodeAt(0).toString(16).padStart(4,'0'))

function loadPage(overrides = {}, dependencies = {}) {
	const source = readFileSync(new URL('../pages/import/webview.vue', import.meta.url), 'utf8')
	const script = source.match(/<script>([\s\S]*?)<\/script>/)[1]
		.replace(/^import .*$/gm, '').replace('export default', 'module.exports =')
	const messages = [], timers = new Map()
	let nextTimer = 0
	const sandbox = {
		module: { exports: {} }, console,
		uni: { showLoading() {}, hideLoading() {}, showModal: value => messages.push(value), showToast: value => messages.push(value) },
		setTimeout(fn) { const id = ++nextTimer; timers.set(id, fn); return id },
		clearTimeout(id) { timers.delete(id) }, clearInterval() {}, ...dependencies
	}
	vm.runInNewContext(script, sandbox, { filename: 'webview.vue' })
	const options = sandbox.module.exports
	const page = { ...options.data(), ...options.methods, ...overrides }
	return { page, messages, timers }
}

function makeDocument(headers, html, frames = []) {
	const nodes = new Map()
	const table = { rows: [{ cells: headers.map(text => ({ textContent: text, innerText: text })) }] }
	return {
		title: '', documentElement: { outerHTML: html, innerText: headers.join(' ') },
		body: { innerText: headers.join(' '), appendChild(node) { nodes.set(node.id, node) } },
		querySelectorAll(selector) { return selector === 'table' ? [table] : selector === 'iframe' ? frames : [] },
		getElementById(id) { return nodes.get(id) || null },
		createElement() { return { style: {}, disabled: false } }
	}
}
const frame = doc => ({ contentDocument: doc, contentWindow: { document: doc }, src: 'https://school.example/frame' })

function injected(document) {
	let source = ''
	const { page } = loadPage({ wv: { evalJS(code) { source = code } } })
	page.injectScript()
	const context = {
		document, location: { href: 'https://school.example/schedule' }, console: { log() {}, error() {} }, setTimeout() {},
		// A real clipping attempt must change the result, not pass because DOMParser is absent.
		DOMParser: class { parseFromString() { return { querySelectorAll() { return [{ outerHTML: '<table>clipped</table>' }] } } } }
	}
	context.window = context
	vm.createContext(context)
	vm.runInContext(source, context)
	return { context, page }
}

test('injected selector prefers the complete main list document to a query iframe', () => {
	const query = makeDocument(['查询条件'], '<html>query table</html>')
	const main = makeDocument(['星期', '节次', '课表信息'], '<html><body>main list with outer labels</body></html>', [frame(query)])
	const { context } = injected(main)
	context.__ext()
	assert.equal(context.__html, main.documentElement.outerHTML)
	assert.match(main.title, /^__JW_READY__:/)
})

test('injected selector finds a sole schedule iframe after a query iframe', () => {
	const query = makeDocument(['查询条件'], '<html>query table</html>')
	const schedule = makeDocument(['星期', '节次', '课程信息'], '<html>complete iframe list</html>')
	const main = makeDocument(['门户布局'], '<html>portal</html>', [frame(query), frame(schedule)])
	const { context } = injected(main)
	context.__ext()
	assert.equal(context.__html, schedule.documentElement.outerHTML)
})

test('injected selector retains the existing weekday grid recognition', () => {
	const main = makeDocument(['节次', '星期一', '星期二'], '<html>grid</html>')
	const { context } = injected(main)
	context.__ext()
	assert.equal(context.__html, main.documentElement.outerHTML)
})

test('weekday options inside a query cell do not outrank the actual schedule iframe', () => {
	const schedule = makeDocument(['星期', '节次', '课程信息'], '<html>actual schedule</html>')
	const main = makeDocument(['星期筛选', '星期一星期二星期三'], '<html>query options</html>', [frame(schedule)])
	const { context } = injected(main)
	context.__ext()
	assert.equal(context.__html, schedule.documentElement.outerHTML)
})

test('grid weekday headers may include their date', () => {
	const main = makeDocument(['节次', '星期一（9月28日）', '星期二（9月29日）'], '<html>dated grid</html>')
	const { context } = injected(main)
	context.__ext()
	assert.equal(context.__html, main.documentElement.outerHTML)
})

test('injected selector rejects ambiguous schedule frames without choosing the first', () => {
	const a = makeDocument(['星期', '节次', '课表信息'], '<html>list A</html>')
	const b = makeDocument(['节次', '周一', '周二'], '<html>grid B</html>')
	const main = makeDocument(['门户布局'], '<html>portal</html>', [frame(a), frame(b)])
	const { context } = injected(main)
	context.__ext()
	assert.match(main.title, /^__JW_ERROR__:.*多个/)
	assert.equal(main.getElementById('__jb').disabled, false)
})

test('a query-only page reports no schedule instead of forwarding an arbitrary table', () => {
	const main = makeDocument(['查询条件'], '<html>query page</html>')
	const { context } = injected(main)
	context.__ext()
	assert.match(main.title, /^__JW_ERROR__:.*未找到/)
	assert.ok(!context.__html)
	assert.equal(main.getElementById('__jb').disabled, false)
})

test('a cross-origin frame keeps the existing message prefix and releases extraction', () => {
	const crossFrame = { contentDocument: null, src: 'https://other.example/schedule', contentWindow: { get document() { throw new Error('cross-origin') } } }
	const main = makeDocument(['门户布局'], '<html>portal</html>', [crossFrame])
	const { context } = injected(main)
	context.__ext()
	assert.equal(main.title, '__JW_CROSSORIGIN__:https://other.example/schedule')
	assert.equal(main.getElementById('__jb').disabled, false)
})

test('large documents below the limit remain byte-for-byte unchanged', () => {
	const html = '<html>outer context' + 'x'.repeat(600000) + '<table>nested content</table></html>'
	const main = makeDocument(['星期', '节次', '课表信息'], html)
	const { context } = injected(main)
	context.__ext()
	assert.equal(context.__html, html)
})

test('oversized extraction rejects instead of clipping and releases the action', () => {
	const main = makeDocument(['星期', '节次', '课程信息'], 'x'.repeat(LIMIT + 1))
	const { context } = injected(main)
	context.__ext()
	assert.match(main.title, /^__JW_ERROR__:.*5/)
	assert.ok(!context.__html)
	assert.equal(main.getElementById('__jb').disabled, false)
})

test('repeat extraction cannot replace an active payload and release permits retry', () => {
	const main = makeDocument(['节次', '周一', '周二'], '<html>first</html>')
	const { context } = injected(main)
	context.__ext()
	main.documentElement.outerHTML = '<html>second</html>'
	context.__ext()
	assert.equal(context.__html, '<html>first</html>')
	assert.equal(main.getElementById('__jb').disabled, true)
	context.__jwRelease()
	assert.equal(main.getElementById('__jb').disabled, false)
	context.__ext()
	assert.equal(context.__html, '<html>second</html>')
})

test('receiver ignores late chunks while idle', () => {
	const parsed = []
	const { page } = loadPage({ startParse: html => parsed.push(html), wv: { evalJS() {} } })
	page.onTitleUpdate(chunkTitle('late'))
	assert.equal(parsed.length, 0)
	assert.equal(page.chunks.length, 0)
})

test('receiver rejects invalid announced lengths', () => {
	for (const value of ['0', '-1', '3.5', '4garbage', 'Infinity', String(LIMIT + 1)]) {
		const { page, messages } = loadPage({ wv: { evalJS() {} } })
		page.onTitleUpdate('__JW_READY__:' + value)
		assert.equal(page.reading, false, value)
		assert.ok(messages.some(message => /长度|过大|上限|超过/.test(message.content || '')), value)
	}
})

test('receiver aborts overflowing and empty chunks and clears reader state', () => {
	for (const chunk of ['abcd', '']) {
		const parsed = [], releases = []
		const { page, messages } = loadPage({ startParse: html => parsed.push(html), wv: { evalJS: code => releases.push(code) } })
		page.onTitleUpdate('__JW_READY__:3')
		page.onTitleUpdate(chunkTitle(chunk))
		assert.equal(parsed.length, 0)
		assert.equal(page.reading, false)
		assert.equal(page.expectedLen, 0)
		assert.equal(page.chunks.length, 0)
		assert.equal(page.readTimeout, null)
		assert.ok(messages.some(message => /超出|空|中断/.test(message.content || '')))
		assert.ok(releases.some(code => code.includes('__jwRelease')))
	}
})

test('receiver parses only an exactly completed payload and releases the action', () => {
	const parsed = [], releases = []
	const { page } = loadPage({ startParse: html => parsed.push(html), wv: { evalJS: code => releases.push(code) } })
	page.onTitleUpdate('__JW_READY__:6')
	page.onTitleUpdate(chunkTitle('abc'))
	assert.equal(parsed.length, 0)
	page.onTitleUpdate(chunkTitle('def'))
	assert.deepEqual(parsed, ['abcdef'])
	assert.equal(page.reading, false)
	assert.equal(page.expectedLen, 0)
	assert.equal(page.readTimeout, null)
	assert.ok(releases.some(code => code.includes('__jwRelease')))
})

test('receiver timeout and extraction errors release and clear the reader', () => {
	for (const reason of ['timeout', 'error']) {
		const releases = []
		const { page, messages, timers } = loadPage({ wv: { evalJS: code => releases.push(code) } })
		page.onTitleUpdate('__JW_READY__:3')
		if (reason === 'timeout') timers.get(page.readTimeout)()
		else page.onTitleUpdate('__JW_ERROR__:课表页面过大')
		assert.equal(page.reading, false)
		assert.equal(page.expectedLen, 0)
		assert.equal(page.chunks.length, 0)
		assert.equal(page.readTimeout, null)
		assert.ok(messages.length > 0)
		assert.ok(releases.some(code => code.includes('__jwRelease')))
	}
})

test('injected chunks survive title whitespace normalization and preserve split UTF-16 characters', () => {
	const html='<html>\n  <body>周次：1-2周\r\n教师：测试  教师 😀\t</body></html>'
	const main=makeDocument(['星期','节次','课表信息'],html)
	const {context}=injected(main)
	context.__ext()
	let received=''
	for(let offset=0;offset<html.length;offset+=3) {
		context.__ch(offset,3)
		assert.equal(main.title,main.title.replace(/[\t\n\f\r ]+/g,' ').trim())
		received+=JSON.parse(main.title.slice(8))
	}
	assert.equal(received,html)
})

test('receiver rejects malformed encoded chunks rather than parsing a partial document', () => {
	for(const invalid of ['__JW_J__{broken','__JW_J__null','__JW_J__123','__JW_J__{}']) {
		const parsed=[]
		const {page,messages}=loadPage({startParse:html=>parsed.push(html),wv:{evalJS(){}}})
		page.onTitleUpdate('__JW_READY__:3');page.onTitleUpdate(invalid)
		assert.equal(parsed.length,0)
		assert.equal(page.reading,false)
		assert.ok(messages.some(message=>/编码|格式/.test(message.content)))
	}
})

test('active chunk progress renews the inactivity deadline', () => {
	const {page,timers}=loadPage({wv:{evalJS(){}}})
	page.onTitleUpdate('__JW_READY__:6')
	const oldDeadline=page.readTimeout
	page.onTitleUpdate(chunkTitle('abc'))
	assert.notEqual(page.readTimeout,oldDeadline)
	assert.equal(timers.has(oldDeadline),false)
	assert.equal(timers.has(page.readTimeout),true)
})

test('native parse hands off all live arrangements and the unscheduled practice notice together', () => {
	const source=['timetable.js','weeks.js','parse.js'].map(name=>readFileSync(new URL('../utils/'+name,import.meta.url),'utf8')
		.replace(/^import[^\n]*$/gm,'').replace(/^export \{[^\n]*$/gm,'').replace(/^export (?=(?:async )?function)/gm,'')).join('\n')
	const api=new Function('XLSX',source+'\nreturn {parseZhengfangHTML,parseQiangzhiHTML,getHtmlImportNotices};')(createRequire(import.meta.url)('xlsx'))
	const storage=new Map(), errors=[]
	const {page,timers}=loadPage({}, {...api,uni:{
		showLoading(){},hideLoading(){},showToast(){},navigateBack(){},
		showModal:value=>errors.push(value),getStorageSync:()=> 'zhengfang',
		setStorageSync:(key,value)=>storage.set(key,value)
	}})
	page.startParse(readFileSync(new URL('./fixtures/zhengfang-live-anonymized.html',import.meta.url),'utf8'))
	Array.from(timers.values())[0]()
	assert.equal(errors.length,0)
	assert.equal(storage.get('temp_import_courses').length,10)
	assert.equal(storage.get('temp_import_notices').length,1)
	assert.match(storage.get('temp_import_notices')[0],/专业应用基础实践/)
	assert.equal(page.parsing,false)
})
