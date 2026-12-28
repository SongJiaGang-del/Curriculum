<template>
	<scroll-view scroll-y class="mine" :show-scrollbar="false">
		<view class="inner">
			<view class="card" role="button" tabindex="0" :aria-label="schedule ? '当前课表 ' + schedule.name + '，管理全部课表' : '管理课表'" hover-class="press" @click="open('/pages/schedule/list')">
				<view class="card-main"><text class="card-name ellipsis">{{ schedule ? schedule.name : '还没有课表' }}</text><text class="muted small">{{ summary }}</text></view>
				<text class="card-more">{{ state.schedules.length > 1 ? '切换课表' : '管理' }}</text><view class="ico i-right" />
			</view>

			<view class="group-title">课表</view>
			<view class="group">
				<view class="cell" role="button" tabindex="0" hover-class="press" @click="open('/pages/import/import')"><view class="ico i-school" /><view class="cell-main">导入课表</view><view class="ico i-right" /></view>
				<view class="cell" role="button" tabindex="0" hover-class="press" @click="open('/pages/settings/term')"><view class="ico i-calendar" /><view class="cell-main">开学日期与周次</view><text class="cell-value">{{ weekText }}</text><view class="ico i-right" /></view>
				<view class="cell" role="button" tabindex="0" hover-class="press" @click="open('/pages/settings/times')"><view class="ico i-clock" /><view class="cell-main">上课时间</view><text class="cell-value">{{ state.classTimes.length }} 节，{{ state.classTimes[0].start }} 起</text><view class="ico i-right" /></view>
			</view>

			<view class="group-title">提醒</view>
			<view class="group">
				<view class="cell" role="button" tabindex="0" hover-class="press" @click="open('/pages/settings/remind')"><view class="ico i-bell" /><view class="cell-main">上课提醒</view><text class="cell-value">{{ state.remind.on ? '提前 ' + state.remind.lead + ' 分钟' : '未开启' }}</text><view class="ico i-right" /></view>
				<!-- #ifdef APP-PLUS -->
				<view class="cell" role="button" tabindex="0" hover-class="press" @click="open('/pages/settings/widget')"><view class="ico i-widget" /><view class="cell-main">桌面小组件</view><view class="ico i-right" /></view>
				<!-- #endif -->
			</view>

			<view class="group-title">显示</view>
			<view class="group">
				<view class="cell theme"><view class="ico i-theme" /><view class="cell-main">外观</view>
					<view class="seg" role="radiogroup" aria-label="外观"><view v-for="item in THEMES" :key="item.id" class="seg-item" :class="{ on: state.settings.theme === item.id }" role="radio" tabindex="0" :aria-checked="state.settings.theme === item.id" @click="set({ theme: item.id })">{{ item.label }}</view></view>
				</view>
				<view class="cell" role="switch" tabindex="0" :aria-checked="state.settings.showOther" @click="set({ showOther: !state.settings.showOther })"><view class="ico i-eye" /><view class="cell-main">显示其他周的课<text class="small muted">本周不上的课用虚线框显示在空位上</text></view><view class="switch" :class="{ on: state.settings.showOther }" /></view>
			</view>

			<view class="group-title">数据</view>
			<view class="group">
				<view class="cell" role="button" tabindex="0" hover-class="press" @click="$emit('share')"><view class="ico i-share" /><view class="cell-main">分享这份课表</view><view class="ico i-right" /></view>
				<view class="cell" role="button" tabindex="0" hover-class="press" @click="open('/pages/settings/backup')"><view class="ico i-backup" /><view class="cell-main">备份与恢复</view><view class="ico i-right" /></view>
			</view>
			<text class="about">课表 {{ version }}　数据只保存在这台设备上</text>
		</view>
	</scroll-view>
</template>

<script setup>
import { computed } from 'vue'
import { currentWeek, schedule, state } from '@/utils/store.js'
import store from '@/utils/store.js'
import { THEMES } from '@/utils/theme.js'
import { attempt, open } from '@/utils/ui.js'
defineEmits(['share'])
const version = '3.0.1'
const set = patch => attempt(() => store.setSettings(patch))
const summary = computed(() => {
	if (!schedule.value) return '导入或手动添加后，会显示在这里'
	const names = new Set(schedule.value.courses.map(course => course.name)).size
	return names ? names + ' 门课，' + schedule.value.courses.length + ' 条上课安排' : '还没有课程'
})
const weekText = computed(() => currentWeek.value === null ? '未设置' : currentWeek.value < 1 ? '还没开学' : '第 ' + currentWeek.value + ' 周')
</script>

<style lang="scss" scoped>
.mine { height: 100%; }
.inner { max-width: 600px; margin: 0 auto; padding: 14px 16px 32px; box-sizing: border-box; }
.card { display: flex; align-items: center; padding: 18px 12px 18px 18px; border-radius: 14px; background: var(--brand-soft); }
.card-main { flex: 1; min-width: 0; } .card-name { display: block; font-size: 21px; font-weight: 700; line-height: 1.4; }
.card-more { margin-left: 12px; color: var(--brand); font-size: 14px; font-weight: 600; } .card .ico { width: 17px; height: 17px; margin-left: 3px; color: var(--brand); }
.theme .seg { flex-shrink: 0; margin-left: 10px; } .theme .seg-item { flex: none; padding: 0 11px; font-size: 13px; white-space: nowrap; }
.about { display: block; margin-top: 26px; color: var(--muted); font-size: 13px; text-align: center; }
@media (max-width: 359px) { .theme { flex-wrap: wrap; } .theme .seg { width: 100%; margin: 8px 0 4px; } }
</style>
