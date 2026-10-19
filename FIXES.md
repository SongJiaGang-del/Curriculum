# Curriculum 缺陷修复计划

> 针对 HTML 课表解析链路（webview 注入 → 分块传输 → parse.js 解析）共 9 个缺陷，按优先级分步修复。
> 每步独立可验证，完成后打勾再进行下一步。

---

## Step 1 — 修复 `expectedLen` 被 URL 冒号截断导致流程静默终止

**文件**：[pages/import/webview.vue](pages/import/webview.vue)

**问题**
`onTitleUpdate` 用 `title.split(':')[1]` 解析长度，但 title 格式为
`__JW_READY__:<len>`，如果 `<len>` 前后还有内容（比如 WebView 把
完整 URL 附在 title 后），`split(':')[1]` 会拿到错误片段。更根本的问题是
`split(':')` 在 URL 里（`https://...`）会产生多段，只取 `[1]` 必然出错。

**修复方案**
用更健壮的前缀截取替代 split：

```js
// 原代码（webview.vue onTitleUpdate 函数内）
var len = parseInt(title.split(':')[1]) || 0

// 改为
var len = parseInt(title.slice('__JW_READY__:'.length)) || 0
```

同理，注入脚本里广播 ready 信号时，长度直接拼在固定前缀后面，不要包含任何其他内容——检查注入 JS 中 `document.title="__JW_READY__:"+h.length` 这行确认无额外拼接（当前已正确，只需修改接收侧）。

**验证**
在含 `https://` 学校 URL 的教务系统上点击提取，loading 应正常出现并开始读取分块，不再静默消失。

---

## Step 2 — 为 `reading` 状态添加超时自动复原，防止永久 loading

**文件**：[pages/import/webview.vue](pages/import/webview.vue)

**问题**
分块读取中途若页面跳转或 WebView 重新加载，`this.reading` 被置为 `true`
后永远不会复原，`setInterval` 不再注入脚本，`requestChunk` 也不再触发，
用户看到无限 loading，只能杀进程。

**修复方案**
在 `requestChunk` 发出第一个分块请求时，启动一个超时定时器（15 秒）。
若超时前未完成，强制复原状态并提示用户：

```js
// 在 data() 中新增
readTimeout: null,

// 修改 onTitleUpdate 中开始读取的位置（设 reading=true 之后）
this.reading = true
var self = this
if (this.readTimeout) clearTimeout(this.readTimeout)
this.readTimeout = setTimeout(function () {
    if (!self.reading) return
    self.reading = false
    self.chunks = []
    uni.hideLoading()
    uni.showToast({ title: '读取超时，请重试', icon: 'none', duration: 2500 })
}, 15000)

// 在分块读取完成（进入 startParse 之前）清除超时
if (this.readTimeout) { clearTimeout(this.readTimeout); this.readTimeout = null }
this.reading = false

// cleanup() 中也要清除
if (this.readTimeout) { clearTimeout(this.readTimeout); this.readTimeout = null }
```

**验证**
读取过程中手动在 WebView 内点击跳转到其他页面，15 秒后应弹出"读取超时，请重试"提示，loading 消失，用户可重新操作。

---

## Step 3 — 修复 title 分块截断误判为"传输完成"

**文件**：[pages/import/webview.vue](pages/import/webview.vue)

**问题**
部分 Android WebView / HarmonyOS 对 `document.title` 有原生长度限制（低端机
约 512 字节），每块请求 5000 字符但实际收到更少。当前判断逻辑：

```js
if (chunk.length > 0 && received < this.expectedLen) {
    // 继续请求
} else {
    // 误认为传完，进入解析
}
```

只要 chunk 非空就继续，但若 `chunk.length < 5000` 且 `received < expectedLen`，
应该继续而非结束——然而若 native 截断后 chunk 为空字符串，会直接走 else 分支
用不完整 HTML 解析。

**修复方案**
在 chunk 为空时单独处理，而不是和"传完"合并：

