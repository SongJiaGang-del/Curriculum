<template>
	<view class="page import-page">
		<view class="page-heading"><text class="eyebrow">课程管理</text><view class="page-title">导入课表</view><view class="page-description">从学校课表或文件开始，核对课程后再保存。</view></view>
		<view class="import-steps" aria-label="导入流程">
			<view class="step current"><text class="step-number">1</text><text>选择来源</text></view>
			<view class="step" :class="{ current: preview.open }"><text class="step-number">2</text><text>解析核对</text></view>
			<view class="step"><text class="step-number">3</text><text>确认保存</text></view>
		</view>
		<view class="tabs" role="tablist" aria-label="导入方式">
			<button class="tab" :class="{ on: tab === 'jw' }" role="tab" :aria-selected="tab === 'jw'" :disabled="busy" @click="switchTab('jw')" :tabindex="(busy) ? -1 : 0" :aria-disabled="busy" @keydown.enter.prevent="!(busy) && switchTab('jw')" @keydown.space.prevent="!(busy) && switchTab('jw')">教务系统</button>
			<button class="tab" :class="{ on: tab === 'excel' }" role="tab" :aria-selected="tab === 'excel'" :disabled="busy" @click="switchTab('excel')" :tabindex="(busy) ? -1 : 0" :aria-disabled="busy" @keydown.enter.prevent="!(busy) && switchTab('excel')" @keydown.space.prevent="!(busy) && switchTab('excel')">Excel 文件</button>
			<button class="tab" :class="{ on: tab === 'html' }" role="tab" :aria-selected="tab === 'html'" :disabled="busy" @click="switchTab('html')" :tabindex="(busy) ? -1 : 0" :aria-disabled="busy" @keydown.enter.prevent="!(busy) && switchTab('html')" @keydown.space.prevent="!(busy) && switchTab('html')">HTML 代码</button>
		</view>
		<view class="panel card">
			<view v-if="tab === 'jw'">
				<view class="section-heading">选择你的学校</view><view class="section-description">使用学校原有账号登录教务系统。</view>
				<view class="field"><view id="school-label" class="label">学校与教务系统</view><picker mode="selector" :range="schools" range-key="name" :value="selectedSchoolIndex" :disabled="busy" @change="onPickSchool"><button class="school-choice input" :disabled="busy" aria-labelledby="school-label" role="button" :tabindex="(busy) ? -1 : 0" :aria-disabled="busy" @keydown.enter.prevent="!(busy) && $event.currentTarget.click()" @keydown.space.prevent="!(busy) && $event.currentTarget.click()"><text>{{ selectedSchool ? selectedSchool.name : '请选择学校' }}</text><text class="choice-arrow" aria-hidden="true">⌄</text></button></picker></view>
				<view v-if="unsupportedSchool" class="notice">该学校暂不支持自动提取。可使用学校导出的 Excel 文件，或复制课表表格后使用 HTML 导入。</view>
				<!-- #ifdef H5 -->
				<view v-else class="hint">浏览器需要你自行复制课表 HTML。下一页提供具体步骤；App 端支持登录后提取正方、强智课表。</view>
				<button class="btn btn-primary source-action" :disabled="busy || unsupportedSchool" @click="goWebviewImport" role="button" :tabindex="(busy || unsupportedSchool) ? -1 : 0" :aria-disabled="busy || unsupportedSchool" @keydown.enter.prevent="!(busy || unsupportedSchool) && goWebviewImport()" @keydown.space.prevent="!(busy || unsupportedSchool) && goWebviewImport()">查看浏览器导入步骤</button>
				<!-- #endif -->
				<!-- #ifndef H5 -->
				<view v-else class="hint">进入个人课表页面后，点击「提取课表」。结果会先进入预览，不会立即覆盖课表。</view>
				<button class="btn btn-primary source-action" :disabled="busy || unsupportedSchool" @click="goWebviewImport" role="button" :tabindex="(busy || unsupportedSchool) ? -1 : 0" :aria-disabled="busy || unsupportedSchool" @keydown.enter.prevent="!(busy || unsupportedSchool) && goWebviewImport()" @keydown.space.prevent="!(busy || unsupportedSchool) && goWebviewImport()">打开教务系统</button>
				<!-- #endif -->
			</view>
			<view v-else-if="tab === 'excel'">
				<view class="section-heading">选择 Excel 课表</view><view class="section-description">支持 .xlsx 文件，读取文件中的第一张工作表。</view>
				<view class="format-note"><text class="format-title">文件格式</text><text>第一行填写「节次、周一、周二…周日」，第一列填写节次。</text><text class="format-example">课程@教师@教室@1-16周@1-2节</text><text>同一格内的多门课程用分号或换行分隔；没有教师时保留空字段。</text></view>
				<button class="btn btn-primary source-action" :disabled="busy" @click="chooseExcel" role="button" :tabindex="(busy) ? -1 : 0" :aria-disabled="busy" @keydown.enter.prevent="!(busy) && chooseExcel()" @keydown.space.prevent="!(busy) && chooseExcel()">{{ loading ? '正在读取文件…' : '选择文件并解析' }}</button>
				<view v-if="excelName" class="picked">已选择 {{ excelName }}</view><view class="hint">若当前 App 不支持选择文件，可改用 HTML 导入，或在浏览器版选择 Excel。</view>
			</view>
			<view v-else>
				<view class="section-heading">粘贴课表 HTML</view><view class="section-description">支持正方、强智课表及符合格式的通用表格。</view>
				<label class="label" for="import-html">课表表格代码</label><textarea id="import-html" class="textarea" v-model="htmlText" :maxlength="-1" :disabled="busy" aria-label="课表 HTML 代码" placeholder="粘贴包含 <table> 的完整课表代码" @input="onHtmlInput" />
				<button class="btn btn-primary source-action" :disabled="busy" @click="doHtmlImport" role="button" :tabindex="(busy) ? -1 : 0" :aria-disabled="busy" @keydown.enter.prevent="!(busy) && doHtmlImport()" @keydown.space.prevent="!(busy) && doHtmlImport()">{{ loading ? '正在解析…' : '解析并预览' }}</button><view class="hint">代码只用于解析课程。修改内容后，请重新解析再保存。</view>
			</view>
			<view v-if="errorText" class="inline-error" role="alert">{{ errorText }}</view>
		</view>
		<view v-if="preview.open" class="preview card">
			<view class="preview-heading"><view><view class="section-heading">核对课程</view><view class="section-description">已解析 {{ preview.courses.length }} 条上课安排，请检查时间、地点与周次。</view></view><text class="count-tag">{{ preview.courses.length }} 条</text></view>
			<view v-for="note in preview.notices" :key="note" class="notice" role="status">{{ note }}</view>
			<view class="course-list"><view class="course-row" v-for="c in preview.courses" :key="c.id"><view class="course-name">{{ c.name }}</view><view class="course-facts"><text class="course-time">{{ dayLabel(c.day) }} · {{ c.startSection }}–{{ c.endSection }} 节</text><text>教室：{{ c.room || '未填写' }}</text><text>教师：{{ c.teacher || '未填写' }}</text></view><view class="course-weeks">周次：{{ weeksText(c.weeks) }}</view></view></view>
			<view class="save-area"><view class="save-note"><text class="save-label">保存到「{{ activeSchedule ? activeSchedule.name : '我的课表' }}」</text><text>确认后将替换其中现有的 {{ existingCourseCount }} 门课程。</text></view><view class="pactions"><button class="btn btn-ghost" :disabled="busy" @click="clearPreview" role="button" :tabindex="(busy) ? -1 : 0" :aria-disabled="busy" @keydown.enter.prevent="!(busy) && clearPreview()" @keydown.space.prevent="!(busy) && clearPreview()">取消预览</button><button class="btn btn-primary" :disabled="busy || !preview.courses.length" @click="confirmSave" role="button" :tabindex="(busy || !preview.courses.length) ? -1 : 0" :aria-disabled="busy || !preview.courses.length" @keydown.enter.prevent="!(busy || !preview.courses.length) && confirmSave()" @keydown.space.prevent="!(busy || !preview.courses.length) && confirmSave()">{{ saving ? '正在保存…' : '确认保存' }}</button></view></view>
		</view>
	</view>
