<template>
	<view class="page">
		<!-- #ifdef H5 -->
		<view class="manual-page">
			<view class="page-heading"><text class="eyebrow">教务系统 · 浏览器版</text><view class="page-title">浏览器手动导入</view><view class="page-description">在学校网页复制课表，回到这里解析核对。</view></view>
			<view class="import-steps" aria-label="导入流程"><view class="step current"><text class="step-number">1</text><text>复制课表</text></view><view class="step" :class="{ current: h5Preview.length }"><text class="step-number">2</text><text>解析核对</text></view><view class="step"><text class="step-number">3</text><text>返回保存</text></view></view>
			<view class="manual-panel card">
				<view class="section-heading">从学校教务网页复制</view>
				<view class="source-info"><text class="school-name">{{ schoolName || '所选教务系统' }}</text><text class="source-url">{{ url || '未提供学校地址，请从导入页选择学校。' }}</text></view>
				<view class="instructions"><view><text class="instruction-number">1.</text><text>打开学校教务网页，自行登录并进入个人课表。</text></view><view><text class="instruction-number">2.</text><text>在电脑浏览器中右键课表并选择「检查」，在元素面板选中包含完整课表的 table 节点，右键选择「复制 → 复制 outerHTML」。</text></view><view><text class="instruction-number">3.</text><text>回到本页粘贴代码，解析后核对课程，再返回确认保存。</text></view></view>
				<button class="btn btn-primary source-action" :disabled="busy || !url" @click="openTargetInBrowser" role="button" :tabindex="(busy || !url) ? -1 : 0" :aria-disabled="busy || !url" @keydown.enter.prevent="!(busy || !url) && openTargetInBrowser()" @keydown.space.prevent="!(busy || !url) && openTargetInBrowser()">打开学校教务网页</button>
				<view class="boundary-note">浏览器不能自动读取另一网站的登录状态或页面内容。App 端可在支持的正方、强智课表页面提取；手机浏览器不便复制代码时，可使用学校导出的 Excel 文件。</view>
			</view>
			<view class="manual-panel card">
				<view class="section-heading">粘贴课表代码</view><view class="section-description">请保留完整的 table 表格，课程会先进入预览。</view>
				<label class="label" for="school-html">课表 HTML</label><textarea id="school-html" class="html-textarea" v-model="h5Html" :maxlength="-1" :disabled="busy" aria-label="学校课表 HTML" placeholder="在这里粘贴复制的课表 HTML" @input="onH5HtmlInput" />
				<view class="form-actions"><button class="btn btn-primary" :disabled="busy" @click="parseH5Html" role="button" :tabindex="(busy) ? -1 : 0" :aria-disabled="busy" @keydown.enter.prevent="!(busy) && parseH5Html()" @keydown.space.prevent="!(busy) && parseH5Html()">{{ parsing ? '正在解析…' : '解析并预览' }}</button><button class="btn btn-ghost" :disabled="busy" @click="readClipboardAndParse" role="button" :tabindex="(busy) ? -1 : 0" :aria-disabled="busy" @keydown.enter.prevent="!(busy) && readClipboardAndParse()" @keydown.space.prevent="!(busy) && readClipboardAndParse()">{{ clipboardReading ? '正在读取…' : '读取剪贴板' }}</button><button class="text-button" :disabled="busy || !h5Html" @click="clearH5Debug" role="button" :tabindex="(busy || !h5Html) ? -1 : 0" :aria-disabled="busy || !h5Html" @keydown.enter.prevent="!(busy || !h5Html) && clearH5Debug()" @keydown.space.prevent="!(busy || !h5Html) && clearH5Debug()">清空</button></view>
				<view v-if="h5Error" class="inline-error" role="alert">{{ h5Error }}</view>
			</view>
			<view v-if="h5Preview.length" class="manual-panel card">
				<view class="preview-heading"><view><view class="section-heading">核对课程</view><view class="section-description">请检查每条上课安排的星期、节次、地点与周次。</view></view><text class="count-tag">{{ h5Preview.length }} 条</text></view>
				<view v-for="note in h5Notices" :key="note" class="import-notice" role="status">{{ note }}</view>
				<view class="course-list"><view class="course-row" v-for="c in h5Preview" :key="c.id"><view class="course-name">{{ c.name }}</view><view class="course-facts"><text class="course-time">{{ dayLabel(c.day) }} · {{ c.startSection }}–{{ c.endSection }} 节</text><text>教室：{{ c.room || '未填写' }}</text><text>教师：{{ c.teacher || '未填写' }}</text></view><view class="course-weeks">周次：{{ weeksText(c.weeks) }}</view></view></view>
				<view class="save-area"><view class="save-note">下一步会返回导入页；确认替换后，课程才会保存到当前课表。</view><button class="btn btn-primary" :disabled="busy || !h5Preview.length" @click="saveH5Preview" role="button" :tabindex="(busy || !h5Preview.length) ? -1 : 0" :aria-disabled="busy || !h5Preview.length" @keydown.enter.prevent="!(busy || !h5Preview.length) && saveH5Preview()" @keydown.space.prevent="!(busy || !h5Preview.length) && saveH5Preview()">{{ saving ? '正在返回…' : '返回确认保存' }}</button></view>
			</view>
		</view>
		<!-- #endif -->
	</view>