```js
if (title.indexOf('__JW_C__') === 0) {
    var chunk = title.substring(8)
    this.chunks.push(chunk)
    var received = this.chunks.reduce(function (s, c) { return s + c.length }, 0)

    if (received >= this.expectedLen) {
        // 正常完成
        this.finishReading()
    } else if (chunk.length === 0) {
        // native 截断或空块，视为传输失败
        this.reading = false
        uni.hideLoading()
        uni.showModal({
            title: '读取中断',
            content: '页面内容传输被截断，请尝试 HTML 导入方式。',
            showCancel: false
        })
    } else {
        // 正常继续
        var self = this
        setTimeout(function () { self.requestChunk(received) }, 30)
    }
    return
}

// 抽出 finishReading 方法
finishReading() {
    var html = this.chunks.join('')
    this.chunks = []
    this.reading = false
    if (this.readTimeout) { clearTimeout(this.readTimeout); this.readTimeout = null }
    uni.hideLoading()
    // 重置按钮状态
    try {
        this.wv.evalJS(
            'var b=document.getElementById("__jb");'
            + 'if(b){b.innerText="\\u63d0\\u53d6\\u8bfe\\u8868";b.style.background="#2563eb";}'
        )
    } catch (e) {}
    this.startParse(html)
}
```

**验证**
在低端机或模拟限制下，空 chunk 出现时应弹出"读取中断"提示而非静默解析出错误课表。

---

## Step 4 — 修复跨域 iframe 静默跳过导致课表提取失败

**文件**：[pages/import/webview.vue](pages/import/webview.vue)（注入 JS 字符串）

**问题**
注入脚本遍历 iframe 时，对跨域 iframe 的 `contentDocument` 访问会抛
SecurityError，被 try/catch 吞掉，静默跳过。若课表在跨域 iframe 里（部分
高校 SSO 登录后在子 frame 内展示），最终取到外层空页面 HTML，解析出零门课。

**修复方案**
在 catch 块内把跨域 iframe 的 `src` 记录下来，提示用户手动导航到该地址：

```js
// 注入 JS 的 iframe 遍历部分（在 injectScript 方法里对应的字符串中修改）

// 原逻辑（伪代码）：
for each iframe:
    try { d = iframe.contentDocument } catch(e) { skip }

// 改为：
var crossOriginSrcs = []
for each iframe:
    try {
        d = iframe.contentDocument
        if d has tables: use d; break
    } catch(e) {
        // 跨域，记录 src
        try { crossOriginSrcs.push(iframe.src || iframe.getAttribute('src') || '') } catch(_) {}
    }

// 若最终 h 为空且有跨域 iframe，把地址附在 title 里告知 App 端
if (!h && crossOriginSrcs.length > 0) {
    document.title = '__JW_CROSSORIGIN__:' + crossOriginSrcs[0]
    return
}
```

App 端 `onTitleUpdate` 新增处理：

```js
if (title.indexOf('__JW_CROSSORIGIN__:') === 0) {
    var src = title.slice('__JW_CROSSORIGIN__:'.length)
    uni.showModal({
        title: '课表在子框架中',
        content: '检测到课表在独立子页面：\n' + src + '\n\n请在浏览器地址栏手动访问该页面后再次提取，或使用 HTML 导入。',
        showCancel: false
    })
    return
}
```

**验证**
访问含跨域 iframe 的教务系统时，点击提取应弹出"课表在子框架中"提示并显示子页面地址，而非静默返回空结果。

---

## Step 5 — 修复学校系统分类错误（金智/厦大走了正方解析器）

**文件**：[pages/import/webview.vue](pages/import/webview.vue) 和
[pages/import/import.vue](pages/import/import.vue)

**问题**
`webview.vue` 的解析器选择逻辑：

```js
if (schoolId.indexOf('qiangzhi') === 0) {
    courses = parseQiangzhiHTML(html)
} else {
    courses = parseZhengfangHTML(html)   // 其余全走正方，包括金智、厦大
}
```

