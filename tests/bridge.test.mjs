// 用最小的页面替身执行注入脚本，再把标题事件交给接收器，验证两端能对上。不能代替真机。
import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import { readFileSync } from 'node:fs'
import { createReader, pageScript } from '../parser/bridge.js'
import { parsePayload } from '../parser/index.js'
import { normalizeSchoolUrl, searchSchools, SCHOOLS, systemFromUrl } from '../parser/schools.js'

const cell = text => ({ textContent: text })
const tableOf = rows => ({ rows: rows.map(cells => ({ cells: cells.map(cell) })) })
function makeDoc({ rows = [], html = '<html></html>', frames = [], values = {}, password = false }) {
	const doc = {
		title: '学生 教务系统',
		documentElement: { cloneNode: () => ({ querySelectorAll: () => [], outerHTML: html }) },
		querySelector: selector => selector.includes('password') && password ? {} : null,
		querySelectorAll: selector => selector === 'table' ? (rows.length ? [tableOf(rows)] : []) : selector.startsWith('iframe') ? frames : [],
		getElementById: id => values[id] ? { value: values[id], outerHTML: values[id] } : null
	}
	return doc
}
const frame = (doc, size = 300) => ({ contentDocument: doc, contentWindow: { document: doc, location: { pathname: '/x' } }, src: 'https://school.example/f', getBoundingClientRect: () => ({ width: size, height: size }) })
const GRID = ['节次', '星期一', '星期二（9月29日）'], LIST = ['星期', '节次', '课表信息']

// 浏览器内核会截断过长的标题（Chromium 为 4096 个字符），标题没有变化时也不会再通知。
const TITLE_LIMIT = 4096
// 运行一次完整读取。routes: { 路径片段: 文本 | null }，parse: 路径片段对应的文档替身。
async function read({ doc, path = '/portal', routes = {}, docs = {}, system = 'auto', titleLimit = TITLE_LIMIT, mangle = title => title }) {
	const calls = [], titles = []
	let reader, shown = doc.title
	const notify = value => {
		const title = mangle(String(value).replace(/\s+/g, ' ').trim().slice(0, titleLimit))
		if (title === shown) return
		shown = title
		queueMicrotask(() => reader.onTitle(title))
	}
	const location = { protocol: 'https:', host: 'jw.example.edu.cn', pathname: path }
	const window = { location }
	class XMLHttpRequest {
		open(method, url) { this.method = method; this.url = url }
		setRequestHeader() {}
		send(body) {
			calls.push({ method: this.method, url: this.url, body })
			const key = Object.keys(routes).find(item => this.url.includes(item))
			setTimeout(() => { if (key === undefined || routes[key] === null) { this.status = 404; this.onload() } else { this.status = 200; this.responseText = routes[key]; this.onload() } })
		}
	}
	class DOMParser { parseFromString(html) { return docs[html] || makeDoc({ html }) } }
	const page = new Proxy(doc, { set(target, key, value) { target[key] = value; if (key === 'title') { titles.push(value); notify(value) } return true } })
	const sandbox = vm.createContext({ window, document: page, XMLHttpRequest, DOMParser, setTimeout })
	window.document = page
	const outcome = await new Promise(resolve => {
		reader = createReader({ run: code => vm.runInContext(code, sandbox), onDone: payload => resolve({ payload }), onError: error => resolve({ error }), timeout: 400 })
		reader.start(system)
	})
	return { ...outcome, calls, titles, title: doc.title, reader }
}

