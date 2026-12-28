<template>
	<view class="app" :class="{ dark: isDark }">
		<NavBar title="桌面小组件" />
		<view class="body">
			<view class="lead">不用打开软件，在桌面就能看到下一节课去哪间教室。下课后会自动换成下一节。</view>
			<view class="group-title">添加到桌面</view>
			<view class="group">
				<view class="cell" role="button" tabindex="0" hover-class="press" @click="pin('next')"><view class="ico i-widget" /><view class="cell-main">下一节课<text class="small muted">小号，只显示门牌</text></view><text class="cell-value">添加</text></view>
				<view class="cell" role="button" tabindex="0" hover-class="press" @click="pin('today')"><view class="ico i-week" /><view class="cell-main">今天的课<text class="small muted">大号，门牌和接下来的几节</text></view><text class="cell-value">添加</text></view>
			</view>
			<view class="group-title">点了没反应？</view>
			<view class="hint">有些手机不允许软件直接添加。可以长按桌面空白处，打开「小组件」或「窗口小工具」，找到「课表」拖出来。如果长时间不更新，请在系统设置里允许「课表」自启动。</view>
		</view>
		<Snack />
	</view>
</template>

<script setup>
import NavBar from '@/components/kb/NavBar.vue'
import Snack from '@/components/kb/Snack.vue'
import { native } from '@/utils/native.js'
import { attempt, say, usePage } from '@/utils/ui.js'
import { refreshWidget } from '@/utils/widget.js'
const { isDark } = usePage()
function pin(kind) { attempt(() => { refreshWidget(); if (!native('pinWidget', kind)) say('这台手机不支持直接添加，请长按桌面，从小组件列表里添加') }) }
</script>
