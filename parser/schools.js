// 内置学校。system 决定读取方式：zhengfang / qiangzhi / auto（按网址和页面自动判断）。
export const SCHOOLS = [
	{ id: 'zhengfang_zjcu', name: '浙江传媒学院', system: 'zhengfang', url: 'http://newjw.cuz.edu.cn/jwglxt' },
	{ id: 'zhengfang_gznu', name: '贵州师范大学', system: 'zhengfang', url: 'https://jwgl.gznu.edu.cn/jwglxt/xtgl/login_slogin.html' },
	{ id: 'zhengfang_ncut', name: '北方工业大学', system: 'zhengfang', url: 'https://jwxtbk.ncut.edu.cn' },
	{ id: 'zhengfang_fjnu', name: '福建师范大学', system: 'zhengfang', url: 'http://jwglxt.fjnu.edu.cn/' },
	{ id: 'qiangzhi_gzy', name: '贵州中医药大学', system: 'qiangzhi', url: 'https://jwgl.gzy.edu.cn/jsxsd/' },
	{ id: 'jinzhi_hqu', name: '华侨大学', system: 'auto', untested: true, url: 'https://jwapp-hqu-edu-cn-s.atrust.hqu.edu.cn:9443/jwapp/sys/emaphome/portal/index.do?forceCas=1' },
	{ id: 'cust_portal', name: '长春理工大学', system: 'auto', untested: true, url: 'https://portal.cust.edu.cn' },
	{ id: 'xmu_jw', name: '厦门大学', system: 'auto', untested: true, url: 'https://jw.xmu.edu.cn/new/index.html' }
]

export const SYSTEM_NAMES = { zhengfang: '正方', qiangzhi: '强智', auto: '自动识别' }

export function systemFromUrl(url) {
	if (/\/jwglxt(?:\/|$|\?)/i.test(url)) return 'zhengfang'
	if (/\/jsxsd(?:\/|$|\?)/i.test(url)) return 'qiangzhi'
	return 'auto'
}

/** 整理用户填写的网址；只接受 http / https。 */
export function normalizeSchoolUrl(input) {
	let url = String(input || '').trim().replace(/\s+/g, '')
	if (!url) throw new Error('请填写教务系统网址')
	if (!/^[a-z][a-z\d+.-]*:/i.test(url)) url = 'http://' + url
	const match = url.match(/^(https?):\/\/([^/?#\s]+)(.*)$/i)
	if (!match || !/^(?:[\w-]+\.)+[a-z]{2,}(?::\d{1,5})?$|^\d{1,3}(?:\.\d{1,3}){3}(?::\d{1,5})?$/i.test(match[2])) throw new Error('网址不对，请从浏览器地址栏完整复制')
	return match[1].toLowerCase() + '://' + match[2].toLowerCase() + match[3]
}

export function searchSchools(list, keyword) {
	const word = String(keyword || '').trim().toLowerCase()
	return word ? list.filter(school => (school.name + ' ' + school.url + ' ' + (SYSTEM_NAMES[school.system] || '')).toLowerCase().includes(word)) : list
}
