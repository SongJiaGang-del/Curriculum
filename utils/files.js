// 选文件、存文件。App 使用系统文件选择器，不需要存储权限。
import { native } from './native.js'

// #ifdef APP-PLUS
let request = 7300
function startForResult(build) {
	return new Promise((resolve, reject) => {
		try {
			const main = plus.android.runtimeMainActivity(), Intent = plus.android.importClass('android.content.Intent'), code = ++request, previous = main.onActivityResult
			main.onActivityResult = (requestCode, resultCode, data) => {
				if (requestCode !== code) { if (previous) previous(requestCode, resultCode, data); return }
				main.onActivityResult = previous
				if (resultCode !== -1 || !data) return resolve('')
				plus.android.importClass(data)
				const uri = data.getData()
				resolve(uri ? String(plus.android.invoke(uri, 'toString')) : '')
			}
			const intent = build(Intent)
			intent.addCategory(Intent.CATEGORY_OPENABLE)
			main.startActivityForResult(intent, code)
		} catch (error) { reject(new Error('没能打开系统文件选择器，可以改用复制粘贴')) }
	})
}
function decode(base64) {
	const buffer = uni.base64ToArrayBuffer(base64)
	if (!buffer || !buffer.byteLength) throw new Error('文件是空的，或者没有读取权限')
	return buffer
}
// #endif

/** UTF-8 字节转文字。App 的逻辑层没有 TextDecoder，所以自己解。 */
export function utf8(buffer) {
	if (typeof TextDecoder !== 'undefined') return new TextDecoder('utf-8').decode(buffer)
	const bytes = new Uint8Array(buffer), parts = []
	let text = '', i = 0
	while (i < bytes.length) {
		const first = bytes[i++], more = first < 0x80 ? 0 : first >= 0xf0 ? 3 : first >= 0xe0 ? 2 : first >= 0xc2 ? 1 : -1
		let code = more === 0 ? first : more > 0 ? first & (0x3f >> more) : 0xfffd
		for (let n = 0; n < more; n++) {
			if ((bytes[i] & 0xc0) !== 0x80) { code = 0xfffd; break }
			code = code << 6 | bytes[i++] & 0x3f
		}
		text += code > 0xffff ? String.fromCharCode(0xd800 + (code - 0x10000 >> 10), 0xdc00 + (code - 0x10000 & 0x3ff)) : String.fromCharCode(code)
		if (text.length > 4096) { parts.push(text); text = '' }
	}
	return (parts.join('') + text).replace(/^\uFEFF/, '')
}

/** 返回 { name, buffer }；取消时返回 null。 */
export async function pickFile(kind) {
	// #ifdef APP-PLUS
	const uri = await startForResult(Intent => { const intent = new Intent(Intent.ACTION_GET_CONTENT); intent.setType('*/*'); return intent })
	return uri ? { name: decodeURIComponent(uri).split('/').pop(), buffer: decode(native('readDocument', uri)) } : null
	// #endif
	// #ifdef H5
	return new Promise((resolve, reject) => {
		const input = document.createElement('input')
		input.type = 'file'
		input.accept = kind === 'backup' ? '.json,.txt,application/json' : '.xlsx,.xls,.csv,.html,.htm,.txt'
		input.onchange = () => {
			const file = input.files[0], reader = new FileReader()
			if (!file) return resolve(null)
			if (file.size > 10 * 1024 * 1024) return reject(new Error('文件超过 10 MB，请确认选的是课表'))
			reader.onload = () => resolve({ name: file.name, buffer: reader.result })
			reader.onerror = () => reject(new Error('文件没有读出来，请重新选择'))
			reader.readAsArrayBuffer(file)
		}
		input.oncancel = () => resolve(null)
		input.click()
	})
	// #endif
}

/** 返回是否已保存；取消时返回 false。 */
export async function saveFile(name, text, type = 'application/json') {
	// #ifdef APP-PLUS
	const uri = await startForResult(Intent => { const intent = new Intent(Intent.ACTION_CREATE_DOCUMENT); intent.setType(type); intent.putExtra(Intent.EXTRA_TITLE, name); return intent })
	if (!uri) return false
	if (!native('writeDocument', uri, text)) throw new Error('文件没有保存成功，可以改用复制')
	return true
	// #endif
	// #ifdef H5
	const url = URL.createObjectURL(new Blob([text], { type: type + ';charset=utf-8' })), link = document.createElement('a')
	link.href = url
	link.download = name
	document.body.appendChild(link)
	link.click()
	link.remove()
	setTimeout(() => URL.revokeObjectURL(url), 10000)
	return true
	// #endif
}
