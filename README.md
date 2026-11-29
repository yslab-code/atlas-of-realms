# 万国舆图（v5.1.0）

一款离线、横屏的安卓与网页端中文大战略游戏。每回合推进一个季度。人口、粮仓、外交协议、工程与道路共同决定粮食能否抵达缺粮的省区。新手可从「入门推演」开始，在八区两国的《石门粮道》或四道十二季战役挑战中演练分兵、守关、跨海通商与升府过冬。

<p>
  <a href="docs/screenshots/title.jpg"><img src="docs/screenshots/title.jpg" alt="万国舆图首页与原创罗盘山河徽记" width="48%"></a>
  <a href="docs/screenshots/changping-3.jpg"><img src="docs/screenshots/changping-3.jpg" alt="长平前夜的前线军团、驻粮和历史战区" width="48%"></a>
</p>

## 核心体验

- **自由开局与多国定制**：可分别为多个对手独立设定 AI 强度（含随时增删筹码与局内修改），并可预设多组开局外交关系（同盟、通商、和亲或宿敌交战）。
- **七阶城池与九类工程**：从村落、村镇、县城、重镇、府城、都会／都城直至授印名城，每阶各有工程、安稳、民心与事功条件；新增农庄、兵营与行人馆，府城可统筹大区余粮，都会可请迁国都，名城享永久城印特许。
- **深度外交与有预警谋略**：支持和亲、合纵抗强、纳附庸朝贡、和平协商解盟、国书反提补金签约及持续资助；外派使节可执行离间或接壤边城策反（第 2 季末必向守方预警，支持查访反制）。
- **快速征服、深度治国与十二季挑战**：延续 32 区小图快速征服、郡县跨年奏议与本纪、四部历史/架空故事与四道十二季挑战，适配 640×360 / 800×360 横屏交互及离线浏览器试玩。

## 从源码运行

使用 Node.js 24，在游戏仓库根目录执行以下命令。

```sh
npm ci
npm test
npm start
```

浏览器打开终端显示的本机地址。构建 Android 版还需 JDK 17、Android SDK Platform 37.0 及 Build Tools 36.0.0。设置 `ANDROID_HOME` 后运行 `./gradlew :app:assembleDebug`，Windows 使用 `.\gradlew.bat :app:assembleDebug`。调试版有独立的应用 ID 和存档。

## 安装与发布

每次推送主分支时，Actions 运行 TypeScript 检查、规则回归、APK 构建和 Android 13 至 17 模拟器断网续档测试。版本标签指向已通过兼容性检查的主分支提交后，发布任务使用 GitHub 的 `release` 环境生成签名安装包，验证覆盖安装，附上证书摘要、SHA-256 和中文安装说明。打包时会用到四个环境 Secrets。

| 名称 | 内容 |
| --- | --- |
| ATLAS_KEYSTORE_BASE64 | 已备份的固定签名库的 Base64 编码 |
| ATLAS_STORE_PASSWORD | 签名库密码 |
| ATLAS_KEY_ALIAS | 签名密钥别名 |
| ATLAS_KEY_PASSWORD | 签名密钥密码 |

安装和升级步骤见 [中文安装说明](INSTALL.md)。现实海陆与历史疆域的来源、许可和概化方法见 [地图与历史资料](MAP-SOURCES.md)。
