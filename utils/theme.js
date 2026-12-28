// 深色模式：跟随系统，或固定浅色 / 深色。
import { computed, ref } from 'vue'
import { state } from './store.js'

const systemDark = ref(false)
export const isDark = computed(() => state.settings.theme === 'dark' || state.settings.theme !== 'light' && systemDark.value)
export const THEMES = [{ id: 'auto', label: '跟随系统' }, { id: 'light', label: '浅色' }, { id: 'dark', label: '深色' }]

export function readSystemTheme() {
	// #ifdef H5
	systemDark.value = !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches)
	// #endif
	// #ifdef APP-PLUS
	try { systemDark.value = uni.getSystemInfoSync().osTheme === 'dark' } catch (error) { systemDark.value = false }
	// #endif
}

export function initTheme() {
	readSystemTheme()
	// #ifdef H5
	if (window.matchMedia) {
		const query = window.matchMedia('(prefers-color-scheme: dark)')
		query.addEventListener ? query.addEventListener('change', readSystemTheme) : query.addListener(readSystemTheme)
	}
	// #endif
	// #ifdef APP-PLUS
	try { uni.onThemeChange(readSystemTheme) } catch (error) { /* 旧基座没有这个事件，回到前台时会重新读取 */ }
	// #endif
}

/** 页面显示或主题变化时，让状态栏、网页底色和系统弹窗跟上。 */
export function applyTheme() {
	const dark = isDark.value
	// #ifdef H5
	document.documentElement.style.colorScheme = dark ? 'dark' : 'light'
	document.body.style.background = dark ? '#121c19' : '#f4f6f3'
	const meta = document.querySelector('meta[name=theme-color]') || document.head.appendChild(Object.assign(document.createElement('meta'), { name: 'theme-color' }))
	meta.content = dark ? '#121c19' : '#f4f6f3'
	// #endif
	// #ifdef APP-PLUS
	try {
		plus.navigator.setStatusBarStyle(dark ? 'light' : 'dark')
		plus.nativeUI.setUIStyle && plus.nativeUI.setUIStyle(state.settings.theme === 'auto' ? 'auto' : state.settings.theme)
		const pages = getCurrentPages(), page = pages[pages.length - 1]
		page && page.$getAppWebview && page.$getAppWebview().setStyle({ background: dark ? '#121c19' : '#f4f6f3' })
	} catch (error) { /* 不影响使用 */ }
	// #endif
}
