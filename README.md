# Curriculum

一个基于 uni-app + Vue 3 的移动端课程表应用。项目支持多课表管理、教务系统导入、Excel/HTML 导入、手动添加课程、日期校准、上课时间配置和课程冲突提示，适合作为个人课表工具或二次开发模板。

## 功能特性

- 课表首页：按周展示课程，支持左右滑动切换周次。
- 多课表管理：新增、切换、删除、重命名课表。
- 课程导入：支持教务系统 WebView 提取、Excel 文件导入、HTML 表格导入。
- 手动课程：双击格子添加课程，保存前检测同一天、同节次、同周次冲突。
- 日期校准：支持设置学期开始日期和当前日期，校准日期会随真实日期自动递增。
- 课程显示：按课程名稳定生成颜色，过去周次和当前周已过去日期会置灰。
- 周次解析：支持 `1-16周`、`1-16周(单)`、`2-16周(双)`、`1，3，7周` 等格式。

## 技术栈

- uni-app
- Vue 3
- SCSS
- xlsx
- App-Plus WebView/plus API，用于 App 端教务系统页面提取

## 目录结构

```text
.
├── App.vue
├── main.js
├── manifest.json
├── pages.json
├── pages
│   ├── index        # 课表首页
│   ├── import       # 教务、Excel、HTML 导入
│   └── setting      # 时间、日期、课表管理
├── utils
│   ├── date.js      # 日期校准、周次计算
│   ├── parse.js     # Excel/HTML/教务课表解析
│   ├── storage.js   # 本地存储 key 和初始化
│   ├── timetable.js # 课表、课程、颜色、周次标准化
│   └── weeks.js     # 周次文本解析
├── styles
└── static
```

## 克隆后如何运行

### 1. 克隆项目

```bash
git clone https://github.com/SongJiaGang-del/Curriculum.git
cd Curriculum
```

### 2. 安装依赖

项目使用 `xlsx` 解析 Excel。克隆后先安装依赖：

```bash
npm install
```

如果安装后发现 `package.json` 不是标准项目配置，请先检查它是否被组件包配置覆盖。当前项目推荐用 HBuilderX 打开运行，命令行构建需要你补充标准 uni-app 脚本。

### 3. 用 HBuilderX 运行

1. 打开 HBuilderX。
2. 选择“文件 -> 打开目录”，打开本项目根目录。
3. 运行到浏览器、Android 模拟器或真机。
4. 教务系统 WebView 导入依赖 App-Plus/plus API，建议用 App 真机或模拟器测试；H5 环境更适合测试 Excel/HTML 导入和页面交互。

## 首次使用

1. 打开应用后，点击底部“导入”。
2. 选择一种导入方式：
   - 教务系统导入：登录教务系统后进入个人课表页，点击悬浮的“提取课表”按钮。
   - Excel 导入：选择 `.xlsx` 文件。
   - HTML 导入：粘贴包含课表 `<table>` 的 HTML。
3. 预览课程后点击“确认保存”。
4. 在“更多 -> 日期校准”中设置学期开始日期和当前日期。
5. 在“更多 -> 上课时间设置”中调整每节课时间。

## Excel 导入格式

推荐表格格式：

- 第一行：周一、周二、周三、周四、周五、周六、周日
- 第一列：节次，例如 `1`、`2`、`3`
- 单元格内容：`课程@教师@教室@周次@节次`

示例：

```text
高等数学@张老师@A101@1-16周@1-2节
大学英语@李老师@B203@1-16周(单)@3-4节
数据结构@王老师@C301@2-14周(双)@5-6节
```

## 如何添加自己的学校

学校列表在 [pages/import/import.vue](pages/import/import.vue) 的 `schools` 数组中维护。

添加学校时，新增一项：

```js
{
	id: 'zhengfang_your_school',
	name: '你的学校（正方教务系统）',
	url: 'https://jw.example.edu.cn/jwglxt'
}
```