test('注入脚本是可独立执行的 ES5 源码', () => {
	const source = pageScript(1, 'auto')
	assert.doesNotThrow(() => new vm.Script(source))
	assert.doesNotMatch(source, /=>|\blet\b|\bconst\b|`|\basync\b/)
})
test('普通页面：完整带回内容，空白、中文、表情不变，结束后恢复原标题', async () => {
	const html = '<html>  多个   空格\n换行\t😀 ' + '课'.repeat(5000) + '</html>'
	const { payload, title, titles } = await read({ doc: makeDoc({ rows: [GRID], html }) })
	assert.equal(payload.html, html)
	assert.equal(title, '学生 教务系统')
	assert.ok(titles.filter(item => item.startsWith('__KBD')).length >= 3)
})
test('标题被截断：中文密集的真实课表能完整带回，上限更低的机型自动缩小数据块', async () => {
	const live = readFileSync(new URL('./fixtures/zhengfang-live-anonymized.html', import.meta.url), 'utf8')
	for (const html of [live, '<html>' + '课'.repeat(5000) + '</html>']) for (const titleLimit of [4096, 1024, 512, 128]) {
		const { payload, error, titles } = await read({ doc: makeDoc({ rows: [GRID], html }), titleLimit })
		assert.equal(error, undefined, '上限 ' + titleLimit)
		assert.equal(payload.html, html)
		if (titleLimit === TITLE_LIMIT) assert.ok(titles.every(title => title.length <= TITLE_LIMIT), '正常情况下不应触发截断')
	}
})
test('标题被截断：正方接口返回的课程列表（汉字和引号密集）能完整带回', async () => {
	const kbList = Array.from({ length: 30 }, (_, index) => ({ kcmc: '大学英语与应用统计学' + index, xm: '欧阳老师', cdmc: '教学楼第三阶梯教室', xqj: '3', xqjmc: '星期三', jcs: '1-2', jc: '1-2节', zcd: '1-8周,9-16周(双)' }))
	const { payload, error } = await read({ doc: makeDoc({ rows: [GRID], html: '<html>grid</html>', values: { xnm: '2025', xqm: '3' } }), path: '/jwglxt/kbcx/a.html', routes: { cxXsgrkb: JSON.stringify({ kbList }) } })
	assert.equal(error, undefined)
	assert.deepEqual(payload.api.courses.kbList, kbList)
})
test('正方：任意已登录页面都能读，学年学期取自查询页，不带走个人信息', async () => {
	const index = makeDoc({ values: { xnm: '2026', xqm: '3' } })
	const kb = { xsxx: { XM: '张同学', XH: '20260001' }, kbList: [{ kcmc: '高等数学', xm: '王老师', cdmc: 'A101', xqj: '1', jcs: '1-2', zcd: '1-16周', xh_id: '20260001' }], sjkList: [] }
	const { payload, calls } = await read({
		doc: makeDoc({}), path: '/proxy/jwglxt/xtgl/index_initMenu.html', docs: { INDEX: index },
		routes: { cxXskbcxIndex: 'INDEX', cxXsgrkb: JSON.stringify(kb), cxZcByXnxq: '[{"zs":"1","rq":"2026-10-05/2026-10-11"}]', cxRjc: '[{"jcmc":"1","qssj":"08:00","jssj":"08:45"}]' }
	})
	assert.ok(calls.every(call => call.url.startsWith('https://jw.example.edu.cn/proxy/jwglxt/kbcx/')))
	assert.match(calls.find(call => call.url.includes('cxXsgrkb')).body, /xnm=2026&xqm=3/)
	assert.doesNotMatch(JSON.stringify(payload), /张同学|20260001/)
	const result = parsePayload(payload)
	assert.equal(result.courses[0].name, '高等数学')
	assert.equal(result.termStart, '2026-10-05')
	assert.equal(result.classTimes.length, 1)
})
test('正方：接口不可用时仍带回页面表格', async () => {
	const { payload } = await read({ doc: makeDoc({ rows: [LIST], html: '<html>list</html>', values: { xnm: '2026', xqm: '3' } }), path: '/jwglxt/kbcx/a.html' })
	assert.equal(payload.html, '<html>list</html>')
	assert.equal(payload.api.courses, undefined)
})
test('强智：不在课表页时自动取课表页和教学周历', async () => {
	const kb = makeDoc({ rows: [['节次', '星期一', '星期二']], html: '<html>kb</html>', values: { xnxq01id: '2026-2027-1' } })
	const { payload, calls } = await read({ doc: makeDoc({}), path: '/jsxsd/framework/main.jsp', routes: { 'xskb_list.do': 'kbtable', jxzl_query: 'CAL' }, docs: { kbtable: kb, CAL: makeDoc({ values: { kbtable: '<table>周历</table>' } }) } })
	assert.equal(payload.html, '<html>kb</html>')
	assert.equal(payload.calendar, '<table>周历</table>')
	assert.deepEqual(calls.map(call => call.method), ['GET', 'POST'])
	assert.equal(calls[1].body, 'xnxq01id=2026-2027-1')
})
test('子页面：跳过查询表格；隐藏的旧标签页不算；两个都显示时要求只留一个', async () => {
	const query = makeDoc({ rows: [['星期筛选', '星期一星期二']] }), a = makeDoc({ rows: [LIST], html: '<html>A</html>' }), b = makeDoc({ rows: [GRID], html: '<html>B</html>' })
	assert.equal((await read({ doc: makeDoc({ frames: [frame(query), frame(a)] }) })).payload.html, '<html>A</html>')
	assert.equal((await read({ doc: makeDoc({ frames: [frame(a, 0), frame(b)] }) })).payload.html, '<html>B</html>')
	assert.match((await read({ doc: makeDoc({ frames: [frame(a), frame(b)] }) })).error, /多个课表/)
	assert.equal((await read({ doc: makeDoc({ rows: [GRID], html: '<html>main</html>', frames: [frame(a)] }) })).payload.html, '<html>main</html>')
})
test('失败原因分得清：未登录、跨域子页面、找不到课表', async () => {
	assert.match((await read({ doc: makeDoc({ password: true }) })).error, /登录/)
	const cross = { get contentDocument() { throw new Error('cross-origin') }, src: 'https://other.example/', getBoundingClientRect: () => ({ width: 300, height: 300 }) }
	const result = await read({ doc: makeDoc({ frames: [cross] }) })
	assert.match(result.error, /子页面/)
	assert.equal(result.title, '学生 教务系统')
	assert.match((await read({ doc: makeDoc({}) })).error, /个人课表/)
})
test('传输损坏、超时、跳转都会中止，之后可以重新读取', async () => {
	const doc = () => makeDoc({ rows: [GRID], html: '<html>' + 'x'.repeat(5000) + '</html>' })
	assert.match((await read({ doc: doc(), mangle: title => title.startsWith('__KBD') ? title.slice(0, -5) : title })).error, /不完整/)
	assert.match((await read({ doc: doc(), mangle: title => title.startsWith('__KBD') ? '' : title })).error, /超时/)
	const errors = [], sent = []
	const reader = createReader({ run: code => sent.push(code), onDone() {}, onError: message => errors.push(message) })
	reader.start('auto'); reader.navigated()
	assert.match(errors[0], /跳转/)
	assert.equal(reader.active, false)
	reader.start('auto')
	reader.onTitle('__KBE1:none|')
	assert.equal(reader.active, true, '上一次读取的标题不影响这一次')
	reader.onTitle('__KBR2:0')
	assert.equal(errors.length, 2)
	assert.ok(sent.at(-1).includes('stop()'))
})
test('学校网址：补全协议、识别系统、拒绝非网页地址', () => {
	assert.equal(normalizeSchoolUrl(' JW.Example.edu.cn/jwglxt '), 'http://jw.example.edu.cn/jwglxt')
	assert.equal(normalizeSchoolUrl('https://10.0.0.8:8080/jsxsd/'), 'https://10.0.0.8:8080/jsxsd/')
	for (const url of ['', 'javascript:alert(1)', 'file:///etc/passwd', 'abc', 'http://']) assert.throws(() => normalizeSchoolUrl(url))
	assert.equal(systemFromUrl('http://a.edu.cn/jwglxt'), 'zhengfang')
	assert.equal(systemFromUrl('http://a.edu.cn/jsxsd/framework'), 'qiangzhi')
	assert.equal(systemFromUrl('http://a.edu.cn/'), 'auto')
	for (const school of SCHOOLS) assert.equal(normalizeSchoolUrl(school.url), school.url)
	assert.deepEqual(searchSchools(SCHOOLS, '强智').map(school => school.name), ['贵州中医药大学'])
})
