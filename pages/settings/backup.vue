<template>
	<view class="app" :class="{ dark: isDark }">
		<NavBar title="备份与恢复" />
		<view class="body">
			<view class="lead">课表只保存在这台设备上。换手机或卸载之前，先存一份备份。</view>
			<view class="group-title">备份</view>
			<view class="group">
				<view class="cell" role="button" tabindex="0" hover-class="press" @click="save"><view class="ico i-download" /><view class="cell-main">存成文件<text class="small muted">{{ content }}</text></view><view class="ico i-right" /></view>
				<view class="cell" role="button" tabindex="0" hover-class="press" @click="copy"><view class="ico i-copy" /><view class="cell-main">复制备份内容<text class="small muted">可以粘贴到微信收藏或备忘录</text></view><view class="ico i-right" /></view>
			</view>
			<view class="group-title">恢复</view>
			<view class="group">
				<view class="cell" role="button" tabindex="0" hover-class="press" @click="choose"><view class="ico i-file" /><view class="cell-main">从文件恢复</view><view class="ico i-right" /></view>
				<view class="cell" role="button" tabindex="0" hover-class="press" @click="open('/pages/import/paste')"><view class="ico i-paste" /><view class="cell-main">粘贴备份内容</view><view class="ico i-right" /></view>
			</view>
		</view>
		<Sheet :show="!!backup" label="恢复这份备份？" @close="backup = null">
			<template v-if="backup">
				<view class="lead">{{ backup.exportedAt ? backup.exportedAt + ' 备份，' : '' }}有 {{ backup.schedules.length }} 份课表、{{ backup.count }} 条安排。</view>
				<view v-if="backup.dropped" class="notice gap"><view class="ico i-warn" /><text>有 {{ backup.dropped }} 条信息不完整，恢复时会跳过。</text></view>
				<view class="group gap"><view v-for="item in backup.schedules" :key="item.id" class="cell"><view class="cell-main ellipsis">{{ item.name }}</view><text class="cell-value">{{ item.courses.length }} 条</text></view></view>
			</template>
			<template #foot>
				<view v-if="state.schedules.length" class="btn" role="button" tabindex="0" hover-class="press" @click="restore('merge')">加到现有课表里</view>
				<view class="btn gap" :class="{ danger: state.schedules.length }" role="button" tabindex="0" hover-class="press" @click="restore('replace')">{{ state.schedules.length ? '换掉现有的 ' + state.schedules.length + ' 份课表' : '恢复' }}</view>
			</template>
		</Sheet>
		<Snack />
	</view>
</template>

<script setup>
import { computed, ref } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import NavBar from '@/components/kb/NavBar.vue'
import Sheet from '@/components/kb/Sheet.vue'
import Snack from '@/components/kb/Snack.vue'
import { pickFile, saveFile, utf8 } from '@/utils/files.js'
import { draft } from '@/utils/importing.js'
import store, { state } from '@/utils/store.js'
import { backupFileName, parseBackup, toBackupText } from '@/utils/transfer.js'
import { attempt, copyText, home, open, say, sayUndo, usePage } from '@/utils/ui.js'
const { isDark } = usePage()
const backup = ref(null)
const content = computed(() => state.schedules.length + ' 份课表和上课时间')
const load = text => attempt(() => { backup.value = parseBackup(text) })
onLoad(query => { if (query.restore && draft.backup) { load(draft.backup); draft.backup = '' } })
const has = () => { if (!state.schedules.length) say('还没有课表可以备份'); return state.schedules.length > 0 }
async function save() {
	if (!has()) return
	try { if (await saveFile(backupFileName(), toBackupText(store.exportAll()))) say('备份已保存') } catch (error) { say(error.message) }
}
function copy() { if (has()) copyText(toBackupText(store.exportAll()), '备份内容已复制') }
async function choose() {
	try { const file = await pickFile('backup'); if (file) load(utf8(file.buffer)) } catch (error) { say(error.message) }
}
function restore(mode) {
	const data = backup.value
	attempt(() => { const undo = store.restore(data, mode); backup.value = null; home(); sayUndo(mode === 'merge' ? '已加入 ' + data.schedules.length + ' 份课表' : '已恢复备份', undo) })
}
</script>

<style lang="scss" scoped>.gap { margin-top: 12px; }</style>
