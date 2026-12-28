<template>
	<view class="app" :class="{ dark: isDark }">
		<NavBar :title="school ? school.name : '粘贴内容'" />
		<view class="body has-bar">
			<template v-if="school">
				<view class="step"><text class="no">1</text><view class="step-main"><text class="strong">打开教务系统，登录后进入「个人课表」</text><view class="textbtn link" role="button" tabindex="0" hover-class="press" @click="visit"><view class="ico i-link" />打开{{ school.name }}</view></view></view>
				<view class="step"><text class="no">2</text><view class="step-main"><text class="strong">按 Ctrl + A 全选，再按 Ctrl + C 复制</text><text class="hint block">苹果电脑用 Command。课表在页面里的小窗口时，先点一下课表再全选。</text></view></view>
				<view class="step"><text class="no">3</text><view class="step-main"><text class="strong">回到这里粘贴</text></view></view>
			</template>
			<view v-else class="lead">可以粘贴同学分享的课表文字、课表网页的内容，或之前的备份，会自动认出来。</view>
			<view class="group box"><view class="field"><textarea class="area paste" v-model="text" :maxlength="-1" placeholder="点这里粘贴" placeholder-class="placeholder" aria-label="粘贴内容" /></view></view>
			<view v-if="rich" class="notice plain box"><view class="ico i-check" /><text>已收到网页里的表格，点「读取课表」继续</text></view>
			<view v-if="error" class="notice bad box" role="alert"><view class="ico i-warn" /><text>{{ error }}</text></view>
		</view>
		<view class="bar"><view class="bar-inner btn-row">
			<view class="btn soft" role="button" tabindex="0" hover-class="press" @click="paste">从剪贴板粘贴</view>
			<view class="btn" :class="{ 'is-off': !text && !rich }" role="button" tabindex="0" hover-class="press" @click="read">读取课表</view>
		</view></view>
		<Snack raised />
	</view>
</template>

<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import NavBar from '@/components/kb/NavBar.vue'
import Snack from '@/components/kb/Snack.vue'
import { SCHOOLS } from '@/parser/schools.js'
import { receiveText } from '@/utils/importing.js'
import { state } from '@/utils/store.js'
import { open, say, usePage } from '@/utils/ui.js'
const { isDark } = usePage()
const school = ref(null), text = ref(''), rich = ref(''), error = ref('')
onLoad(query => { if (query.id) school.value = [...state.schools, ...SCHOOLS].find(item => item.id === query.id) || null })
watch(text, () => { error.value = '' })

// 从网页复制时，剪贴板里除了文字还有表格结构；优先用它。
function takeRich(html) { if (!/<table/i.test(html || '')) return false; rich.value = html; text.value = ''; error.value = ''; return true }
// #ifdef H5
const onPaste = event => { if (event.clipboardData && takeRich(event.clipboardData.getData('text/html'))) event.preventDefault() }
onMounted(() => document.addEventListener('paste', onPaste, true))
onBeforeUnmount(() => document.removeEventListener('paste', onPaste, true))
// #endif

async function paste() {
	// #ifdef H5
	try {
		if (navigator.clipboard.read) {
			for (const item of await navigator.clipboard.read()) {
				if (item.types.includes('text/html') && takeRich(await (await item.getType('text/html')).text())) return
				if (item.types.includes('text/plain')) { text.value = await (await item.getType('text/plain')).text(); rich.value = ''; return }
			}
		}
		text.value = await navigator.clipboard.readText()
		rich.value = ''
	} catch (reason) { say('浏览器没有允许读取剪贴板，请点输入框后直接粘贴') }
	// #endif
	// #ifndef H5
	uni.getClipboardData({ success: result => { text.value = result.data; rich.value = ''; if (!result.data) say('剪贴板是空的') }, fail: () => say('没有读到剪贴板，请长按输入框粘贴') })
	// #endif
}
function visit() {
	// #ifdef H5
	window.open(school.value.url, '_blank', 'noopener,noreferrer')
	// #endif
}
function read() {
	error.value = ''
	try { open(receiveText(rich.value || text.value)) } catch (reason) { error.value = reason && reason.message || '没有读懂这些内容' }
}
</script>

<style lang="scss" scoped>
.step { display: flex; padding: 10px 4px; } .no { flex-shrink: 0; width: 26px; height: 26px; margin-right: 13px; border-radius: 8px; background: var(--brand-soft); color: var(--brand); font-weight: 700; line-height: 26px; text-align: center; } .step-main { flex: 1; min-width: 0; }
.link { padding: 0; } .link .ico { width: 18px; height: 18px; margin-right: 7px; } .block { display: block; } .box { margin-top: 12px; } .paste { height: 170px; }
</style>
