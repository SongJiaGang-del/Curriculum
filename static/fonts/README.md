# 离线界面字体

`curriculum-sans.woff2` 是 Noto Sans SC 的可变字重子集：字重 400–700，收录 GB2312 全部汉字，外加一批姓名常用字，共 7,720 个字形，约 1.9 MB。随 H5 / App 资源打包，运行时不联网。字库之外的字使用系统字体。

内置字体是因为部分手机的主题字体会改变字宽，导致课表格子里的文字被截断。

来源：`NotoSansSC-VF.ttf`（上游 https://github.com/notofonts/noto-cjk ），SIL Open Font License 1.1，版权 © 2014–2021 Adobe (http://www.adobe.com/), with Reserved Font Name 'Source'。完整许可证见 OFL.txt。

生成：FontTools 4.62.1，先按字符集子集化（去除 hinting，保留 kern、locl、ccmp、tnum、calt），再把 wght 轴限制在 400–700，以 Brotli 压缩为 WOFF2。
