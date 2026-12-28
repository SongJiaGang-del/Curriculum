import { copyText } from './ui.js'
import { toShareText } from './transfer.js'

/** 复制课表文字；App 上再打开系统分享面板。 */
export async function shareSchedule(schedule) {
	const text = toShareText(schedule)
	await copyText(text, '课表文字已复制，粘贴发给同学即可')
	// #ifdef APP-PLUS
	try { plus.share.sendWithSystem({ type: 'text', content: text }, () => {}, () => {}) } catch (error) { /* 已经复制好了 */ }
	// #endif
}
