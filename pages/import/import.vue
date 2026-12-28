<template>
	<view class="app" :class="{ dark: isDark }">
		<NavBar title="导入课表" />
		<view class="body">
			<view class="search"><view class="ico i-search" /><input class="search-input" v-model="keyword" placeholder="搜索学校" placeholder-class="placeholder" aria-label="搜索学校" /><view v-if="keyword" class="iconbtn" role="button" tabindex="0" aria-label="清空搜索" @click="keyword = ''"><view class="ico i-close" /></view></view>
			<view class="group">
				<view v-for="school in found" :key="school.id" class="cell" role="button" tabindex="0" hover-class="press" @click="enter(school)">
					<view class="cell-main"><text>{{ school.name }}</text><text class="small muted ellipsis">{{ school.untested ? '还没适配，可以试试通用读取' : SYSTEM_NAMES[school.system] + '教务' }}{{ school.custom ? '　' + hostOf(school.url) : '' }}</text></view>
					<text v-if="school.id === state.settings.school" class="cell-value">上次使用</text>
					<view v-if="school.custom" class="iconbtn" role="button" tabindex="0" :aria-label="'删除' + school.name" hover-class="press" @click.stop="drop(school)"><view class="ico i-trash" /></view>
					<view v-else class="ico i-right" />
				</view>
				<view class="cell" role="button" tabindex="0" hover-class="press" @click="adding.show = true"><view class="ico i-link" /><view class="cell-main">{{ found.length ? '没有你的学校？' : '没有找到这所学校' }}填写教务网址<text class="small muted">正方、强智系统都可以</text></view><view class="ico i-right" /></view>
			</view>

			<view class="group-title">其他方式</view>
			<view class="group">
				<view class="cell" role="button" tabindex="0" hover-class="press" @click="open('/pages/import/paste')"><view class="ico i-paste" /><view class="cell-main">粘贴内容<text class="small muted">同学分享的课表、网页内容或备份</text></view><view class="ico i-right" /></view>
				<view class="cell" role="button" tabindex="0" hover-class="press" @click="choose"><view class="ico i-file" /><view class="cell-main">Excel 文件<text class="small muted">第一行是星期，第一列是节次</text></view><view class="ico i-right" /></view>
				<view class="cell" role="button" tabindex="0" hover-class="press" @click="open('/pages/course/edit')"><view class="ico i-edit" /><view class="cell-main">手动添加</view><view class="ico i-right" /></view>
			</view>
		</view>
		<Sheet :show="adding.show" label="填写教务网址" @close="adding.show = false">
			<view class="group">
				<view class="field"><text class="label">网址</text><input class="input" v-model="adding.url" placeholder="登录教务系统时地址栏里的网址" placeholder-class="placeholder" aria-label="教务网址" @confirm="addSchool" /></view>
				<view class="field"><text class="label">学校名称</text><input class="input" v-model="adding.name" maxlength="30" placeholder="选填，方便下次找到" placeholder-class="placeholder" aria-label="学校名称" @confirm="addSchool" /></view>
			</view>
			<view class="hint tip">网址里有 jwglxt 的是正方，有 jsxsd 的是强智，会自动识别。</view>
			<template #foot><view class="btn" role="button" tabindex="0" hover-class="press" @click="addSchool">打开</view></template>
		</Sheet>
		<Snack />
	</view>
</template>

<script setup>
import { computed, reactive, ref } from 'vue'
import NavBar from '@/components/kb/NavBar.vue'
import Sheet from '@/components/kb/Sheet.vue'
import Snack from '@/components/kb/Snack.vue'
import { normalizeSchoolUrl, SCHOOLS, searchSchools, SYSTEM_NAMES, systemFromUrl } from '@/parser/schools.js'
import { pickFile } from '@/utils/files.js'
import { receiveFile } from '@/utils/importing.js'
import store, { state } from '@/utils/store.js'
import { attempt, open, say, sayUndo, usePage } from '@/utils/ui.js'
const { isDark } = usePage()
const keyword = ref(''), adding = reactive({ show: false, url: '', name: '' })
const hostOf = url => url.replace(/^https?:\/\//, '').split(/[/?#]/)[0]
const all = computed(() => {
	const list = [...state.schools.map(school => ({ ...school, custom: true })), ...SCHOOLS]
	return list.sort((a, b) => (b.id === state.settings.school) - (a.id === state.settings.school))
})
const found = computed(() => searchSchools(all.value, keyword.value))
function enter(school) {
	attempt(() => store.setSettings({ school: school.id }))
	// #ifdef APP-PLUS
	open('/pages/import/webview?id=' + encodeURIComponent(school.id))
	// #endif
	// #ifndef APP-PLUS
	open('/pages/import/paste?id=' + encodeURIComponent(school.id))
	// #endif
}
function addSchool() {
	attempt(() => {
		const url = normalizeSchoolUrl(adding.url), same = all.value.find(item => item.url === url)
		const school = same || { id: 'custom_' + Date.now().toString(36), name: adding.name.trim() || hostOf(url), url, system: systemFromUrl(url) }
		if (!same) store.saveSchool(school)
		Object.assign(adding, { show: false, url: '', name: '' })
		enter(school)
	})
}
function drop(school) { attempt(() => sayUndo('已删除「' + school.name + '」', store.removeSchool(school.id))) }
async function choose() {
	try {
		const file = await pickFile('schedule')
		if (file) open(receiveFile(file.buffer, file.name))
	} catch (error) { say(error && error.message || '文件没有读出来，请重新选择') }
}
</script>

<style lang="scss" scoped>
.search { display: flex; align-items: center; height: 48px; margin-bottom: 12px; padding: 0 2px 0 14px; border-radius: 12px; background: var(--sunken); } .search .ico { width: 20px; height: 20px; color: var(--muted); } .search-input { flex: 1; height: 48px; margin-left: 10px; font-size: 16px; }
.cell .iconbtn { margin: -6px -8px -6px 6px; color: var(--muted); } .tip { margin: 10px 4px 0; }
</style>
