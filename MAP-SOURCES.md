# 《万国舆图》地图与历史资料

## 海陆底图

亚洲、欧洲、中国历史地理、全球四套自由模式底图使用 Natural Earth 1∶110,000,000 的陆地面数据。制图者包括 Tom Patterson、Nathaniel Vaughn Kelso 和 Natural Earth 项目贡献者。原始数据为公有领域。游戏分别裁切四个经纬范围，采样为海陆格点，合并小岛、划分战略区并生成港口和航线。游戏里的战略区、势力、地形数值和行政地名服务于玩法。[Natural Earth 土地数据](https://github.com/nvkelso/natural-earth-vector/blob/ca96624a56bd078437bca8184e78163e5039ad19/geojson/ne_110m_land.geojson) · [Natural Earth 使用条款](https://www.naturalearthdata.com/about/terms-of-use/)

现实底图和历史剧本另使用同套 Natural Earth 公有领域河流中心线。地图按视窗和可玩疆域裁切水系，在流经的战略区标注河流，并参考现实海岸安排海港。[Natural Earth 河流数据](https://github.com/nvkelso/natural-earth-vector/blob/ca96624a56bd078437bca8184e78163e5039ad19/geojson/ne_110m_rivers_lake_centerlines.geojson)

## 历史剧本

Cliopatria 数据论文作者为 James S. Bennett、Erin Mutch、Andrew Tollefson、Ed Chalstrey、Majid Benam、Enrico Cioni、Jenny Reddish、Jakob Zsambok、Jill Levine、C. Justin Cook、Pieter Francois、Daniel Hoyer 与 Peter Turchin。[作者与出版信息](https://doi.org/10.1038/s41597-025-04516-9)

《长平前夜》与《鼎足山河》的历史政权范围取自 Seshat Global History Databank 项目 Cliopatria。前者提取公元前 260 年赵、秦、魏、韩、齐、楚、燕七国，后者提取公元 250 年蜀汉、曹魏、孙吴三国。项目按年份选取相交时段，裁切中国战场，栅格化政权范围，概化战略区并匹配城市。边境表达受原始历史资料、战略区尺度与游戏规则影响。[Cliopatria 数据与作者](https://github.com/Seshat-Global-History-Databank/cliopatria/tree/04b4e06bb4cce4f4834a057efbd23d4453619256) · [数据论文](https://doi.org/10.1038/s41597-025-04516-9) · [项目许可](https://github.com/Seshat-Global-History-Databank/cliopatria/blob/04b4e06bb4cce4f4834a057efbd23d4453619256/LICENSE.md) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)

长平剧本的年代、上党争夺与赵军粮道背景参考高平市政府整理的《高平：长平之战》。三国剧本的三方政权和成都、洛阳、建业三座都城参考国立故宫博物院《三国鼎峙图》图说所附三国政权递嬗表。配图和原文版权由原权利人持有。后续军政决策、贸易流量、人口、损益和剧情结局由游戏推演。[高平市政府资料](https://www.sxgp.gov.cn/zjgp/lsrw_426/202405/t20240510_1980763.shtml) · [国立故宫博物院资料](https://www.npm.gov.tw/NewChineseArtDownload.ashx?bid=3956)

### 3.0 的战区画法

历史图分开保存海陆轮廓与政权范围。前者采用 Natural Earth 陆地数据，后者采用上述两个年份的 Cliopatria 切片。在同一格内出现多个政权时，按该格到候选政权都城的加权距离裁决。可玩势力以外的陆地保留浅色底纹，海水沿 Natural Earth 海岸线绘制。[海陆数据](https://github.com/nvkelso/natural-earth-vector/blob/ca96624a56bd078437bca8184e78163e5039ad19/geojson/ne_110m_land.geojson) · [历史政权数据](https://github.com/Seshat-Global-History-Databank/cliopatria/tree/04b4e06bb4cce4f4834a057efbd23d4453619256)

《长平前夜》另以邯郸、上党、晋阳及韩国都城新郑等地为定位依据，对赵、韩的核心战区作了人工调整。全图 84 个战略区中，赵分配 13 区，韩分配 6 区，以便玩家部署军队和调度粮运。这些数字代表剧本分配的操作单元。当年的郡县数和疆域面积须另据史料考证。[长平与上党的战役背景](https://www.sxgp.gov.cn/zjgp/lsrw_426/202405/t20240510_1980763.shtml) · [本作底图处理脚本](tools/prepare-geography.py)

《鼎足山河》用汉中、陈仓、祁山、永安等地名标识战略区。都城和剧本要地优先按近似坐标定位，其余名称就近分配到该势力尚未命名的区域。地图上的地名指示经营与行军的大致方位，区域中心精度限于战略图尺度。蜀吴通好及蜀方驻汉中的史事可参见《三国志·后主传》。[《三国志·后主传》](https://zh.wikisource.org/zh-hans/三國志/卷33) · [本作地名与近似坐标](src/historical-towns.ts)

历史图中的河流线来自 Natural Earth。游戏把相邻战略区之间的同一条河段连起来，按通向海岸或图内出口的路径推定下游。洪峰何时到达下一省、堤防能否拦截，均按游戏的季度规则模拟。[河流中心线数据](https://github.com/nvkelso/natural-earth-vector/blob/ca96624a56bd078437bca8184e78163e5039ad19/geojson/ne_110m_rivers_lake_centerlines.geojson)

## 原创地图

架空东方、平行宇宙、随机世界、《九川春秋》、《渡海之约》及八区教学图使用本作原创数据与程序。随机世界根据种子和陆海比例构造海岸线，然后划区、计算河谷、连接岛屿并分配各国领土。历史原版使用固定疆域；平行改编按所选底图重建架空局势。

仓库中的 `tools/prepare-geography.py` 记录现实海陆与历史疆域的处理步骤。APK 内置转换后的地图，不需联网下载。