字段说明：

- `id`：学校和教务系统类型标识。当前代码通过 `id` 判断解析器。
- `name`：导入页展示给用户看的学校名称。
- `url`：教务系统登录入口。

当前内置判断逻辑在 [pages/import/webview.vue](pages/import/webview.vue)：

```js
if (schoolId.indexOf('qiangzhi') === 0) {
	courses = parseQiangzhiHTML(html)
} else {
	courses = parseZhengfangHTML(html)
}
```

所以：

- 正方教务系统：`id` 建议以 `zhengfang_` 开头。
- 强智教务系统：`id` 必须以 `qiangzhi` 开头，例如 `qiangzhi_your_school`。
- 其它系统：需要新增解析器。

## 如何适配新的教务系统

如果你的学校不是正方或强智系统，需要在 [utils/parse.js](utils/parse.js) 新增解析函数。

### 1. 新增解析函数

解析函数应返回课程数组，每个课程建议使用 `newCourse` 创建：

```js
import { newCourse } from './timetable'

export function parseYourSchoolHTML(html) {
	const courses = []

	// 1. 从 html 中找到课表 table
	// 2. 提取课程名、教师、教室、星期、节次、周次
	// 3. 组装课程

	courses.push(newCourse({
		name: '课程名',
		teacher: '教师',
		room: '教室',
		day: 1,
		startSection: 1,
		endSection: 2,
		weeks: [1, 2, 3, 4],
		source: 'your_school'
	}))

	return courses
}
```

课程字段说明：

| 字段 | 说明 |
| --- | --- |
| `name` | 课程名 |
| `teacher` | 教师 |
| `room` | 教室 |
| `day` | 星期，1-7 对应周一到周日 |
| `startSection` | 开始节次 |
| `endSection` | 结束节次 |
| `weeks` | 上课周次数组，例如 `[1,3,5]` |
| `source` | 来源标识，例如 `manual`、`zhengfang`、`qiangzhi` |

### 2. 接入 WebView 解析判断

在 [pages/import/webview.vue](pages/import/webview.vue) 引入你的解析函数：

```js
import { parseZhengfangHTML, parseQiangzhiHTML, parseYourSchoolHTML } from '@/utils/parse'
```

然后在 `startParse` 中增加判断：

```js
if (schoolId.indexOf('your_school') === 0) {
	courses = parseYourSchoolHTML(html)
} else if (schoolId.indexOf('qiangzhi') === 0) {
	courses = parseQiangzhiHTML(html)
} else {
	courses = parseZhengfangHTML(html)
}
```

### 3. 添加学校配置

回到 [pages/import/import.vue](pages/import/import.vue)，新增学校：

```js
{
	id: 'your_school_demo',
	name: '示例大学（自定义教务系统）',
	url: 'https://jw.example.edu.cn'
}
```

### 4. 测试解析结果

建议先用 HTML 导入测试：

1. 登录教务系统。
2. 打开个人课表页面。
3. 复制课表区域 HTML。
4. 在应用中选择“HTML 导入”并粘贴。
5. 检查预览课程的星期、节次、周次是否正确。

确认 HTML 导入没问题后，再测试 WebView 教务系统导入。

## 打包发布

打包前建议先完成以下准备，避免克隆项目后直接使用默认配置发布。

### 打包前检查清单

1. 修改 [manifest.json](manifest.json) 中的基础信息：
   - `name`：应用名称。
   - `appid`：替换成你自己的 DCloud appid。
   - `description`：应用描述。
   - `versionName`：展示版本号，例如 `1.0.0`。
   - `versionCode`：构建版本号，每次发新版都要递增。
2. 替换图标和启动图：
   - 在 HBuilderX 中打开 `manifest.json` 可视化配置。
   - 重新选择应用图标、启动图。
   - 当前 `manifest.json` 中存在本机绝对路径启动图，克隆后必须替换。
