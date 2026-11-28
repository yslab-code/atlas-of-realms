# 万国舆图

一款离线、横屏的安卓中文大战略游戏。每回合推进一个季度。人口、粮仓、外交协议与道路共同决定粮食能否抵达缺粮的省区。新手可从「入门推演」开始，在八区两国的石门粮道尝试通商或夺关。

<p>
  <a href="docs/screenshots/title.jpg"><img src="docs/screenshots/title.jpg" alt="万国舆图首页与原创罗盘山河徽记" width="48%"></a>
  <a href="docs/screenshots/hanzhong.jpg"><img src="docs/screenshots/hanzhong.jpg" alt="鼎足山河第二季的蜀汉舆图与汉中粮情" width="48%"></a>
</p>

2.0 以山水卷首展开书案，随地图缩放呈现地貌与城港细节。在学府点选人才，可查看立绘和任命预览。原创配乐《山河入卷》随首次交互起奏，书案与暂停菜单可分别调整音乐和音效。[人物名册与任命](docs/screenshots/counsellor.jpg)

## 开始游戏

打开故事模式可以选择《九川春秋》《长平前夜》《鼎足山河》《渡海之约》。原版世界保留对应开局，平行改编会按所选地图重设角色和地标。在「任务」里可点选地名，查看本章期限与目标进度。

自由模式支持六类预设底图及随机大陆、群岛。选择种子、国家数量和陆海比例后可预览地图，点选地区或从列表选择国家。标准局为 320 区、24 国，最大支持 480 区、32 国。商贸、统一、限时国力及沙盒均可在开局选择。

在「政务」赈济、调整预算和修建公共工程，在「外交」签约或建立贸易，在「军务」征兵和设置军团目的地，在「学府」研究技术并培养人才。两种模式均可在开局与暂停菜单调整己方库存。游戏轮换保存最近两份进度。

## 从源码运行

使用 Node.js 24，在游戏仓库根目录执行以下命令。

```sh
npm ci
npm test
npm start
```

浏览器打开终端显示的本机地址。构建 Android 版还需 JDK 17、Android SDK Platform 37.0 及 Build Tools 36.0.0。设置 `ANDROID_HOME` 后运行 `./gradlew :app:assembleDebug`，Windows 使用 `.\gradlew.bat :app:assembleDebug`。调试版有独立的应用 ID 和存档。

## 安装与发布

每次推送主分支时，Actions 运行 TypeScript 检查、规则回归、APK 构建和 Android 13、14、15、16、17 模拟器断网续档测试。版本标签指向已通过兼容性检查的主分支提交后，发布任务使用 GitHub 的 `release` 环境生成签名安装包，验证覆盖安装，附上证书摘要、SHA-256 和中文安装说明。打包时会用到四个环境 Secrets。

| 名称 | 内容 |
| --- | --- |
| ATLAS_KEYSTORE_BASE64 | 已备份的固定签名库的 Base64 编码 |
| ATLAS_STORE_PASSWORD | 签名库密码 |
| ATLAS_KEY_ALIAS | 签名密钥别名 |
| ATLAS_KEY_PASSWORD | 签名密钥密码 |

安装和升级步骤见 [中文安装说明](INSTALL.md)。现实海陆与历史疆域的来源、许可和概化方法见 [地图与历史资料](MAP-SOURCES.md)。
