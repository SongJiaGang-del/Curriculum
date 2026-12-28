<script>
import store from '@/utils/store.js'
import { initTheme, readSystemTheme } from '@/utils/theme.js'
import { initReminders } from '@/utils/reminders.js'
import { initWidget } from '@/utils/widget.js'

let timer = null
export default {
	onLaunch() {
		initTheme()
		initReminders()
		initWidget()
		// #ifdef H5
		// 网页版：让自定义按钮也能用键盘操作。
		document.addEventListener('keydown', event => {
			const target = event.target
			if ((event.key === 'Enter' || event.key === ' ') && target.getAttribute && /^(?:button|switch|tab|radio|checkbox)$/.test(target.getAttribute('role') || '')) { event.preventDefault(); target.click() }
		})
		// #endif
	},
	onShow() {
		store.tick()
		readSystemTheme()
		clearInterval(timer)
		timer = setInterval(store.tick, 20000)
	},
	onHide() { clearInterval(timer) }
}
</script>

<style lang="scss">
@import '@/styles/theme.scss';
@import '@/styles/icons.scss';
@import '@/styles/base.scss';
</style>