3. 检查学校列表：
   - 修改 [pages/import/import.vue](pages/import/import.vue) 的 `schools`。
   - 删除你不想发布的测试学校。
   - 确认默认选中的学校是你希望展示的第一项。
4. 检查权限：
   - Android 权限在 `manifest.json -> app-plus -> distribute -> android -> permissions`。
   - 如果不需要相机、通讯录、读日志等权限，建议发布前删除，减少审核风险。
5. 真机测试核心流程：
   - 新建/切换课表。
   - 手动添加课程。
   - Excel/HTML 导入。
   - 教务系统导入。
   - 日期校准和上课时间设置。

### HBuilderX 打包 Android App

1. 用 HBuilderX 打开项目根目录。
2. 登录 DCloud 账号。
3. 打开 `manifest.json`，确认 AppID、应用名称、版本号、图标、启动图。
4. 连接 Android 真机，先选择“运行 -> 运行到手机或模拟器 -> 运行到 Android App 基座”做一次完整测试。
5. 测试通过后，选择“发行 -> 原生 App-云打包”。
6. 平台选择 Android。
7. 配置包名，例如 `com.example.curriculum`。
8. 选择证书：
   - 调试或自用可以使用 DCloud 测试证书。
   - 正式上架建议使用自己的 Android keystore。
9. 选择打包类型：
   - APK：适合直接安装和分发。
   - AAB：适合 Google Play 等渠道。
10. 点击“打包”，等待云打包完成。
11. 下载安装包，在真机安装后再次测试导入、日期、课表展示等核心流程。

### HBuilderX 打包 iOS App

1. 准备 Apple Developer 账号。
2. 准备 Bundle ID、证书和描述文件。
3. 在 HBuilderX 打开 `manifest.json`，配置 iOS 包名、图标、启动图。
4. 选择“发行 -> 原生 App-云打包”。
5. 平台选择 iOS。
6. 上传或选择对应证书和 mobileprovision 文件。
7. 开始云打包。
8. 下载产物后使用 TestFlight、Apple Configurator 或企业签方式安装测试。
9. 上架 App Store 前，检查隐私权限说明、网络访问说明和学校登录相关合规描述。

### 打包 H5

H5 适合部署为网页课表工具，但教务系统 WebView 提取依赖 App-Plus，H5 中通常不可用。H5 版本建议主打 Excel/HTML 导入。

使用 HBuilderX：

1. 打开项目。
2. 选择“发行 -> 网站-H5手机版”。
3. 设置网站标题和输出目录。
4. 打包完成后，将输出目录部署到 Nginx、Apache、静态托管平台或学校服务器。

部署时注意：

- 如果部署在子路径，例如 `/curriculum/`，需要根据 uni-app/HBuilderX 的发行配置调整运行基础路径。
- H5 端文件选择能力和 App 端不同，Excel 导入建议在目标浏览器中实测。
- 涉及教务系统登录时，跨域、安全策略和 Cookie 限制可能导致 H5 无法直接提取课表。

### 打包微信小程序

1. 在 `manifest.json -> mp-weixin -> appid` 填写你的小程序 appid。
2. 用 HBuilderX 选择“发行 -> 小程序-微信”。
3. 选择输出目录。
4. 使用微信开发者工具打开输出目录。
5. 在微信开发者工具中预览、真机调试、上传代码。
6. 到微信公众平台提交审核。

小程序注意事项：

- App-Plus WebView/plus API 不可用，教务系统悬浮按钮提取能力不能照搬。
- Excel 文件选择、文件读写、网络请求都要按小程序 API 和权限重新测试。
- 如果只想发布小程序版，建议在 UI 上弱化或隐藏“教务系统导入”，保留 Excel/HTML 或为小程序单独写导入流程。

### 打包其它小程序平台

`manifest.json` 已包含支付宝、百度、抖音等小程序配置入口。流程通常是：

