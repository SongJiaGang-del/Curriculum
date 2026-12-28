# Curriculum 课表

用 uni-app + Vue 3 写的课程表。从学校教务系统直接读取课表，按周查看，上课前提醒。以 Android App 为主，网页版也能用。

| 课表 | 今日 | 深色模式 |
| --- | --- | --- |
| <img src="docs/week.jpg" width="240" alt="按周显示的课表"> | <img src="docs/today.jpg" width="240" alt="今日页显示正在上的课和教室"> | <img src="docs/dark.jpg" width="240" alt="深色模式下的课表"> |

| 选学校导入 | 更新前核对改动 | 课程详情 |
| --- | --- | --- |
| <img src="docs/import.jpg" width="240" alt="导入课表页，列出支持的学校和其他导入方式"> | <img src="docs/review.jpg" width="240" alt="核对课表页，列出有变化、新增和将删除的课"> | <img src="docs/course.jpg" width="240" alt="课程详情，显示教室、时间、老师和上课周次"> |

截图里的课程是虚构的。

## 功能

- **课表**：左右滑动翻周，今天和当前时间有红色标记；同一时间有多门课时并排显示；可以选择显示其他周的课。
- **今日**：下一节课在哪间教室、还有多久上课，以及今天的全部安排。
- **导入**：正方、强智教务系统，Excel 文件，粘贴网页内容，粘贴同学分享的课表。保存前可以核对，更新课表时先列出改动，手动添加的课会保留。
- **上课提醒**：App 会在系统日历里单独建一个「课表提醒」日历。关闭提醒时整个日历一起删除，不留日程。网页版导出 `.ics` 文件和对应的取消文件。
- **桌面小组件**（Android）：「下一节课」和「今日课程」。
- **深色模式**：跟随系统，也可以固定浅色或深色。
- **备份与分享**：备份成文件，或把课表变成一段文字发给同学。
- 多份课表、自定义上课时间、误删撤销。

数据只保存在本机，不经过任何服务器。

## 下载安装（Android）

