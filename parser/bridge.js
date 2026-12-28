// 从教务网页取回课表。
//
// App 里教务页面运行在独立的 plus.webview 中，唯一稳定的回传通道是 document.title
// （titleUpdate 事件）。流程：App 注入 pageScript -> 页面收集数据并报告长度 ->
// App 按块索取 -> 收齐后恢复原标题。每次读取带一个编号，过期的标题会被忽略。

export const LIMIT = 5 * 1024 * 1024
// 每块编码后的最大长度。Chromium 会把标题截断到 4096 个字符，而一个汉字编码后占 6 个，
// 所以必须按编码后的长度切块。个别机型上限更低，收到残缺的块时减半重取，直到 MIN_ROOM。
const ROOM = 3000
const MIN_ROOM = 60
const PREFIX = '__KB'

/* 在教务页面里执行。必须自包含并使用 ES5 语法：它会以源码文本注入，不能引用外部变量，也不能被转译出辅助函数。 */
function collect(options) {
	var id = options.id, limit = options.limit, prefix = options.prefix
	var originalTitle = document.title
	var state = window.__kbReader = { id: id, data: '', chunk: chunk, stop: stop }
	var errors = []

	function say(kind, value) { document.title = prefix + kind + id + ':' + (value || '') }
	function active() { return window.__kbReader === state }
	function stop() { if (active()) { state.data = ''; window.__kbReader = null; document.title = originalTitle } }
	function fail(code, message) { if (active()) say('E', code + '|' + String(message || '').replace(/\s+/g, ' ').slice(0, 300)) }
	// 标题会折叠空白，所以每块都编码成不含空白的 ASCII JSON。
	// room 是编码后的长度上限；它也写进标题，保证缩小重取时标题一定变化，否则不会触发通知。
	function chunk(offset, room) {
		if (!active()) return
		var body = ''
		for (var at = offset; at < state.data.length; at++) {
			var piece = JSON.stringify(state.data.charAt(at)).slice(1, -1).replace(/[\u0000-\u0020\u007f-\uffff]/g, escaped)
			if (body.length + piece.length > room) break
			body += piece
		}
		say('D', offset + ':' + room + ':"' + body + '"')
	}
	function escaped(ch) { return '\\u' + ('0000' + ch.charCodeAt(0).toString(16)).slice(-4) }

	function request(method, url, body, done) {
		var finished = false
		function end(error, text) { if (!finished) { finished = true; done(error, text) } }
		try {
			var xhr = new XMLHttpRequest()
			xhr.open(method, url, true)
			xhr.timeout = 10000
			if (method === 'POST') xhr.setRequestHeader('Content-Type', 'application/x-www-form-urlencoded;charset=UTF-8')
			xhr.setRequestHeader('X-Requested-With', 'XMLHttpRequest')
			xhr.onload = function () { xhr.status >= 200 && xhr.status < 300 ? end(null, xhr.responseText) : end('HTTP ' + xhr.status) }
			xhr.onerror = function () { end('网络错误') }
			xhr.ontimeout = function () { end('请求超时') }
			xhr.send(body || null)
		} catch (error) { end(String(error && error.message || error)) }
	}
	function json(text) { try { return JSON.parse(text) } catch (error) { return null } }

	// 当前页面与同源子页面（教务系统大量使用 iframe）。
	var pages = [], blocked = ''
	function walk(doc, win, depth, visible) {
		pages.push({ doc: doc, win: win, visible: visible })
		if (depth > 3) return
		var frames = doc.querySelectorAll('iframe,frame')
		for (var i = 0; i < frames.length; i++) {
			var child = null
			try { child = frames[i].contentDocument || frames[i].contentWindow && frames[i].contentWindow.document } catch (error) { child = null }
			if (child && child.documentElement) walk(child, frames[i].contentWindow, depth + 1, visible && shown(frames[i]))
			else if (!blocked && shown(frames[i])) blocked = frames[i].src || ''
		}
	}
	function shown(element) {
		try { var box = element.getBoundingClientRect(); return box.width > 40 && box.height > 40 } catch (error) { return true }
	}
	function text(node) { return String(node && (node.textContent || node.innerText) || '').replace(/\s+/g, '') }
	function isSchedule(doc) {
		var tables = doc.querySelectorAll('table')
		for (var i = 0; i < tables.length; i++) {
			var rows = tables[i].rows || []
			for (var r = 0; r < Math.min(rows.length, 12); r++) {
				var cells = rows[r].cells || [], days = 0, day = false, section = false, info = false
				for (var c = 0; c < cells.length; c++) {
					var label = text(cells[c])
					if (/^(?:星期|周|礼拜)[一二三四五六日天](?:$|[（(]?\d)/.test(label)) days++
					if (/^(?:星期|周几|上课星期)$/.test(label)) day = true
					if (/^(?:上课)?节次$/.test(label)) section = true
					if (/^(?:课表|课程)(?:信息|安排|详情)$/.test(label)) info = true
				}
				if (days >= 2 || day && section && info) return true
			}
		}
		return false
	}
	// 只带走课表需要的内容：去掉脚本、样式、图片和表单里已填的内容。
	function snapshot(doc) {
		var copy = doc.documentElement.cloneNode(true)
		var junk = copy.querySelectorAll('script,style,link,meta,noscript,svg,img,iframe,frame,input,textarea,select,video,canvas,object')
		for (var i = junk.length - 1; i >= 0; i--) if (junk[i].parentNode) junk[i].parentNode.removeChild(junk[i])
		return copy.outerHTML
	}
	function selected(name, root) {
		var list = root ? [{ doc: root }] : pages
		for (var i = 0; i < list.length; i++) {
			var element = list[i].doc.getElementById(name)
			if (element && element.value) return String(element.value)
		}
		return ''
	}
	function base(folder) {
		for (var i = 0; i < pages.length; i++) {
			var place = null
			try { place = pages[i].win.location } catch (error) { place = null }
			if (!place || !place.pathname) continue
			var at = place.pathname.toLowerCase().indexOf('/' + folder + '/')
			if (at >= 0) return place.protocol + '//' + place.host + place.pathname.slice(0, at) + '/' + folder + '/'
		}
		return ''
	}
	function encode(data) {
		var parts = []
		for (var key in data) parts.push(key + '=' + encodeURIComponent(data[key]))
		return parts.join('&')
	}
	function pick(list, keys) {
		var result = []
		for (var i = 0; list && i < list.length; i++) {
			var row = {}
			for (var k = 0; k < keys.length; k++) if (list[i] && list[i][keys[k]] != null) row[keys[k]] = list[i][keys[k]]
			result.push(row)
		}
		return result
	}
	function rowsOf(value) { return value && (value.items || value.rows || value.data) || value }

	// ---- 正方：xnm 学年、xqm 学期 ----
	function zhengfang(root, result, done) {
		var year = selected('xnm'), term = selected('xqm')
		if (year && term) return load(year, term)
		request('GET', root + 'kbcx/xskbcx_cxXskbcxIndex.html?gnmkdm=N2151&layout=default', '', function (error, html) {
			var doc = html ? new DOMParser().parseFromString(html, 'text/html') : null
			year = doc ? selected('xnm', doc) : ''; term = doc ? selected('xqm', doc) : ''
			if (year && term) load(year, term)
			else { errors.push(error || '没有读到当前学年学期'); done() }
		})
		function load(xnm, xqm) {
			var body = encode({ xnm: xnm, xqm: xqm, kzlx: 'ck', xsdm: '', kclbdm: '', kclxdm: '' }), left = 3
			function ready() { if (--left === 0) done() }
			result.term = xnm + '-' + xqm
			request('POST', root + 'kbcx/xskbcx_cxXsgrkb.html?gnmkdm=N2151', body, function (error, answer) {
				var data = answer && json(answer)
				// 只取排课字段，返回数据里的个人信息不带走。
				if (data && data.kbList) result.api.courses = { kbList: pick(data.kbList, ['kcmc', 'xm', 'cdmc', 'xqj', 'xqjmc', 'jcs', 'jc', 'zcd']), sjkList: pick(data.sjkList, ['kcmc', 'sjkcgs', 'jsxm', 'xm', 'qsjsz', 'zcd']) }
				else errors.push(error || '课表接口没有返回数据')
				ready()
			})
			request('POST', root + 'kbcx/xskbcxZccx_cxZcByXnxq.html?gnmkdm=N2154', encode({ xnm: xnm, xqm: xqm }), function (error, answer) {
				var data = rowsOf(answer && json(answer))
				if (data && data.length) result.api.weeks = pick(data, ['zs', 'zcmc', 'zc', 'rq', 'zcrq', 'ksrq'])
				ready()
			})
			request('POST', root + 'kbcx/xskbcx_cxRjc.html?gnmkdm=N2151', body, function (error, answer) {
				var data = rowsOf(answer && json(answer))
				if (data && data.length) result.api.times = pick(data, ['jcmc', 'jcdm', 'qssj', 'jssj'])
				ready()
			})
		}
	}

	// ---- 强智：课表页 + 教学周历 ----
	function qiangzhi(root, result, done) {
		var term = selected('xnxq01id')
		if (result.html) return calendar()
		request('GET', root + 'xskb/xskb_list.do', '', function (error, html) {
			if (html && /kbcontent|kbtable/i.test(html)) {
				var doc = new DOMParser().parseFromString(html, 'text/html')
				if (isSchedule(doc)) { result.html = snapshot(doc); term = term || selected('xnxq01id', doc) }
			} else errors.push(error || '课表页没有返回数据')
			calendar()
		})
		function calendar() {
			request(term ? 'POST' : 'GET', root + 'jxzl/jxzl_query', term ? encode({ xnxq01id: term }) : '', function (error, html) {
				if (html) {
					var table = new DOMParser().parseFromString(html, 'text/html').getElementById('kbtable')
					if (table) result.calendar = table.outerHTML
				}
				done()
			})
		}
	}

	try {
		walk(document, window, 0, true)
		var found = []
		for (var i = 0; i < pages.length; i++) if (isSchedule(pages[i].doc)) found.push(pages[i])
		// 同时存在多个课表子页面（多标签教务系统）时，只认正显示着的那个。
		var visible = []
		for (var v = 0; v < found.length; v++) if (found[v].visible) visible.push(found[v])
		if (visible.length > 1 && visible[0].doc === document) visible = [visible[0]]
		if (visible.length > 1) return fail('many', '页面里同时打开了多个课表，请只留一个再读取')
		var target = visible[0] || (found.length === 1 ? found[0] : null)
		var result = { system: options.system, html: target ? snapshot(target.doc) : '', api: {}, calendar: '', term: '' }
		var zf = base('jwglxt'), qz = base('jsxsd')
		var finish = function () {
			if (!active()) return
			if (!result.html && !result.api.courses) {
				for (var p = 0; p < pages.length; p++) if (pages[p].doc.querySelector('input[type=password]')) return fail('login', '')
				if (blocked) return fail('frame', blocked)
				return fail('none', errors[0])
			}
			state.data = JSON.stringify(result)
			if (state.data.length > limit) return fail('large', '')
			say('R', String(state.data.length))
		}
		if (zf) { result.system = 'zhengfang'; zhengfang(zf, result, finish) }
		else if (qz) { result.system = 'qiangzhi'; qiangzhi(qz, result, finish) }
		else finish()
	} catch (error) { fail('error', error && error.message) }
}

export function pageScript(id, system) {
	return '(' + collect.toString() + ')(' + JSON.stringify({ id, system: system || 'auto', limit: LIMIT, prefix: PREFIX }) + ');'
}

const FAILURES = {
	login: '还没有登录。请先在页面里登录教务系统，再点「读取课表」。',
	frame: '课表在一个无法读取的子页面里。请把它单独打开后重试，或改用粘贴导入。',
	none: '没有找到课表。请打开「个人课表」页面，等课程显示出来后重试。',
	large: '页面内容太大。请只打开个人课表页面后重试。',
	many: '页面里同时打开了多个课表，请只留一个再读取。'
}

/**
 * App 一侧的接收器，与界面无关。
 * run(js) 在教务页面执行脚本；onProgress(0~1)、onDone(payload)、onError(message)。
 */
export function createReader({ run, onProgress = () => {}, onDone, onError, timeout = 25000, later = setTimeout, cancel = clearTimeout }) {
	let id = 0, active = false, expected = 0, parts = [], received = 0, room = ROOM, timer = null

	function finish(callback, value) {
		if (!active) return
		active = false
		cancel(timer)
		parts = []
		// 恢复页面标题并释放数据。
		try { run('if(window.__kbReader)window.__kbReader.stop();') } catch (error) { /* 页面可能已关闭 */ }
		callback(value)
	}
	const fail = message => finish(onError, message)
	function watch() {
		cancel(timer)
		timer = later(() => fail('读取超时。请确认网络正常、停留在课表页面后重试。'), timeout)
	}
	function send(script) {
		try { run(script) } catch (error) { fail('无法在教务页面上读取，请重新打开后再试。') }
	}
	const ask = () => send('if(window.__kbReader)window.__kbReader.chunk(' + received + ',' + room + ');')
	function shrink() {
		if (room <= MIN_ROOM) return fail('传输的数据不完整，请重试。')
		room = Math.max(MIN_ROOM, Math.floor(room / 2))
		watch()
		ask()
	}

	return {
		get active() { return active },
		start(system) {
			if (active) return
			id++; active = true; expected = 0; received = 0; room = ROOM; parts = []
			watch()
			onProgress(0)
			send(pageScript(id, system))
		},
		stop() { if (active) finish(() => {}) },
		/** 页面跳转时调用：已注入的脚本随旧页面一起消失。 */
		navigated() { if (active) fail('读取时页面发生了跳转。请等课表显示出来后重试。') },
		onTitle(title) {
			if (!active || typeof title !== 'string' || !title.startsWith(PREFIX)) return
			const match = title.match(/^__KB([RDE])(\d+):([\s\S]*)$/)
			if (!match || Number(match[2]) !== id) return
			const value = match[3]
			if (match[1] === 'E') {
				const [code, detail] = [value.split('|')[0], value.slice(value.indexOf('|') + 1)]
				return fail(FAILURES[code] || '读取失败：' + (detail || '页面脚本出错') + '。可以改用粘贴导入。')
			}
			if (match[1] === 'R') {
				if (expected) return
				expected = Number(value)
				if (!/^\d+$/.test(value) || !expected || expected > LIMIT) return fail('页面返回的数据长度不对，请重试。')
				watch()
				return ask()
			}
			// 数据块：D<编号>:<偏移>:<长度上限>:<JSON 字符串>
			const block = value.match(/^(\d+):(\d+):(.*)$/)
			if (!expected || !block || Number(block[1]) !== received || Number(block[2]) !== room) return // 重复或过期的通知
			let part
			try { part = JSON.parse(block[3]) } catch (error) { return shrink() } // 标题被截断
			if (typeof part !== 'string' || !part || received + part.length > expected) return fail('传输的数据不完整，请重试。')
			parts.push(part)
			received += part.length
			onProgress(received / expected)
			if (received < expected) { watch(); return ask() }
			let payload
			try { payload = JSON.parse(parts.join('')) } catch (error) { return fail('传输的数据不完整，请重试。') }
			finish(onDone, payload)
		}
	}
}