</template>

<script setup>
import { onShow, onLoad } from '@dcloudio/uni-app'
import { computed, reactive, ref } from 'vue'
import { ensureInitStorage } from '@/utils/storage'
import { addSchedule, ensureActiveSchedule, upsertCoursesToActive } from '@/utils/timetable'
import { parseExcelFileToCourses, parseHtmlToCourses, getHtmlImportNotices } from '@/utils/parse'
import { formatWeeksText } from '@/utils/weeks'
const tab = ref('jw')
const loading = ref(false)
const saving = ref(false)
const busy = computed(() => loading.value || saving.value)
const errorText = ref('')
const activeSchedule = ref(null)
const existingCourseCount = computed(() => activeSchedule.value?.courses?.length || 0)
const schools = ref([
	{ id: 'zhengfang_zjcu', name: '浙江传媒学院（正方）', url: 'http://newjw.cuz.edu.cn/jwglxt', system: 'zhengfang' },
	{ id: 'qiangzhi_gzy', name: '贵州中医药大学（强智）', url: 'https://jwgl.gzy.edu.cn/jsxsd/', system: 'qiangzhi' },
	{ id: 'zhengfang_gznu', name: '贵州师范大学（正方）', url: 'https://jwgl.gznu.edu.cn/jwglxt/xtgl/login_slogin.html', system: 'zhengfang' },
	{ id: 'zhengfang_ncut', name: '北方工业大学（正方）', url: 'https://jwxtbk.ncut.edu.cn', system: 'zhengfang' },
	{ id: 'zhengfang_fjnu', name: '福建师范大学（正方）', url: 'http://jwglxt.fjnu.edu.cn/', system: 'zhengfang' },
	{ id: 'jinzhi_hqu', name: '华侨大学（金智，暂不支持自动提取）', url: 'https://jwapp-hqu-edu-cn-s.atrust.hqu.edu.cn:9443/jwapp/sys/emaphome/portal/index.do?forceCas=1', system: 'unsupported' },
	{ id: 'cust_portal', name: '长春理工大学（暂不支持自动提取）', url: 'https://portal.cust.edu.cn', system: 'unsupported' },
	{ id: 'xmu_jw', name: '厦门大学（暂不支持自动提取）', url: 'https://jw.xmu.edu.cn/new/index.html', system: 'unsupported' }
])
const selectedSchool = ref(schools.value[0])
const selectedSchoolIndex = computed(() => schools.value.findIndex(s => s.id === selectedSchool.value?.id))
const unsupportedSchool = computed(() => selectedSchool.value?.system === 'unsupported')
const excelName = ref('')
const htmlText = ref('')
const preview = reactive({ open: false, courses: [], notices: [] })
function refreshTarget() { ensureInitStorage(); activeSchedule.value = ensureActiveSchedule() }
function switchTab(t) { if (busy.value || tab.value === t) return; tab.value = t; errorText.value = ''; clearPreview() }
function openPreview(courses) {
	if (!Array.isArray(courses) || !courses.length) throw new Error('未检测到有效课程，请检查课表内容。')
	courses.forEach((c, index) => {
		const name = typeof c?.name === 'string' ? c.name.trim().replace(/\s+/g, ' ').slice(0, 40) : ''
		const label = name ? '课程「' + name + '」' : '第 ' + (index + 1) + ' 门课程'
		const fail = (field, reason) => { throw new Error(label + '：' + field + '无效，' + reason + '。') }
		if (!name) fail('课程名称', '请填写非空名称')
		if (!Number.isInteger(c.day) || c.day < 1 || c.day > 7) fail('星期', '应为 1 至 7 的整数')
		if (!Number.isInteger(c.startSection) || c.startSection < 1 || c.startSection > 30) fail('开始节次', '应为 1 至 30 的整数')
		if (!Number.isInteger(c.endSection) || c.endSection < c.startSection || c.endSection > 30) fail('结束节次', '应为不小于开始节次且不超过 30 的整数')
		if (!Array.isArray(c.weeks)) fail('周次', '应为周次数组，空数组表示不限周次')
		const invalidWeek = c.weeks.findIndex(w => !Number.isInteger(w) || w < 1 || w > 60)
		if (invalidWeek >= 0) fail('周次', '第 ' + (invalidWeek + 1) + ' 项应为 1 至 60 的整数')
	})
	preview.courses = courses; preview.open = true; refreshTarget()
}
function clearPreview() { preview.open = false; preview.courses = []; preview.notices = [] }
function onHtmlInput() { clearPreview(); errorText.value = '' }
function dayLabel(day) { return ['周?', '周一', '周二', '周三', '周四', '周五', '周六', '周日'][Number(day) || 0] || '周?' }
function weeksText(weeks) { return formatWeeksText(weeks) }
function onPickSchool(e) { if (busy.value) return; selectedSchool.value = schools.value[Number(e.detail.value)] || null; errorText.value = ''; clearPreview() }
function goWebviewImport() {
	if (busy.value) return
	if (!selectedSchool.value) { errorText.value = '请先选择学校。'; return }
	if (unsupportedSchool.value) { errorText.value = '该学校暂不支持自动提取，请使用 Excel 或 HTML 导入。'; return }
	clearPreview(); errorText.value = ''
	// 切换学校时按学校 ID 清除原生登录态。
	let lastSchool = ''
	try { lastSchool = uni.getStorageSync('__last_jw_school') || '' } catch (e) {}
	const currentSchool = selectedSchool.value.id || selectedSchool.value.url
	const needRelogin = lastSchool !== '' && lastSchool !== currentSchool
	try { uni.setStorageSync('__last_jw_school', currentSchool) } catch (e) {}
	try { uni.setStorageSync('__last_jw_system', selectedSchool.value.system) } catch (e) {}
	uni.navigateTo({ url: '/pages/import/webview?url=' + encodeURIComponent(selectedSchool.value.url) + '&school=' + encodeURIComponent(selectedSchool.value.name) + '&clearCache=' + (needRelogin ? '1' : '0') })
}
async function chooseExcel() {
	if (busy.value) return
	clearPreview(); errorText.value = ''; excelName.value = ''
	if (typeof uni.chooseFile !== 'function') { errorText.value = '当前 App 不支持选择 Excel 文件。请改用 HTML 导入，或在浏览器版选择 Excel。'; return }
	loading.value = true
	try {
		const res = await new Promise((resolve, reject) => uni.chooseFile({ count: 1, extension: ['xlsx'], success: resolve, fail: reject }))
		const f = res?.tempFiles?.[0]
		if (!f) throw new Error('未选择文件，请重新选择 .xlsx 课表。')
		excelName.value = f.name || 'Excel 课表'
		openPreview(await parseExcelFileToCourses(f))
	} catch (e) {
		clearPreview()
		const message = e?.message || e?.errMsg || '读取失败，请检查文件及数据格式。'
		if (!/cancel|取消/i.test(message)) errorText.value = /not support|不支持|not a function/i.test(message) ? '当前环境无法选择 Excel 文件，请改用 HTML 导入或浏览器版。' : message
	} finally { loading.value = false }
}
async function doHtmlImport() {
	if (busy.value) return
	clearPreview(); errorText.value = ''
	if (!htmlText.value.trim()) { errorText.value = '请先粘贴包含 table 的课表 HTML。'; return }
	loading.value = true
	try { await new Promise(resolve => setTimeout(resolve, 80)); openPreview(parseHtmlToCourses(htmlText.value)); preview.notices = getHtmlImportNotices(htmlText.value) }
	catch (e) { clearPreview(); errorText.value = e?.message || '解析失败，请检查课表格式。' }
	finally { loading.value = false }
}
function savePreviewCourses(courses, targetId) {
	try {
		refreshTarget()
		if ((activeSchedule.value?.id || '') !== targetId) throw new Error('当前课表已改变，请重新确认保存目标。')
		if (!activeSchedule.value) activeSchedule.value = addSchedule('我的课表')
		upsertCoursesToActive(courses); clearPreview(); refreshTarget()
		uni.showToast({ title: '课表已保存', icon: 'none' })
		setTimeout(() => uni.navigateBack({ delta: 1 }), 350)
	} catch (e) { errorText.value = e?.message || '保存失败，请重试。' }
	finally { saving.value = false }
}
function confirmSave() {
	if (busy.value || !preview.courses.length) return
	try {
		refreshTarget()
		const targetId = activeSchedule.value?.id || ''
		const targetName = activeSchedule.value?.name || '我的课表'
		const courses = preview.courses.slice()
		saving.value = true; errorText.value = ''
		uni.showModal({ title: '确认替换课表', content: '将用本次的 ' + courses.length + ' 门课程，替换「' + targetName + '」现有的 ' + existingCourseCount.value + ' 门课程。此操作不能撤销，是否继续？', cancelText: '再核对一下', confirmText: '确认替换', success: res => { if (res.confirm) savePreviewCourses(courses, targetId); else saving.value = false }, fail: () => { saving.value = false; errorText.value = '无法打开确认窗口，请重试。' } })
	} catch (e) { saving.value = false; errorText.value = e?.message || '保存失败，请重试。' }
}
onShow(() => {
	try {
		refreshTarget()
		const temp = uni.getStorageSync('temp_import_courses')
		if (temp) {
			const notices = uni.getStorageSync('temp_import_notices')
			uni.removeStorageSync('temp_import_courses'); uni.removeStorageSync('temp_import_notices')
			clearPreview(); errorText.value = ''; openPreview(temp)
			preview.notices = Array.isArray(notices) ? notices.filter(note => typeof note === 'string') : []
		}
	} catch (e) { clearPreview(); errorText.value = e?.message || '读取导入结果失败，请重新解析。' }
})
onLoad(q => { ensureInitStorage(); if (['jw', 'excel', 'html'].includes(q?.mode)) tab.value = q.mode })
</script>