</template>

<script>
import { parseZhengfangHTML, parseQiangzhiHTML, getHtmlImportNotices } from '@/utils/parse'
import { formatWeeksText } from '@/utils/weeks'

function validateImportedCourses(courses) {
	if (!Array.isArray(courses) || !courses.length) throw new Error('未检测到有效课程，请检查课表内容。')
	courses.forEach((c, index) => {
		const name = typeof c?.name === 'string' ? c.name.trim().replace(/\s+/g, ' ').slice(0, 40) : ''
		const label = name ? '课程「' + name + '」' : '第 ' + (index + 1) + ' 门课程'
		const fail = (field, reason) => { throw new Error(label + '：' + field + '无效，' + reason + '。') }
		if (!name) fail('课程名称', '请填写非空名称')
		if (!Number.isInteger(c.day) || c.day < 1 || c.day > 7) fail('星期', '应为 1 至 7 的整数')
		if (!Number.isInteger(c.startSection) || c.startSection < 1 || c.startSection > 30) fail('开始节次', '应为 1 至 30 的整数')
		if (!Number.isInteger(c.endSection) || c.endSection < c.startSection || c.endSection > 30) fail('结束节次', '应为不小于开始节次且不超过 30 的整数')
		if (!Array.isArray(c.weeks)) fail('周次', '应为周次数组，空数组表示不限周次')
		const invalidWeek = c.weeks.findIndex(w => !Number.isInteger(w) || w < 1 || w > 60)
		if (invalidWeek >= 0) fail('周次', '第 ' + (invalidWeek + 1) + ' 项应为 1 至 60 的整数')
	})
	return courses
}
export default {
	data() {
		return { url: '', clearCache: false, wv: null, parsing: false, chunks: [], expectedLen: 0, timer: null, reading: false, readTimeout: null, h5Html: '', h5Preview: [], h5Notices: [], h5Error: '', schoolName: '', clipboardReading: false, saving: false }
	},
	computed: { busy() { return this.parsing || this.clipboardReading || this.saving } },
	onLoad(options) {
		this.url = options.url ? decodeURIComponent(options.url) : ''
		this.schoolName = options.school ? decodeURIComponent(options.school) : ''
		this.clearCache = options.clearCache === '1'
	},
	onReady() {
		// #ifdef APP-PLUS
		this.createNativeWebview()
		// #endif
	},
	onUnload() { this.cleanup() },
	methods: {
		cleanup() {
			if (this.timer) { clearInterval(this.timer); this.timer = null }
			if (this.reading) uni.hideLoading()
			this.resetReader()
			if (this.wv) {
				try { this.wv.removeEventListener('loaded') } catch (e) {}
				try { this.wv.removeEventListener('titleUpdate') } catch (e) {}
				try { this.wv.close('none') } catch (e) {}
				this.wv = null
			}
		},
		createNativeWebview() {
			var self = this

			if (typeof plus === 'undefined') {
				uni.showModal({
					title: '不支持',
					content: '当前环境不支持，请使用 Excel/HTML 导入',
					showCancel: false,
					success: function () { uni.navigateBack() }
				})
				return
			}

			if (self.clearCache) {
				try {
					plus.navigator.removeAllCookie()
					plus.cache.clear()
				} catch (e) {}
				uni.showToast({ title: '已切换学校，请重新登录', icon: 'none', duration: 2000 })
			}

			var currentWebview = null
			try {
				var pages = getCurrentPages()
				var page = pages[pages.length - 1]
				currentWebview = page.$getAppWebview()
			} catch (e) {}

			if (!currentWebview) {
				try { currentWebview = plus.webview.currentWebview() } catch (e) {}
			}

			if (!currentWebview) {
				uni.showModal({
					title: '初始化失败',
					content: '无法获取页面实例',
					showCancel: false,
					success: function () { uni.navigateBack() }
				})
				return
			}

			var sysInfo = uni.getSystemInfoSync()
			var top = (sysInfo.statusBarHeight || 25) + 44

			var wvId = 'jw_' + Date.now()
			self.wv = plus.webview.create(self.url, wvId, {
				top: top + 'px',
				bottom: '0px',
				left: '0px',
				right: '0px'
			})

			currentWebview.append(self.wv)

			self.wv.addEventListener('loaded', function () {
				if (self.reading) self.abortRead('读取期间页面发生跳转，请停留在个人课表页面后重新提取。')
				else self.resetReader()
				setTimeout(function () {
					self.injectScript()
				}, 1000)
			})

			self.wv.addEventListener('titleUpdate', function (e) {
				self.onTitleUpdate(e.title)
			})

			self.timer = setInterval(function () {
				if (self.wv && !self.reading) {
					self.injectScript()
				}
			}, 4000)
		},


		injectScript() {
			if (!this.wv) return
			// 注入函数须保持自包含，不能引用应用作用域。
			var script = '(' + function () {
				if (window.__jw && document.getElementById('__jb')) return
				window.__jw = 1
				if (typeof window.__jwBusy !== 'boolean') window.__jwBusy = false
				window.__jwRelease = function () {
					window.__jwBusy = false; window.__html = ''
					var b = document.getElementById('__jb')
					if (b) { b.disabled = false; b.innerText = '提取课表'; b.style.background = '#485EDB' }
				}
				function makeButton() {
					if (document.getElementById('__jb')) return
					if (!document.body) { setTimeout(makeButton, 800); return }
					var b = document.createElement('button')
					b.type = 'button'; b.id = '__jb'; b.innerText = '提取课表'; b.disabled = window.__jwBusy
					var t = b.style
					t.position = 'fixed'; t.bottom = '110px'; t.right = '20px'; t.zIndex = '2147483647'
					t.background = '#485EDB'; t.color = '#FDFDFF'; t.padding = '14px 22px'; t.borderRadius = '28px'
					t.fontSize = '16px'; t.fontWeight = 'bold'; t.boxShadow = '0 6px 16px rgba(72,94,219,0.22)'
					t.cursor = 'pointer'; t.border = '0'; t.minHeight = '44px'; t.textAlign = 'center'; t.lineHeight = '1.2'
					b.onclick = function (e) { e.preventDefault(); e.stopPropagation(); window.__ext() }
					document.body.appendChild(b)
				}
				function looksLikeSchedule(doc) {
					try {
						var tables = doc.querySelectorAll('table')
						for (var i = 0; i < tables.length; i++) {
							var rows = tables[i].rows || []
							for (var r = 0; r < Math.min(rows.length, 8); r++) {
								var cells = rows[r].cells || []
								var monday = false, tuesday = false, weekday = false, section = false, info = false
								for (var c = 0; c < cells.length; c++) {
									var text = String(cells[c].textContent || cells[c].innerText || '').replace(/\s+/g, '')
									if (/^(?:星期|周)一(?:$|[（(]?\d)/.test(text)) monday = true
									if (/^(?:星期|周)二(?:$|[（(]?\d)/.test(text)) tuesday = true
									if (/^(?:星期|周几)$/.test(text)) weekday = true
									if (text === '节次') section = true
									if (/(?:课表|课程)信息/.test(text)) info = true
								}
								if ((monday && tuesday) || (weekday && section && info)) return true
							}
						}
					} catch (error) {}
					return false
				}
				window.__ext = function () {
					if (window.__jwBusy) return
					window.__jwBusy = true
					var b = document.getElementById('__jb')
					if (b) { b.disabled = true; b.innerText = '正在读取…'; b.style.background = '#66718A' }
					try {
						var html = '', crossSrc = '', candidates = []
						if (looksLikeSchedule(document)) html = document.documentElement.outerHTML
						else {
							var frames = document.querySelectorAll('iframe')
							for (var i = 0; i < frames.length; i++) {
								try {
									var d = frames[i].contentDocument || (frames[i].contentWindow && frames[i].contentWindow.document)
									if (d && d.documentElement && looksLikeSchedule(d)) candidates.push(d.documentElement.outerHTML)
								} catch (error) {
									try { if (!crossSrc) crossSrc = frames[i].src || frames[i].getAttribute('src') || '' } catch (ignored) {}
								}
							}
							if (candidates.length > 1) throw new Error('检测到多个课表子页面，请打开目标课表的独立页面后重试，或使用 HTML 导入。')
							if (candidates.length === 1) html = candidates[0]
							else if (crossSrc) { window.__jwRelease(); document.title = '__JW_CROSSORIGIN__:' + crossSrc; return }
						}
						if (!html) throw new Error('未找到明确的课表，请进入个人课表页面后重试，或使用 HTML 导入。')
						if (html.length > 5 * 1024 * 1024) throw new Error('页面内容超过 5 Mi 字符上限，请打开个人课表独立页面后重试，或使用 HTML / Excel 导入。')
						// 保留完整文档，不拼接 table，以免丢失上下文或重复嵌套表。
						window.__html = html
						document.title = '__JW_READY__:' + html.length
					} catch (error) {
						window.__jwRelease()
						document.title = '__JW_ERROR__:' + String((error && error.message) || '读取课表页面失败，请重试。').slice(0, 400)
					}
				}
				window.__ch = function (offset, size) {
					if (!window.__jwBusy) return
					// document.title 会折叠空白。使用无空白的 ASCII JSON，
					// 保留换行、连续空格和 UTF-16 字符（包括块边界的代理项）。
					var chunk = (window.__html || '').substring(offset, offset + size)
					document.title = '__JW_J__' + JSON.stringify(chunk).replace(/[\u0000-\u0020\u007f-\uffff]/g, function (ch) {
						return '\\u' + ('0000' + ch.charCodeAt(0).toString(16)).slice(-4)
					})
				}
				makeButton()
				setTimeout(makeButton, 500); setTimeout(makeButton, 1500); setTimeout(makeButton, 3000)
			}.toString() + ')();'
			try { this.wv.evalJS(script) } catch (error) { this.abortRead('无法在教务页面启动提取，请重新打开个人课表或使用 HTML 导入。') }
		},
		releaseExtraction() {
			if (!this.wv) return
			try { this.wv.evalJS('if(typeof window.__jwRelease==="function")window.__jwRelease();') } catch (error) {}
		},
		resetReader(releaseButton = true) {
			if (this.readTimeout) clearTimeout(this.readTimeout)
			this.readTimeout = null; this.reading = false; this.chunks = []; this.expectedLen = 0
			if (releaseButton) this.releaseExtraction()
		},
		abortRead(message) {
			this.resetReader(); uni.hideLoading()
			uni.showModal({ title: '读取课表失败', content: message, showCancel: false })
		},
		armReadTimeout() {
			if (this.readTimeout) clearTimeout(this.readTimeout)
			var self = this
			this.readTimeout = setTimeout(function () { if (self.reading) self.abortRead('读取超时，请停留在个人课表页面重试，或使用 HTML 导入。') }, 15000)
		},
		onTitleUpdate(title) {
			if (!title) return
			if (title.indexOf('__JW_ERROR__:') === 0) {
				this.abortRead(title.slice('__JW_ERROR__:'.length).slice(0, 400) || '读取页面失败，请重试。'); return
			}
			if (title.indexOf('__JW_CROSSORIGIN__:') === 0) {
				this.resetReader(); uni.hideLoading()
				var src = title.slice('__JW_CROSSORIGIN__:'.length)
				uni.showModal({ title: '子页面无法直接读取', content: '页面包含无法直接读取的子页面。如果课表位于该页面，请单独打开后重试，或复制课表 HTML 使用「HTML 导入」：\n' + src, showCancel: false }); return
			}
			if (title.indexOf('__JW_READY__:') === 0) {
				if (this.reading) return
				if (this.parsing) { this.releaseExtraction(); return }
				var rawLength = title.slice('__JW_READY__:'.length), len = Number(rawLength)
				if (!/^[1-9]\d*$/.test(rawLength) || !Number.isSafeInteger(len) || len > 5 * 1024 * 1024) { this.abortRead('页面长度无效或超过 5 Mi 字符上限，请重新打开个人课表后重试。'); return }
				this.resetReader(false); this.expectedLen = len; this.reading = true
				uni.showLoading({ title: '正在读取页面…', mask: true })
				var self = this
				this.armReadTimeout()
				setTimeout(function () { self.requestChunk(0) }, 200); return
			}
			if (title.indexOf('__JW_J__') === 0) {
				if (!this.reading) return
				var chunk
				try { chunk = JSON.parse(title.substring(8)) }
				catch (error) { this.abortRead('页面内容传输异常：数据块编码无效，请重新提取。'); return }
				if (typeof chunk !== 'string') { this.abortRead('页面内容传输异常：数据块格式无效，请重新提取。'); return }
				if (!chunk.length) { this.abortRead('页面内容传输中断：收到空数据块，请重新提取。'); return }
				var received = this.chunks.reduce(function (sum, item) { return sum + item.length }, 0) + chunk.length
				if (received > this.expectedLen) { this.abortRead('页面内容传输异常：长度超出预期，请重新提取。'); return }
				this.chunks.push(chunk)
				if (received === this.expectedLen) {
					var html = this.chunks.join('')
					this.resetReader(); uni.hideLoading(); this.startParse(html)
				} else {
					this.armReadTimeout()
					var self = this
					setTimeout(function () { self.requestChunk(received) }, 30)
				}
			}
		},
		requestChunk(offset) {
			if (!this.wv || !this.reading) return
			try { this.wv.evalJS('window.__ch(' + offset + ',2000);') }
			catch (error) { this.abortRead('无法继续读取页面，请重新提取课表。') }
		},
		parseCoursesBySystem(html) {
			var system = ''
			try { system = uni.getStorageSync('__last_jw_system') || '' } catch (e) {}
			if (system === 'qiangzhi') return parseQiangzhiHTML(html)
			return parseZhengfangHTML(html)
		},
		openTargetInBrowser() {
			if (this.busy || !this.url) return
			// #ifdef H5
			if (typeof window !== 'undefined') window.open(this.url, '_blank', 'noopener,noreferrer')
			// #endif
		},
		async readClipboardAndParse() {
			if (this.busy) return
			this.h5Preview = []; this.h5Notices = []; this.h5Error = ''
			// #ifdef H5
			if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.readText) {
				this.clipboardReading = true
				try { this.h5Html = await navigator.clipboard.readText(); this.clipboardReading = false; await this.parseH5Html() }
				catch (e) { this.h5Error = '浏览器未允许读取剪贴板。请直接粘贴 HTML，再点击「解析并预览」。' }
				finally { this.clipboardReading = false }
				return
			}
			// #endif
			this.h5Error = '当前环境不支持读取剪贴板，请直接粘贴 HTML，再点击「解析并预览」。'
		},
		async parseH5Html() {
			if (this.busy) return
			this.h5Preview = []; this.h5Notices = []; this.h5Error = ''
			if (!String(this.h5Html || '').trim()) { this.h5Error = '请先粘贴包含 table 的课表 HTML。'; return }
			this.parsing = true
			try { await new Promise(resolve => setTimeout(resolve, 80)); this.h5Preview = validateImportedCourses(this.parseCoursesBySystem(this.h5Html)); this.h5Notices = getHtmlImportNotices(this.h5Html) }
			catch (e) { this.h5Preview = []; this.h5Notices = []; this.h5Error = (e && e.message) || '解析失败，请确认复制的是完整课表表格。' }
			finally { this.parsing = false }
		},
		saveH5Preview() {
			if (this.busy || !this.h5Preview.length) return
			this.saving = true
			try {
				uni.setStorageSync('temp_import_notices', this.h5Notices)
				uni.setStorageSync('temp_import_courses', validateImportedCourses(this.h5Preview))
				uni.navigateBack({ delta: 1, fail: () => { uni.redirectTo({ url: '/pages/import/import', fail: () => { this.saving = false; this.h5Error = '无法返回导入页，请使用页面返回按钮重试。' } }) } })
			} catch (e) { this.saving = false; this.h5Error = (e && e.message) || '无法传递导入结果，请重试。' }
		},
		onH5HtmlInput() { this.h5Preview = []; this.h5Notices = []; this.h5Error = '' },
		clearH5Debug() { if (this.busy) return; this.h5Html = ''; this.h5Preview = []; this.h5Notices = []; this.h5Error = '' },
		dayLabel(day) { return ['周?', '周一', '周二', '周三', '周四', '周五', '周六', '周日'][Number(day) || 0] || '周?' },
		weeksText(weeks) { return formatWeeksText(weeks) },
		startParse(html) {
			if (this.parsing) return
			this.parsing = true
			uni.showLoading({ title: '正在解析课表…', mask: true })
			var self = this
			setTimeout(function () {
				try {
					var courses = validateImportedCourses(self.parseCoursesBySystem(html))
					uni.setStorageSync('temp_import_notices', getHtmlImportNotices(html))
					uni.setStorageSync('temp_import_courses', courses)
					uni.showToast({ title: '解析到 ' + courses.length + ' 条安排，请确认保存', icon: 'none', duration: 1500 })
					setTimeout(function () { uni.navigateBack() }, 1500)
				} catch (error) {
					uni.showModal({ title: '解析失败', content: ((error && error.message) || '未知错误').substring(0, 1400), showCancel: false })
				} finally { self.parsing = false; uni.hideLoading() }
			}, 200)
		}
	}
}
</script>

<style scoped>
.page { width: 100%; min-height: 100vh; background: var(--bg); color: var(--ink); }
.manual-page { max-width: 920px; margin: 0 auto; padding: 28px 28px 40px; box-sizing: border-box; }
.page-heading { margin: 4px 0 26px; }.eyebrow { color: var(--brand); font-size: 12px; font-weight: 600; letter-spacing: 1px; }.page-title { margin-top: 7px; font-size: 30px; font-weight: 750; line-height: 1.3; }.page-description { margin-top: 9px; color: var(--muted); font-size: 15px; line-height: 1.65; }
.import-steps { display: flex; gap: 22px; margin-bottom: 25px; color: var(--muted); font-size: 13px; }.step { display: flex; align-items: center; gap: 8px; min-width: 0; }.step-number { display: inline-flex; align-items: center; justify-content: center; width: 24px; height: 24px; border-radius: 50%; border: 1px solid var(--line); font-size: 12px; }.step.current { color: var(--brand); }.step.current .step-number { background: var(--brand-soft); border-color: transparent; }
.manual-panel { padding: 26px; margin-bottom: 22px; border: 1px solid var(--line); border-radius: 16px; background: var(--surface); }.section-heading { font-size: 20px; line-height: 1.4; font-weight: 650; }.section-description { margin-top: 6px; color: var(--muted); font-size: 14px; line-height: 1.65; }
.source-info { display: flex; flex-direction: column; gap: 5px; margin-top: 18px; }.school-name { font-size: 14px; font-weight: 600; }.source-url { color: var(--muted); font-size: 12px; line-height: 1.6; overflow-wrap: anywhere; word-break: break-all; }
.instructions { display: flex; flex-direction: column; gap: 14px; margin: 23px 0; font-size: 14px; line-height: 1.7; }.instructions > view { display: flex; align-items: flex-start; gap: 10px; }.instruction-number { flex-shrink: 0; color: var(--brand); font-weight: 650; }.source-action { width: fit-content; min-height: 44px; margin: 0; }
.boundary-note { margin-top: 18px; padding-top: 17px; border-top: 1px solid var(--line); color: var(--muted); font-size: 13px; line-height: 1.7; }
.label { display: block; font-size: 13px; font-weight: 600; margin: 20px 0 9px; }.html-textarea { width: 100%; min-height: 230px; padding: 14px; box-sizing: border-box; border: 1px solid var(--line); border-radius: 10px; background: var(--surface-soft); color: var(--ink); font-size: 14px; line-height: 1.65; }
.form-actions { display: flex; flex-wrap: wrap; gap: 12px; margin-top: 20px; align-items: center; }.form-actions .btn { min-height: 44px; margin: 0; }.text-button { min-height: 44px; padding: 8px 12px; margin: 0; border: 0; border-radius: 8px; background: transparent; color: var(--muted); font-size: 14px; line-height: 28px; }.text-button::after { border: 0; }
.inline-error { margin-top: 18px; padding: 12px 14px; border: 1px solid rgba(182,66,75,.24); border-radius: 10px; color: var(--danger); background: #FCF2F3; font-size: 14px; line-height: 1.6; overflow-wrap: anywhere; }
.import-notice { margin-top: 16px; padding: 12px 14px; border-radius: 10px; background: var(--surface-soft); color: var(--muted); font-size: 13px; line-height: 1.7; overflow-wrap: anywhere; }
.preview-heading { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; }.count-tag { flex-shrink: 0; margin-top: 3px; padding: 5px 10px; border-radius: 7px; color: var(--brand); background: var(--brand-soft); font-size: 12px; line-height: 1.5; }.course-list { margin-top: 18px; }.course-row { padding: 18px 0; border-top: 1px solid var(--line); }.course-name { font-size: 16px; font-weight: 650; line-height: 1.6; overflow-wrap: anywhere; }.course-facts { display: flex; flex-wrap: wrap; gap: 5px 18px; margin-top: 7px; font-size: 13px; line-height: 1.7; color: var(--muted); overflow-wrap: anywhere; }.course-time { color: var(--ink); }.course-weeks { margin-top: 6px; color: var(--muted); font-size: 13px; line-height: 1.7; overflow-wrap: anywhere; }
.save-area { padding-top: 22px; border-top: 1px solid var(--line); }.save-note { margin-bottom: 16px; color: var(--muted); font-size: 13px; line-height: 1.7; }.save-area .btn { width: fit-content; min-height: 44px; margin: 0 0 0 auto; }
button:focus-visible { outline: 2px solid var(--brand); outline-offset: 3px; }button[disabled] { opacity: .55; cursor: not-allowed; }
@media (max-width: 719px) {
  .manual-page { padding: 14px 16px calc(24px + env(safe-area-inset-bottom)); }
  .eyebrow, .page-title { display: none; }.page-heading { margin: 0 0 16px; }
  .page-description { margin-top: 0; font-size: 13px; }
  .import-steps { justify-content: space-between; gap: 8px; font-size: 11px; margin-bottom: 16px; }
  .step { gap: 5px; }.step-number { width: 20px; height: 20px; font-size: 11px; flex-shrink: 0; }
  .manual-panel { padding: 18px 16px; border-radius: 14px; margin-bottom: 16px; box-shadow: none; }
  .section-heading { font-size: 18px; }.section-description { font-size: 13px; }
  .source-info { margin-top: 14px; }.instructions { margin: 18px 0; gap: 12px; font-size: 13px; }
  .boundary-note { font-size: 12px; }
  .source-action, .save-area .btn { width: 100%; min-height: 48px; }
  .html-textarea { min-height: 160px; font-size: 16px; padding: 12px; }
  .form-actions { gap: 8px; }.form-actions .btn { flex: 1; min-width: 0; min-height: 48px; padding: 11px 8px; font-size: 13px; }
  .course-facts { flex-direction: column; gap: 2px; }.course-row { padding: 14px 0; }
}
</style>
