<template>
	<view class="app" :class="{ dark: isDark }">
		<NavBar title="我的课表" />
		<view class="body has-bar">
			<view v-if="!state.schedules.length" class="lead">还没有课表。导入或手动添加课程时会自动建好。</view>
			<view v-for="item in state.schedules" :key="item.id" class="card" :class="{ on: item.id === state.activeId }">
				<view class="pick" role="radio" tabindex="0" :aria-checked="item.id === state.activeId" hover-class="press" @click="use(item)">
					<view class="radio"><view v-if="item.id === state.activeId" class="ico i-check" /></view>
					<view class="pick-main"><text class="name">{{ item.name }}</text><text class="small muted">{{ describe(item) }}</text></view>
				</view>
				<view class="tools">
					<view class="textbtn" role="button" tabindex="0" :aria-label="'重命名' + item.name" hover-class="press" @click="rename(item)">重命名</view>
					<view class="textbtn" role="button" tabindex="0" :aria-label="'分享' + item.name" hover-class="press" @click="item.courses.length ? shareSchedule(item) : say('这份课表里还没有课程')">分享</view>
					<view class="textbtn del" role="button" tabindex="0" :aria-label="'删除' + item.name" hover-class="press" @click="remove(item)">删除</view>
				</view>
			</view>
		</view>
		<view class="bar"><view class="bar-inner btn-row">
			<view class="btn soft" role="button" tabindex="0" hover-class="press" @click="create">新建空课表</view>
			<view class="btn" role="button" tabindex="0" hover-class="press" @click="open('/pages/import/import')">导入课表</view>
		</view></view>
		<Sheet :show="naming.show" :label="naming.id ? '重命名' : '新建课表'" @close="naming.show = false">
			<view class="group"><view class="field"><text class="label">课表名称</text><input class="input" v-model="naming.name" maxlength="40" focus placeholder="例如：大三下学期" placeholder-class="placeholder" aria-label="课表名称" @confirm="submit" /></view></view>
			<template #foot><view class="btn" role="button" tabindex="0" hover-class="press" @click="submit">{{ naming.id ? '保存' : '新建' }}</view></template>
		</Sheet>
		<Snack raised />
	</view>
</template>

<script setup>
import { reactive } from 'vue'
import NavBar from '@/components/kb/NavBar.vue'
import Sheet from '@/components/kb/Sheet.vue'
import Snack from '@/components/kb/Snack.vue'
import { shareSchedule } from '@/utils/share.js'
import store, { state } from '@/utils/store.js'
import { attempt, open, say, sayUndo, usePage } from '@/utils/ui.js'
const { isDark } = usePage()
const naming = reactive({ show: false, id: '', name: '' })
const describe = item => [new Set(item.courses.map(course => course.name)).size + ' 门课', item.termStart ? item.termStart.replace(/^(\d+)-0?(\d+)-0?(\d+)$/, '$1年$2月$3日') + ' 开学' : '没设开学日期'].join('　')
function use(item) { attempt(() => { store.select(item.id); say('正在使用「' + item.name + '」') }) }
function rename(item) { Object.assign(naming, { show: true, id: item.id, name: item.name }) }
function create() { Object.assign(naming, { show: true, id: '', name: '' }) }
function submit() {
	attempt(() => {
		if (!naming.name.trim()) throw new Error('请填写课表名称')
		naming.id ? store.rename(naming.id, naming.name) : store.addSchedule({ name: naming.name })
		naming.show = false
	})
}
function remove(item) { attempt(() => sayUndo('已删除「' + item.name + '」', store.removeSchedule(item.id))) }
</script>

<style lang="scss" scoped>
.card { margin-bottom: 12px; border: 1.5px solid transparent; border-radius: 14px; background: var(--surface); } .card.on { border-color: var(--brand); }
.pick { display: flex; align-items: center; padding: 15px 16px 9px; } .pick-main { flex: 1; min-width: 0; } .name { display: block; font-size: 17px; font-weight: 600; }
.radio { display: flex; align-items: center; justify-content: center; flex-shrink: 0; width: 24px; height: 24px; margin-right: 13px; border: 1.5px solid var(--line-strong); border-radius: 50%; box-sizing: border-box; } .on .radio { border-color: var(--brand); background: var(--brand); color: var(--on-brand); } .radio .ico { width: 16px; height: 16px; }
.tools { display: flex; margin: 0 8px 4px 45px; } .tools .textbtn { margin-right: 10px; font-size: 14px; } .tools .del { color: var(--now); }
</style>
