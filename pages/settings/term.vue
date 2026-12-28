<template>
	<view class="app" :class="{ dark: isDark }">
		<NavBar title="开学日期与周次" />
		<view class="body has-bar">
			<view v-if="!schedule" class="lead">先导入或添加课表，再设置开学日期。</view>
			<template v-else><TermPicker v-model:value="value" :now="state.now" /><view class="lead foot">只影响「{{ schedule.name }}」。每周从周一开始算。</view></template>
		</view>
		<view v-if="schedule" class="bar"><view class="bar-inner"><view class="btn" :class="{ 'is-off': !value }" role="button" tabindex="0" :aria-disabled="!value" hover-class="press" @click="save">保存</view></view></view>
		<Snack raised />
	</view>
</template>

<script setup>
import { ref } from 'vue'
import NavBar from '@/components/kb/NavBar.vue'
import Snack from '@/components/kb/Snack.vue'
import TermPicker from '@/components/kb/TermPicker.vue'
import store, { currentWeek, schedule, state } from '@/utils/store.js'
import { attempt, back, say, usePage } from '@/utils/ui.js'
const { isDark } = usePage()
const value = ref(schedule.value ? schedule.value.termStart : '')
function save() {
	attempt(() => { store.setTermStart(schedule.value.id, value.value); back(); say(currentWeek.value > 0 ? '本周是第 ' + currentWeek.value + ' 周' : '已设好开学日期') })
}
</script>

<style lang="scss" scoped>.foot { margin-top: 14px; }</style>