`import.vue` 的学校列表里 `jinzhi_hqu`、`cust_portal`、`xmu_jw` 均不属于
正方系统，用正方解析器必然失败，但报错提示是"未找到课表"，用户不知道
是系统未适配。

**修复方案**

第一步：在 `import.vue` 的学校列表里为每个学校加 `system` 字段，并增加
"暂未适配"标记：

```js
const schools = ref([
    { id: 'zhengfang_zjcu', name: '浙江传媒学院', url: '...', system: 'zhengfang' },
    { id: 'qiangzhi_gzy',  name: '贵州中医药大学', url: '...', system: 'qiangzhi' },
    { id: 'zhengfang_gznu', name: '贵州师范大学', url: '...', system: 'zhengfang' },
    { id: 'zhengfang_ncut', name: '北方工业大学', url: '...', system: 'zhengfang' },
    { id: 'jinzhi_hqu',    name: '华侨大学（金智，暂不支持自动提取）', url: '...', system: 'unsupported' },
    { id: 'zhengfang_fjnu', name: '福建师范大学', url: '...', system: 'zhengfang' },
    { id: 'cust_portal',   name: '长春理工大学（暂不支持自动提取）', url: '...', system: 'unsupported' },
    { id: 'xmu_jw',        name: '厦门大学（暂不支持自动提取）', url: '...', system: 'unsupported' },
])
```

第二步：`goWebviewImport` 中对 `unsupported` 系统拦截，提示改用 HTML 导入：

```js
function goWebviewImport() {
    if (!selectedSchool.value) { ... }
    if (selectedSchool.value.system === 'unsupported') {
        uni.showModal({
            title: '该学校暂不支持自动提取',
            content: '请在浏览器手动打开课表页面，复制网页源码后使用「HTML 导入」。',
            showCancel: false
        })
        return
    }
    // ... 原有逻辑
}
```

第三步：`webview.vue` 的 `startParse` 改为读取 `system` 字段决定解析器：

```js
var system = ''
try { system = uni.getStorageSync('__last_jw_system') || '' } catch(e) {}

var courses
if (system === 'qiangzhi') {
    courses = parseQiangzhiHTML(html)
} else {
    courses = parseZhengfangHTML(html)
}
```

同时 `import.vue` 里 `goWebviewImport` 存储时从 `id` 改为存 `system`：

```js
uni.setStorageSync('__last_jw_system', selectedSchool.value.system)
```

**验证**
选择"华侨大学"时点击"前往教务系统"应直接弹出不支持提示；选择"贵州中医药大学"
提取后应走强智解析器（`parseQiangzhiHTML`）。

---

## Step 6 — 修复强智解析失败静默回退正方，可能解出乱码课程

**文件**：[utils/parse.js](utils/parse.js)

**问题**
`parseQiangzhiHTML` 解析出零结果时：

```js
if (unique.length === 0) {
    return parseZhengfangHTML(html)  // 用完全不匹配的解析器重试
}
```

强智 HTML 喂给正方解析器，若碰巧匹配了某个无关 table，会静默返回乱码课程。

**修复方案**
删除这个静默回退，改为抛出有意义的错误：

```js
// 原代码
if (unique.length === 0) {
    return parseZhengfangHTML(html)
}
return unique

// 改为
if (unique.length === 0) {
    throw new Error('强智系统课表解析失败：未检测到有效课程。请确认已打开个人课表页面，或改用 HTML 导入。')
}
return unique
```

**验证**
用强智学校账号在错误页面（如登录页）点击提取，应弹出上述错误提示，而非
解析出乱码课程或静默返回空。

---

## Step 7 — 修复 rowspan+colspan 交叉时列位置偏移导致 day 字段错误

**文件**：[utils/parse.js](utils/parse.js)（`parseZhengfangHTML` 和 `parseQiangzhiHTML` 内的行解析逻辑）

**问题**
当一个单元格同时有 `colspan=2 rowspan=3` 时，`rowspanRemain` 对
`colPointer` 到 `colPointer+colspan` 的每列都记录 `rowspan-1`，这部分正确。

