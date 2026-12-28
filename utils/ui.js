// 提示条、跳转等界面小工具。
import { reactive, watch } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import { applyTheme, isDark } from './theme.js'

/** 屏幕底部的提示条，可带一个动作（通常是撤销）。所有页面共用，返回上一页后仍然看得到。 */
export const snack = reactive({ text: '', action: '', run: null, key: 0 })
let timer = null
export function say(text, action = '', run = null) {
	clearTimeout(timer)
	Object.assign(snack, { text: String(text || ''), action, run, key: snack.key + 1 })
	timer = setTimeout(hush, action ? 7000 : Math.min(6000, 2200 + snack.text.length * 60))
}
export function hush() { clearTimeout(timer); Object.assign(snack, { text: '', action: '', run: null }) }
export const sayUndo = (text, undo) => say(text, '撤销', () => { undo(); say('已撤销') })

/** 执行会抛出提示文字的操作；失败时直接显示原因。 */
export function attempt(action) {
	try { action(); return true } catch (error) { say(error && error.message || '操作没有成功，请重试'); return false }
}

export function ask({ title, content, confirm = '确定', cancel = '取消', danger = false }) {
	return new Promise(resolve => uni.showModal({ title, content, confirmText: confirm, cancelText: cancel, confirmColor: danger ? '#c8402f' : '#0f5b45', cancelColor: '#57645e', success: result => resolve(!!result.confirm), fail: () => resolve(false) }))
}

export const open = url => uni.navigateTo({ url })
export function back() { getCurrentPages().length > 1 ? uni.navigateBack() : uni.reLaunch({ url: '/pages/index/index' }) }
export const home = () => uni.reLaunch({ url: '/pages/index/index' })

/** 每个页面都要调用：负责主题。 */
export function usePage() {
	onShow(applyTheme)
	watch(isDark, applyTheme)
	return { isDark }
}

export function copyText(text, done = '已复制') {
	return new Promise(resolve => uni.setClipboardData({ data: text, showToast: false, success: () => { uni.hideToast(); say(done); resolve(true) }, fail: () => { say('没有复制成功，请重试'); resolve(false) } }))
}
