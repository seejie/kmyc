# 数据格式

战史内容放在 `backend/data/campaign.json`。后端只负责读出并校验，前端按同一份结构插值。以后换成数据库时，保持这份结构即可，不用改地图或时间轴组件。

坐标一律是 WGS84 的 `[经度, 纬度]`。日期是 `YYYY-MM-DD`，按天，含首尾。

当前文件是示例。`meta.sample` 为 `true` 时，界面会打上「示例 / 待审」，并要求 `disclaimer` 非空。审定后的数据把 `sample` 改成 `false` 即可去掉这层标记，不必改代码。

## meta

| 字段 | 含义 |
| --- | --- |
| id, title, subtitle | 标识与标题 |
| sample | 是否示例数据 |
| disclaimer | 示例说明。sample 为 true 时必填 |
| start, end | 时间轴起止。阶段必须逐日铺满这段，不能重叠、不能留空 |
| introduction | 侧栏始终显示的背景介绍，字符串数组，一段一项 |
| bbox | `[西, 南, 东, 北]`，开场时镜头对准的范围 |

## places

地名。`rank`：`0` 区域名（缩小才显示），`1` 主要城市，`2` 放大后才显示。

## lines

与日期无关的参考线。

- `parallel38`：三八线，始终以虚线画出
- `armistice`：军事分界线
- `armisticeVisibleFrom`：从这一天起渐显，到 `meta.end` 完全显现

## phases

侧栏叙述。按日期衔接，后一阶段的 `start` 必须是前一阶段 `end` 的次日。

- `kicker`：小标题，如「背景」「战役」「从略」
- `narration`：段落数组
- `marker`：为 true 时在时间轴上画可点击的节点。示例里只有四个：入朝、第一次战役、上甘岭、停战

## keyframes

某一天的态势，用来插值。

- `frontLines`：折线。同一条战线在各帧里用相同的 `id`（示例用 `front`）。点数可以不同，播放时会先重采样再线性过渡，并用 smoothstep Easing
- `units`：部队。相同 `id` 会移动；只在一侧出现的部队会淡入或淡出
- `arrows`：突击箭头，不参与形态插值。`activeFrom` / `activeTo` 是它出现的日期（含两端）。省略时，从所在关键帧那天显示到下一关键帧的前一天。箭头在窗口前 40% 的时间里长出来，并始终有一段沿路径流动的高光
- `note`：给编辑看的说明，可空

两个关键帧之间的每一天都会算出一帧。示例在 1951-07-10 放了一个没有叙事节点的几何锚点，避免战线用两年时间从清川江慢慢爬回三八线。这种锚点写在 `note` 里，`marker` 保持 false。

`side` 只能是 `cpv`（志愿军）、`kpa`（人民军）、`un`（联合国军）。前两者画成红色，后者画成蓝色。

部队可以带建制：

- `echelon`：`camp` 阵营、`army` 军、`division` 师、`brigade` 旅、`regiment` 团、`battalion` 营、`company` 连。不写时前端按军处理。旅和师出现在同一楼层。
- `force`：`cpv` 志愿军、`kpa` 朝鲜人民军、`us` 美军、`uk` 英联邦、`rok` 韩军、`un` 联合国军。可省略。它只决定徽标和详情里的力量名称，不改变红蓝阵营色。`side` 仍决定红或蓝。
- `parentId`：上级单位的 id。上级可以在关键帧里，也可以在 `orders` 里。
- `schematic`：为 true 时，这是一个粗略占位（例如「韩国军」）。地图放大到比它更细的级别后就藏起来，免得和真正的师、团叠在一起。
- `remainder`：为 true 时，下级已经拆出一部分，这个标代表剩下没分开记的部队，放大后仍和子单位一起显示。
- `role`、`sector`：任务和阵地。点单位时出现在侧栏。

后端若写了无法识别的 `echelon` 或 `force`，加载会失败。

前端按地图缩放决定最细可画的楼层：小于 6.7 为阵营，小于 7.35 为军，小于 8.05 为师/旅，小于 8.65 为团，小于 9.25 为营，其余为连。比这个楼层更细的单位不画。某个单位已经有落在该楼层内的子孙时，这个上级不画，除非 `remainder` 为真。`schematic` 为真的占位只在自己的等级或更粗的缩放上出现。阵营层因此只留下 `echelon` 为 `camp` 的符号。算法在 `frontend/src/lib/echelon.ts`。

## orders

只在一段时间里出现的部署，不必写进每个关键帧。

- `presentFrom`、`presentTo`：含首尾。这段之外不画。
- `positions`：`{ date, position }` 列表。日期之间的位置会线性移动；只有一个点就停在那里。
- 其余字段与上面的部队相同。

第一次战役的师、团、营、连放在这里。坐标是地段中心，不是战壕实测。

每条部署必须有 `id`、`name`、`side`、`echelon`、`role`、`sector`、`presentFrom`、`presentTo` 和 `positions`。`positions` 至少一项，每项是 `date` 加 `[经度, 纬度]`。`parentId`、`remainder` 可省略。

`presentFrom` 不能晚于 `presentTo`。`parentId` 若填写，必须等于某一关键帧部队的 `id`，或另一条部署的 `id`。部署的 `id` 不能彼此重复。

第一次战役现有部署的 `presentFrom` / `presentTo` 都是 1950-10-25 到 1950-11-05，每条有两个位置，中间的日子线性移动。

## battles

可点击的区域。

- `area`：多边形环，不必重复起点
- `center`, `zoom`：点击后镜头飞到这里
- `phaseId`：对应阶段。点时间轴上的节点时，会打开同一 `phaseId` 的战役
- `summary`, `narration`：侧栏在选中时替换阶段正文

## 校验

`loader.validate_campaign` 在第一次读文件时执行。下面任何一条失败，后端都会在请求时抛错，而不是带着半套数据启动。

- `meta.start` 早于 `meta.end`；`bbox` 恰好四个数
- `sample` 为真时，`disclaimer` 去空白后至少 4 个字符；`introduction` 不能是空数组
- 至少一个阶段；按日期排序后，第一段从 `meta.start` 开始，最后一段到 `meta.end` 结束；后一段的 `start` 是前一段 `end` 的次日；阶段 `id` 不重复
- 关键帧 `id` 不重复，日期落在起止之内，`phaseId` 必须存在
- 每条战线至少两个点；每支箭头至少两个点；箭头上若写了 `activeFrom` 或 `activeTo`，必须是合法日期
- 战役 `id` 不重复，`phaseId` 必须存在，`start` 不晚于 `end`，`area` 至少三个点
- 三八线和军事分界线至少两个点；`armisticeVisibleFrom` 是合法日期
- 部署的必填项、日期顺序、`id` 不重复，以及 `parentId` 必须指向已有部队或另一条部署，见上面的 orders
- `echelon`、`side`、`force` 若出现，必须是模型里列出的取值

模型允许额外字段。多出来的键会留在 JSON 里，现有界面会忽略不认识的字段。改完文件要重启后端，`load_campaign` 在进程内缓存第一次的结果。