<style scoped>
.page { max-width: 920px; margin: 0 auto; padding: 28px 28px 40px; box-sizing: border-box; color: var(--ink); }
.page-heading { margin: 4px 0 26px; }
.eyebrow { font-size: 12px; font-weight: 600; letter-spacing: 1px; color: var(--brand); }
.page-title { margin-top: 7px; font-size: 30px; font-weight: 750; line-height: 1.3; }
.page-description { margin-top: 9px; color: var(--muted); font-size: 15px; line-height: 1.65; }
.import-steps { display: flex; gap: 22px; margin-bottom: 25px; color: var(--muted); font-size: 13px; }
.step { display: flex; align-items: center; gap: 8px; min-width: 0; }
.step-number { display: inline-flex; align-items: center; justify-content: center; width: 24px; height: 24px; border-radius: 50%; border: 1px solid var(--line); font-size: 12px; }
.step.current { color: var(--brand); }.step.current .step-number { background: var(--brand-soft); border-color: transparent; }
.tabs { display: flex; gap: 5px; padding: 5px; background: var(--surface-soft); border-radius: 12px; margin-bottom: 18px; }
.tab { flex: 1; min-width: 0; min-height: 44px; margin: 0; padding: 10px 4px; border: 0; border-radius: 9px; background: transparent; color: var(--muted); font-size: 14px; line-height: 24px; font-weight: 500; }
.tab::after, .school-choice::after { border: 0; }.tab.on { background: var(--surface); color: var(--brand); box-shadow: 0 1px 4px rgba(36,48,71,.07); font-weight: 650; }
.panel, .preview { padding: 26px; border: 1px solid var(--line); border-radius: 16px; background: var(--surface); }
.section-heading { font-size: 20px; line-height: 1.4; font-weight: 650; }.section-description { margin-top: 6px; color: var(--muted); font-size: 14px; line-height: 1.65; }
.field { margin-top: 24px; }.label { display: block; font-size: 13px; font-weight: 600; margin: 20px 0 9px; }
.school-choice { display: flex; align-items: center; justify-content: space-between; gap: 12px; width: 100%; min-height: 50px; height: auto; padding: 12px 15px; margin: 0; text-align: left; white-space: normal; font-size: 14px; line-height: 1.6; }.school-choice text:first-child { min-width: 0; overflow-wrap: anywhere; }.choice-arrow { flex-shrink: 0; color: var(--muted); }
.source-action { margin: 22px 0 0; width: fit-content; max-width: 100%; min-height: 44px; }
.hint, .picked { margin-top: 14px; color: var(--muted); font-size: 13px; line-height: 1.7; overflow-wrap: anywhere; }.notice { margin-top: 16px; padding: 12px 14px; background: var(--surface-soft); border-radius: 10px; color: var(--muted); font-size: 13px; line-height: 1.7; }
.format-note { display: flex; flex-direction: column; gap: 9px; margin-top: 20px; padding: 16px; background: var(--surface-soft); border-radius: 10px; color: var(--muted); font-size: 13px; line-height: 1.65; }.format-title { color: var(--ink); font-weight: 600; }.format-example { color: var(--ink); font-family: ui-monospace, monospace; overflow-wrap: anywhere; }
.textarea { width: 100%; min-height: 220px; padding: 14px; border: 1px solid var(--line); border-radius: 10px; background: var(--surface-soft); box-sizing: border-box; color: var(--ink); font-size: 14px; line-height: 1.65; }
.inline-error { margin-top: 18px; padding: 12px 14px; border: 1px solid rgba(182,66,75,.24); border-radius: 10px; color: var(--danger); background: #FCF2F3; font-size: 14px; line-height: 1.6; overflow-wrap: anywhere; }
.preview { margin-top: 22px; }.preview-heading { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; }.count-tag { flex-shrink: 0; margin-top: 3px; padding: 5px 10px; border-radius: 7px; color: var(--brand); background: var(--brand-soft); font-size: 12px; line-height: 1.5; }
.course-list { margin-top: 18px; }.course-row { padding: 18px 0; border-top: 1px solid var(--line); }.course-name { font-size: 16px; font-weight: 650; line-height: 1.6; overflow-wrap: anywhere; }.course-facts { display: flex; flex-wrap: wrap; gap: 5px 18px; margin-top: 7px; font-size: 13px; line-height: 1.7; color: var(--muted); overflow-wrap: anywhere; }.course-time { color: var(--ink); }.course-weeks { margin-top: 6px; color: var(--muted); font-size: 13px; line-height: 1.7; overflow-wrap: anywhere; }
.save-area { border-top: 1px solid var(--line); padding-top: 22px; }.save-note { display: flex; flex-direction: column; gap: 5px; color: var(--muted); font-size: 13px; line-height: 1.7; overflow-wrap: anywhere; }.save-label { color: var(--ink); font-weight: 600; }.pactions { display: flex; justify-content: flex-end; gap: 12px; margin-top: 18px; }.pactions .btn { min-height: 44px; margin: 0; }
button:focus-visible { outline: 2px solid var(--brand); outline-offset: 3px; }button[disabled] { opacity: .55; cursor: not-allowed; }
@media (max-width: 719px) {
  .page { padding: 14px 16px calc(24px + env(safe-area-inset-bottom)); }
  .eyebrow, .page-title { display: none; }
  .page-heading { margin: 0 0 16px; }
  .page-description { margin-top: 0; font-size: 13px; }
  .import-steps { justify-content: space-between; gap: 8px; margin-bottom: 16px; font-size: 11px; }
  .step { gap: 5px; }.step-number { width: 20px; height: 20px; font-size: 11px; flex-shrink: 0; }
  .tabs { margin-bottom: 14px; padding: 3px; border-radius: 10px; }
  .tab { font-size: 13px; }
  .panel, .preview { padding: 18px 16px; border-radius: 14px; box-shadow: none; }
  .section-heading { font-size: 18px; }.section-description { font-size: 13px; }
  .field { margin-top: 16px; }.label { margin-top: 16px; }
  .school-choice { min-height: 48px; padding: 10px 12px; }
  .source-action { width: 100%; min-height: 48px; margin-top: 18px; }
  .textarea { min-height: 160px; font-size: 16px; padding: 12px; }
  .hint { font-size: 12px; margin-top: 12px; }
  .preview { margin-top: 16px; }.course-list { margin-top: 12px; }
  .course-row { padding: 14px 0; }.course-facts { flex-direction: column; gap: 2px; }
  .save-area { padding-top: 16px; }.pactions { gap: 8px; margin-top: 14px; }
  .pactions .btn { flex: 1; min-width: 0; min-height: 48px; padding: 11px 8px; }
}
</style>