1. 填写对应平台 appid。
2. 在 HBuilderX 选择对应平台发行。
3. 用该平台开发者工具打开输出目录。
4. 真机预览并提交审核。

不同平台的文件选择、WebView、网络域名白名单限制不同，导入功能必须逐个平台测试。

### 命令行打包

当前仓库的 `package.json` 不是标准 uni-app CLI 脚本配置，因此不能直接 `npm run build`。如果你想用命令行打包，可以把 `package.json` 调整为类似：

```json
{
  "name": "curriculum",
  "version": "1.0.0",
  "scripts": {
    "dev:h5": "uni -p h5",
    "build:h5": "uni build -p h5",
    "build:mp-weixin": "uni build -p mp-weixin",
    "build:app": "uni build -p app"
  },
  "dependencies": {
    "@dcloudio/uni-app": "latest",
    "@dcloudio/vite-plugin-uni": "latest",
    "vue": "latest",
    "xlsx": "^0.18.5"
  },
  "devDependencies": {
    "vite": "latest"
  }
}
```

然后执行：

```bash
npm install
npm run build:h5
```

或按目标平台执行：

```bash
npm run build:mp-weixin
npm run build:app
```

不同 uni-app 版本的 CLI 命令可能略有差异，实际以 DCloud 官方文档和你本地 HBuilderX/CLI 版本为准。如果命令行构建失败，优先使用 HBuilderX 发行，它对 uni-app 项目的兼容性更好。

### 发布前自测清单

发布前建议至少在目标平台完整测试一次：

- 首次打开应用是否能初始化默认上课时间。
- 导入课表后是否能正确显示本周课程。
- 手动添加课程是否能保存，冲突检测是否生效。
- 再次导入时是否提示手动课程会被覆盖。
- 日期校准后，关闭应用隔天打开是否自动递增日期。
- 左右滑动切换周次是否正常。
- 课程详情中的周次、节次、教师、教室是否正确。
- 删除课程、删除课表、重命名课表是否正常。
- App 端教务系统登录、悬浮按钮、课表提取是否正常。
- Android/iOS 安装包图标、启动图、应用名称、版本号是否正确。

## 常见问题

### 教务系统导入按钮没有出现

- 确认当前运行环境是 App-Plus，不是普通 H5。
- 确认已进入个人课表页面。
- 等待页面加载完成后再试。
- 如果学校页面使用 iframe，当前脚本会尝试读取 iframe 中的 table，但跨域或安全策略可能导致失败。

### 解析到了课程但节次或周次不对

- 先用 HTML 导入复制同一页面的课表 HTML 测试。
- 检查 [utils/parse.js](utils/parse.js) 中对应解析函数。
- 周次解析统一在 [utils/weeks.js](utils/weeks.js)，可优先检查这里是否支持学校的周次文本格式。

### 日期一直停留在上次日期

新版日期校准会记录校准锚点并自动随真实日期递增。如果仍异常，可以到“更多 -> 日期校准”中清除校准，然后重新保存当前日期。

### 导入会覆盖手动课程吗

会。导入保存会覆盖当前课表的全部课程。若当前课表存在 `source: 'manual'` 的课程，保存前会弹窗提示。

## 开发建议

- 新增解析器时，先用静态 HTML 样本调试，再接入 WebView。
- 不同学校课表 HTML 差异较大，建议为每个系统单独写解析函数。
- 不要在生产环境把大段解析日志写入 storage，容易拖慢解析并占用本地存储。
- 打包前请替换 appid、图标、启动图、学校列表和默认学校。

## 项目介绍与联系

在校大学生个人制作的课表软件，主要支持教务系统导入课表，但目前支持的学校还比较少，如果有人有需要可联系开发者：（QQ）3574171434。
来联系的人请备注需求来意（也可以通过邮箱：3574171434@qq.com。需要注意的是一定要备注，一定要备注，一定要备注，重要的事情说三遍），否则可能不会通过好友申请
