// 安卓原生部分（日历、桌面小组件、文件读写）的统一入口，实现在 uni_modules/kb-native。
// #ifdef APP-PLUS
import * as plugin from '@/uni_modules/kb-native'
// #endif

export const NEED_BUILD = '当前安装包不含这个功能，请用 HBuilderX 重新打包安装'

export function native(name, ...args) {
	// #ifdef APP-PLUS
	if (uni.getSystemInfoSync().platform !== 'android' || typeof plugin[name] !== 'function') throw new Error(NEED_BUILD)
	return plugin[name](...args)
	// #endif
	// #ifndef APP-PLUS
	throw new Error('网页版没有这个功能')
	// #endif
}
