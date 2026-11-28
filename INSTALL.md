# 安装《万国舆图》

2.0.0 沿用 1.0.0 的包名和签名。已安装正式版的玩家可直接打开新版 APK，选择更新，再从书案继续原有进度。新版内置山水卷首、地图刻绘、十二幅人物立绘、循环配乐《山河入卷》和翻页、用印、四季音效，均可离线使用。

在 Android 10 或更高版本的手机上，从本版本的 GitHub Release 下载 `atlas-of-realms.apk`。同一版本附带 `SHA256SUMS.txt` 和签名证书摘要 `certificate.txt`。

1. 可在 Windows PowerShell 中运行 `Get-FileHash .\atlas-of-realms.apk -Algorithm SHA256`，与校验文件中的字符串逐位比对。已安装 Android Build Tools 的用户还可运行 `apksigner verify --print-certs atlas-of-realms.apk`，核对签名证书的 SHA-256 摘要。
2. 在手机上打开 APK。若 Android 提示授权安装，请只为当前使用的文件管理器或浏览器打开“安装未知应用”。安装后即可关闭该权限。
3. 横屏启动游戏。选择故事、生成随机世界或选择预设地图。所有地图和规则随包安装，断网即可开局。
4. 游戏会在下令和季末保存进度。暂停菜单支持手动保存，标题画面可继续游戏。“曾启用修改器”的标记会随存档保留。

升级时直接用新版本 APK 覆盖安装。卸载游戏或清除其应用数据会删除本地存档。遇到签名不一致提示时，请先核对 APK 来源和证书。