到 [Releases](https://github.com/SongJiaGang-del/Curriculum/releases) 下载最新的 `.apk`，在手机上打开安装。

已经装过旧版的，直接覆盖安装，课表会保留。如果提示签名不一致，先不要卸载旧版：卸载会清掉课表，请先在 App 里备份。

### 3.0.1

- 修复从教务系统读取时提示「传输的数据不完整，请重试」。课程名、教室等汉字较多的课表容易遇到，重试也没有用，更新后即可正常读取。

## 运行

需要 HBuilderX 4.25 或更高版本。

```bash
git clone https://github.com/SongJiaGang-del/Curriculum.git
cd Curriculum
npm install
```

用 HBuilderX 打开项目目录，再选择“运行到浏览器”或“运行到手机”。

- 从教务系统读取只能在 App 里用，浏览器不允许网页读取其他网站。
- 提醒、小组件和文件读写在 `uni_modules/kb-native` 里，是 Android 原生代码。标准基座不包含它，要先制作**自定义调试基座**，或直接云打包。改过其中的 `.java`、`.uts` 或 `res` 后需要重新打包。

运行测试（需要 Node.js 22.7 或更高版本）：

```bash
npm test
```

## 学校支持

内置学校在 [parser/schools.js](parser/schools.js)。没有列出的学校，可以在导入页填写教务网址，网址里带 `jwglxt` 的是正方，带 `jsxsd` 的是强智。

添加内置学校：

```js
{ id: 'zhengfang_example', name: '示例大学', system: 'zhengfang', url: 'https://jw.example.edu.cn/jwglxt' }
```

`system` 可以是 `zhengfang`、`qiangzhi` 或 `auto`（按网址和页面判断）。没有实际验证过的学校加上 `untested: true`，列表里会说明。

### 读取过程

1. 用户在 App 内打开学校网站并自己登录，App 不接触账号密码。
2. 点「读取课表」后，[parser/bridge.js](parser/bridge.js) 在当前页面里请求课表数据，并取回页面上的课表表格。姓名、学号等个人信息不会取回。数据通过网页标题分块传回，Chromium 会截断超过 4096 个字符的标题，所以每块按编码后的长度切分；收到残缺的块会自动缩小重取。
3. [parser/index.js](parser/index.js) 解析。系统数据和页面表格不一致时会提示。
4. 没读准的字段会标出来由用户补全，不会猜一个填上。

### 适配新的教务系统

在 `parser/` 新建一个文件，把表格变成课程草稿，然后在 `parser/index.js` 的 `parseHtml` 里调用：

```js
import { makeDrafts } from './fields.js'

const drafts = makeDrafts({
	name: '高等数学',
	teacher: '张老师',
	room: '教学楼 101',
	day: 1,                          // 1-7 对应周一到周日
	sections: [{ start: 1, end: 2 }],
	weekText: '1-16周(单)',
	raw: '单元格原文',
	source: 'your_system'
})
```

`makeDrafts` 会检查字段，缺少或看不懂的写进 `issues`，核对页会要求补全。请把去掉个人信息的课表页面放进 `tests/fixtures`，并在 `tests/parser.test.mjs` 加上期望结果。

## Excel 格式

第一行是星期，第一列是节次，单元格写 `课程@教师@教室@周次@节次`，同一格有多门课时换行：

```text
高等数学@张老师@A101@1-16周@1-2节
大学英语@李老师@B203@1-16周(单)@3-4节
```

周次支持 `1-16周`、`1-16周(单)`、`2-16周(双)`、`1，3，7周` 等写法。

## 目录

```text
pages/                 页面：首页、课程编辑、导入、课表管理、设置
components/kb/         界面组件
styles/                颜色（theme）、图标（icons）、通用样式（base）
parser/                教务系统读取和解析
utils/                 数据、周次与时间、提醒、备份、小组件
uni_modules/kb-native/ Android 原生部分：日历、小组件、文件
tests/                 自动测试
docs/                  README 用的截图
```

## 打包 Android

1. 在 `manifest.json` 换成你自己的 AppID，并更新版本号（`versionName` 和 `versionCode` 都要改，否则覆盖安装后可能仍在用旧脚本）。`package.json` 和 `components/kb/MineView.vue` 里的版本号也一起改。
2. 选择“发行 → 原生 App-云打包”，选 Android，设置包名和证书。覆盖安装旧版时，包名和证书要与旧版一致，否则课表数据不会保留。
3. 也可以用命令行打包，先打开并登录 HBuilderX，再在它的安装目录运行（云端证书对应类型 `3`）：

   ```bash
   cli pack --project <项目绝对路径> --platform android --android.packagename <包名> --android.androidpacktype 3
   ```

4. 安装后在手机上检查：从教务系统导入、开启和关闭提醒、添加小组件、备份和恢复。

用到的权限：联网（打开教务系统）、读写日历（仅在开启提醒时申请）。安装包里还会看到存储、设备信息等权限，它们由 DCloud 的底层框架自动声明，课表的功能没有用到。

iOS 可以打包，但没有上课提醒和小组件的原生实现，也没有测试过。网页版选择“发行 → 网站-H5手机版”。

## 常见问题

**点「读取课表」提示没有找到课表**：先在页面里进入「个人课表」，等课程显示出来再点。

**提示「传输的数据不完整」**：3.0.0 的问题，请更新到 3.0.1 或更高版本。

**周次不对**：点首页左上角的周次，选「去修改」，重新设置本周是第几周。

**重新导入会覆盖手动添加的课吗**：不会。更新前会列出新增、改动和不再出现的课，可以逐条选择。

## 项目介绍与联系

在校大学生个人制作的课表软件，主要支持教务系统导入课表，但目前支持的学校还比较少，如果有人有需要可联系开发者：（QQ）3574171434。
来联系的人请备注需求来意（也可以通过邮箱：3574171434@qq.com。需要注意的是一定要备注，一定要备注，一定要备注，重要的事情说三遍），否则可能不会通过好友申请