但后续某行若有另一个 `colspan>1` 的单元格，在 `colPointer` 跳过被
rowspan 占据的列时，`cellPointer` 没有同步跳，导致后续所有 cell 的
`actualCol` 全部偏移，课程的 `day` 字段解析错误。

根本原因：`rowspanRemain` 每次减 1 的操作在遍历开始时就执行（跳过
rowspan 列的同时减），但对于 colspan>1 的占位，减 1 的次数不正确。

**修复方案**
将 rowspan 跟踪分两阶段：先完整计算本行每列的"来源"（被占/新 cell），
再提取课程。关键是 rowspan 的减值必须在**本行遍历结束后**统一执行，
而不是边遍历边减。

两个解析函数（`parseZhengfangHTML` 和 `parseQiangzhiHTML`）里的核心
while 循环改为：

```js
// 第一阶段：计算本行各列归属，不修改 rowspanRemain
var cellPositions = []
var colPointer = 0
var cellPointer = 0

while (colPointer < totalCols) {
    if (rowspanRemain[colPointer] > 0) {
        // 被上方 rowspan 占据，跳过
        colPointer++
        continue
    }
    if (cellPointer >= cells.length) break

    var cellHtml = cells[cellPointer]
    var colspan  = (cellHtml.match(/colspan=["']?(\d+)["']?/i) || [,1])[1] | 0
    var rowspan  = (cellHtml.match(/rowspan=["']?(\d+)["']?/i) || [,1])[1] | 0
    colspan = Math.max(1, colspan)
    rowspan = Math.max(1, rowspan)

    cellPositions.push({ cellIndex: cellPointer, actualCol: colPointer, colspan, rowspan })
    colPointer  += colspan
    cellPointer += 1
}

// 第二阶段：本行遍历完后，统一更新 rowspanRemain
for (var pi = 0; pi < cellPositions.length; pi++) {
    var pos = cellPositions[pi]
    if (pos.rowspan > 1) {
        for (var cs = 0; cs < pos.colspan; cs++) {
            if (pos.actualCol + cs < totalCols) {
                rowspanRemain[pos.actualCol + cs] = pos.rowspan - 1
            }
        }
    }
}
// 被 rowspan 占据但本行未被 cellPositions 覆盖的列，不在这里减（下一行遍历时跳过即可）
```

**注意**：两个函数（`parseZhengfangHTML` 约 L252，`parseQiangzhiHTML` 约 L768）
都要同步修改，逻辑相同。

**验证**
找一份含合班课（colspan=2 rowspan=2）的正方系统 HTML，解析后课程的
`day` 字段应与页面显示一致，不再出现"周一的课被解析成周三"的情况。

---

## Step 8 — 修复正则匹配 `<table>` 无法处理嵌套导致 HTML 被截断

**文件**：[utils/parse.js](utils/parse.js)

**问题**
`parseHtmlToCourses` 和 `parseZhengfangHTML` 用正则提取 table：

```js
var tm = text.match(/<table[\s\S]*?>[\s\S]*?<\/table>/i)
```

惰性匹配在第一个 `</table>` 处停止，无法处理 table 嵌套（教务系统普遍
用 table 套 table 布局），会截断课表 table，丢失后半部分行。

**修复方案**
写一个基于括号计数的 table 提取函数，正确处理嵌套：

```js
function extractOuterTables(html) {
    var results = []
    var depth = 0
    var start = -1
    var lower = html.toLowerCase()
    var i = 0

    while (i < lower.length) {
        if (lower.startsWith('<table', i) && /[\s>]/.test(lower[i + 6] || ' ')) {
            if (depth === 0) start = i
            depth++
            i += 6
        } else if (lower.startsWith('</table', i)) {
            depth--
            if (depth === 0 && start !== -1) {
                results.push(html.slice(start, i + 8))
                start = -1
            }
            i += 7
        } else {
            i++
        }
    }
    return results
}
```

