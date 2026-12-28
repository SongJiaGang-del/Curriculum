<template>
	<view class="app" :class="{ dark: isDark }">
		<NavBar :title="school ? school.name : '教务系统'" :on-leave="leave"><view class="textbtn" role="button" tabindex="0" hover-class="press" @click="relogin">重新登录</view></NavBar>
		<view v-if="failed" class="body"><view class="notice bad"><view class="ico i-warn" /><text>{{ failed }}</text></view><view class="btn soft retry" role="button" tabindex="0" hover-class="press" @click="retry">重新打开</view></view>
		<view class="bar read"><view class="bar-inner">
			<view v-if="reading" class="meter"><view class="meter-in" :style="{ width: Math.max(6, progress * 100) + '%' }" /></view>
			<view class="btn" :class="{ 'is-off': reading }" role="button" tabindex="0" hover-class="press" @click="read">{{ reading ? (progress ? '正在读取 ' + Math.round(progress * 100) + '%' : '正在查找课表…') : '读取课表' }}</view>
			<text class="hint tip">{{ school && school.system === 'auto' ? '登录后打开个人课表，等课程显示出来再点' : '登录成功后就可以点' }}</text>
		</view></view>
	</view>
</template>

<script setup>
import { ref } from 'vue'
import { onBackPress, onLoad, onReady, onUnload } from '@dcloudio/uni-app'
import NavBar from '@/components/kb/NavBar.vue'
import { createReader } from '@/parser/bridge.js'
import { parsePayload } from '@/parser/index.js'
import { SCHOOLS } from '@/parser/schools.js'
import { receive } from '@/utils/importing.js'
import { state } from '@/utils/store.js'
import { ask, open, usePage } from '@/utils/ui.js'
const { isDark } = usePage()
const school = ref(null), reading = ref(false), progress = ref(0), failed = ref('')
let view = null, reader = null
onLoad(query => { school.value = [...state.schools, ...SCHOOLS].find(item => item.id === query.id) || null })

// 教务页面盖在本页之上，所以结果和错误都用系统弹窗显示。
const explain = message => { reading.value = false; ask({ title: '没有读到课表', content: message, confirm: '改用粘贴', cancel: '知道了' }).then(yes => yes && open('/pages/import/paste')) }
function done(payload) {
	reading.value = false
	try { receive(parsePayload(payload)); open('/pages/import/review') } catch (error) { explain(error && error.message || '页面内容没有读懂') }
}
function read() {
	if (!view || reading.value) return
	reading.value = true
	progress.value = 0
	reader.start(school.value ? school.value.system : 'auto')
}

function create() {
	// #ifdef APP-PLUS
	const pages = getCurrentPages(), host = pages[pages.length - 1].$getAppWebview(), info = uni.getSystemInfoSync()
	view = plus.webview.create(school.value.url, 'school-' + Date.now(), { top: (info.statusBarHeight || 0) + 52 + 'px', bottom: 96 + (info.safeAreaInsets && info.safeAreaInsets.bottom || 0) + 'px', left: '0px', right: '0px', scalable: true, progress: { color: '#0f5b45' }, kernel: 'WKWebview' })
	reader = createReader({ run: script => view.evalJS(script), onProgress: value => { progress.value = value }, onDone: done, onError: explain })
	view.addEventListener('titleUpdate', event => reader.onTitle(event.title))
	view.addEventListener('loading', () => reader.navigated())
	view.addEventListener('error', () => { failed.value = '打不开教务系统。请检查网络；有些学校需要连校园网或 VPN。'; view.hide() })
	host.append(view)
	// #endif
}
function retry() { failed.value = ''; destroy(); create() }
async function relogin() {
	if (!await ask({ title: '重新登录？', content: '会清除教务系统的登录状态，然后重新打开登录页。', confirm: '清除' })) return
	// #ifdef APP-PLUS
	try { plus.navigator.removeAllCookie() } catch (error) { /* 继续重新打开 */ }
	// #endif
	retry()
}
function destroy() {
	reading.value = false
	if (reader) reader.stop()
	if (view) { try { view.close('none') } catch (error) { /* 已经关闭 */ } }
	view = reader = null
}
const leave = () => uni.navigateBack()
onReady(() => { school.value ? create() : (failed.value = '没有找到这所学校，请返回重新选择') })
onUnload(destroy)
// 手机的返回键先退回教务系统的上一页，退到头再离开。
onBackPress(event => {
	if (event.from !== 'backbutton' || !view || failed.value) return false
	view.canBack(result => result.canBack ? view.back() : leave())
	return true
})
</script>

<style lang="scss" scoped>
.read { height: 96px; height: calc(96px + env(safe-area-inset-bottom)); box-sizing: border-box; } .tip { display: block; margin-top: 4px; text-align: center; } .retry { margin-top: 14px; }
.meter { position: absolute; top: 0; right: 0; left: 0; height: 3px; background: var(--sunken); } .meter-in { height: 100%; background: var(--brand); transition: width .15s; }
</style>
