# 万国舆图（v5.2.0）

一款离线、横屏的安卓与网页端中文大战略游戏。每回合推进一个季度。人口、粮仓、外交协议、工程与道路共同决定粮食能否抵达缺粮的省区。新手可从「入门推演」开始，在八区两国的《石门粮道》或四道十二季战役挑战中演练分兵、守关、跨海通商与升府过冬。

<p>
  <a href="docs/screenshots/title.jpg"><img src="docs/screenshots/title.jpg" alt="万国舆图首页与原创罗盘山河徽记" width="48%"></a>
  <a href="docs/screenshots/changping-3.jpg"><img src="docs/screenshots/changping-3.jpg" alt="长平前夜的前线军团、驻粮和历史战区" width="48%"></a>
</p>

## 核心体验

- **自由开局与多国定制**：可分别为多个对手独立设定 AI 强度（含随时增删筹码与局内修改），并可预设多组开局外交关系（同盟、通商、和亲或宿敌交战），且支持推演后「同图换国重开」与逐年「疆域变迁回放」。
- **四类国策、巡按与地方姿态**：实装府兵轮戍、科举取士、保粮底线、羁縻安边四项国策与劝农／官作／备荒地方姿态；增设大区巡按与春考述职，人才带功绩履历、赏赐及在职学舍进修。
- **七阶城池、九类工程与四线启发研究**：从村落至授印名城七级递进，9 类工程各具实绩；科研显式估算剩季并由积粮蓄水、守城、商运触发「实践启发 −4」。
- **围守削城、合围战果与深层外交**：支持边城围守削防（至多 2 层）、散兵复员还乡、两路各 ≥20% 同抵敌城「多路合围 (+12%)」、实时战绩分驱动胜方索赔割城与「陈兵最后通牒」，以及买方贸易限价与待发军令直接「改令」。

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