替换位置：
- `parseHtmlToCourses`：把 `text.match(/<table...>`)` 替换为
  `var tables = extractOuterTables(text); var tm = tables[0]`
- `parseZhengfangHTML`：把 `html.match(/<table[\s\S]*?>[\s\S]*?<\/table>/gi)`
  替换为 `extractOuterTables(html)`，后续的 `tables[ti]` 循环逻辑不变

**验证**
粘贴一段含嵌套 table 的教务系统 HTML（外层 table 做布局，内层 table
才是课表），解析后课程数应与实际课表一致，不再只解出前几行。

---

## Step 9 — 修复 `classifyLine` 将短课程名误判为教师名

**文件**：[utils/parse.js](utils/parse.js)（`parseZhengfangHTML` 内部 `classifyLine` 函数，
以及 `parseQiangzhiHTML` 内同名函数）

**问题**
当前 teacher 识别正则：

```js
if (/^[一-龥]{2,5}$/.test(t.replace(/[,，、\s]/g, ''))) return 'teacher'
```

"体育"、"英语"、"数学"、"政治"等 2-4 字短课程名完全满足该条件，
若上下文已有 name，这些行被误判为 teacher，实际课程名被丢弃或置空。

**修复方案**
在识别 teacher 之前，增加常见课程名关键词的排除规则，并缩小汉字范围为 2-4
字但要求不含纯学科词：

```js
function classifyLine(line) {
    var t = line.trim()
    if (!t) return 'empty'
    if (/^[-—_=]{2,}$/.test(t)) return 'sep'
    if (/\d+.*周/.test(t)) return 'weeks'
    if (/第?\s*0?\d+\s*[-~]\s*0?\d+\s*节/.test(t) || /第?\s*0?\d+\s*节/.test(t)) return 'section'
    if (/[楼室区栋]/.test(t) || /校区/.test(t) || /^[A-Za-z][-]?\d{2,5}$/.test(t) || /^\d{1,2}-\d{3,4}$/.test(t)) return 'room'

    // 排除含学科/课程特征词的短字符串，避免把课程名误判为教师
    var COURSE_KEYWORDS = /数学|英语|语文|物理|化学|生物|政治|历史|地理|体育|音乐|美术|信息|计算机|程序|算法|数据|网络|经济|管理|文学|力学|电路|机械|统计/
    var stripped = t.replace(/[,，、\s]/g, '')
    if (/^[一-龥]{2,5}$/.test(stripped) && !COURSE_KEYWORDS.test(t)) return 'teacher'

    return 'name'
}
```

两个解析函数中的 `classifyLine` 都要同步修改。

**验证**
解析含"体育"、"大学英语"等短名称课程的正方 HTML，这些课程的 `name`
字段应正确填入课程名，`teacher` 字段应为空或正确教师名，不再混淆。

---

## 执行顺序与文件索引

| 步骤 | 主要文件 | 问题类型 | 优先级 |
|------|----------|----------|--------|
| Step 1 | [webview.vue](pages/import/webview.vue) | 传输协议 bug | 🔴 立即 |
| Step 2 | [webview.vue](pages/import/webview.vue) | 状态管理缺陷 | 🔴 立即 |
| Step 3 | [webview.vue](pages/import/webview.vue) | 传输协议 bug | 🔴 立即 |
| Step 4 | [webview.vue](pages/import/webview.vue) | 提取逻辑缺陷 | 🟡 中 |
| Step 5 | [import.vue](pages/import/import.vue) + [webview.vue](pages/import/webview.vue) | 系统分类错误 | 🟡 中 |
| Step 6 | [parse.js](utils/parse.js) | 静默错误 | 🟡 中 |
| Step 7 | [parse.js](utils/parse.js) | 解析逻辑 bug | 🟡 中 |
| Step 8 | [parse.js](utils/parse.js) | 正则截断 | 🟡 中 |
| Step 9 | [parse.js](utils/parse.js) | 字段误判 | 🟢 优化 |
