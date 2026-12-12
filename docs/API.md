# 校园觅食 API 说明

## 基本约定

- 本地地址：`http://127.0.0.1:8000`
- 数据格式：`application/json`
- 公开读取接口可以直接访问。
- 需要登录的接口在请求头中携带：

```http
Authorization: Bearer <access_token>
```

- 日期使用 ISO 8601 UTC 字符串。
- 错误响应采用 FastAPI 标准结构：

```json
{
  "detail": "错误说明"
}
```

- 常见状态码：

| 状态码 | 含义 |
| --- | --- |
| 200 | 请求成功 |
| 201 | 创建成功 |
| 401 | 未登录、Token 无效或账号密码错误 |
| 403 | 无权操作他人数据 |
| 404 | 店铺或投稿不存在 |
| 409 | 重复注册、重复推荐 |
| 422 | 参数格式或业务范围校验失败 |

## 健康检查

### `GET /api/health`

响应示例：

```json
{
  "status": "ok",
  "demo_data": true
}
```

## 首页

### `GET /api/home`

返回分类统计、今日推荐和热门店铺。携带有效 Token 时，店铺对象中的 `is_favorite`、`is_recommended` 会反映当前用户的收藏与推荐状态。

响应示例：

```json
{
  "demo_data": true,
  "categories": [
    {"category": "校内食堂", "count": 8}
  ],
  "recommendations": [
    {
      "id": 1,
      "name": "一碗·拌饭（慎园18号楼）",
      "category": "校内食堂",
      "price_avg": 14,
      "distance": 320,
      "tags": ["木桶饭", "韩式拌菜", "现炒配菜", "清淡"],
      "recommend_count": 1,
      "is_favorite": false,
      "is_recommended": false,
      "reason": "人均 ¥14 · 距校区 320 米 · 木桶饭"
    }
  ],
  "hot_shops": []
}
```

## 店铺列表

### `GET /api/shops`

查询参数：

| 参数 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `keyword` | string | 否 | 搜索店名、介绍或标签，最长 40 字符 |
| `category` | string | 否 | 分类，`全部` 表示不筛选 |
| `price_min` | number | 否 | 最低人均，不能小于 0 |
| `price_max` | number | 否 | 最高人均，不能小于 0 |
| `distance_max` | integer | 否 | 最大距离，单位为米 |
| `tag` | string | 否 | 标签筛选 |
| `featured` | boolean | 否 | 是否只看精选 |
| `sort` | string | 否 | `recommended`、`popular`、`distance`、`price_asc` |
| `page` | integer | 否 | 页码，从 1 开始 |
| `page_size` | integer | 否 | 每页 1 到 30 条，默认 10 |

人均价格待定的店铺（`price_avg` 为空）在价格区间筛选中会保留。

响应示例：

```json
{
  "items": [
    {
      "id": 2,
      "name": "新疆抓饭（恕园6号楼民族餐厅）",
      "category": "校内食堂",
      "price_avg": 16,
      "address": "仓前校区恕园6号楼民族风味餐厅",
      "tags": ["牛羊肉", "抓饭", "可加羊腿", "清淡"],
      "distance": 360,
      "description": "黄萝卜、牛羊肉与大米慢火焖制，肉香米润。",
      "recommend_count": 1,
      "is_favorite": false,
      "is_recommended": false
    }
  ],
  "total": 32,
  "page": 1,
  "page_size": 10,
  "has_more": true
}
```

## 店铺详情

### `GET /api/shops/{shop_id}`

返回店铺完整信息、推荐数量、当前用户的收藏与推荐状态，以及该店的推荐理由列表。

响应中字段：

- `recommend_count`：推荐过这家店的人数。
- `is_favorite`：当前登录用户是否已收藏。
- `is_recommended`：当前登录用户是否已推荐。
- `recommends`：按时间倒序排列的推荐理由，包含推荐人昵称与时间。

店铺不存在时返回 404。

响应示例：

```json
{
  "id": 1,
  "name": "一碗·拌饭（慎园18号楼）",
  "category": "校内食堂",
  "price_avg": 14,
  "address": "仓前校区慎园18号楼一楼餐厅",
  "tags": ["木桶饭", "韩式拌菜", "现炒配菜", "清淡"],
  "distance": 320,
  "description": "木桶现蒸米饭，多种现炒配菜与清爽时蔬，四种口味可选。",
  "recommend_count": 1,
  "is_favorite": false,
  "is_recommended": false,
  "recommends": [
    {
      "id": 1,
      "reason": "木桶饭分量足，口味清淡适合日常。",
      "created_at": "2026-12-01T08:00:00+00:00",
      "user_name": "小满"
    }
  ]
}
```

## 注册与登录

### `POST /api/auth/register`

请求：

```json
{
  "student_id": "20240009",
  "nickname": "新同学",
  "password": "abc12345"
}
```

规则：

- `student_id` 为 4 到 20 位字母或数字。
- `nickname` 去除首尾空格后为 2 到 16 个字符。
- `password` 为 6 到 32 位。
- 学号不可重复，重复时返回 409。

成功返回 201、JWT 和用户对象。

### `POST /api/auth/login`

请求：

```json
{
  "student_id": "20240001",
  "password": "123456"
}
```

成功返回：

```json
{
  "access_token": "<jwt>",
  "token_type": "bearer",
  "user": {
    "id": 1,
    "student_id": "20240001",
    "nickname": "小满"
  }
}
```

账号或密码错误返回 401。

### `GET /api/auth/me`

需要登录，返回当前用户信息。

## 个人资料

### `GET /api/profile`

需要登录，返回用户信息、收藏数量、推荐数量和最近三条推荐记录。

```json
{
  "user": {
    "id": 1,
    "student_id": "20240001",
    "nickname": "小满"
  },
  "stats": {
    "favorite_count": 2,
    "recommend_count": 3
  },
  "latest_recommends": [
    {
      "id": 1,
      "reason": "木桶饭分量足，口味清淡。",
      "created_at": "2026-12-01T08:00:00+00:00",
      "shop_id": 1,
      "shop_name": "一碗·拌饭（慎园18号楼）"
    }
  ]
}
```

## 推荐（对店铺）

### `POST /api/shops/{shop_id}/recommendations`

需要登录。为指定店铺提交一条推荐理由。请求：

```json
{
  "reason": "出餐很快，味道也不错，适合工作日午餐。"
}
```

规则：

- `reason` 去除首尾空格后为 2 到 120 个字符。
- 同一用户对同一店铺只能推荐一次，重复推荐返回 409。
- 发布成功后返回 201。

成功返回：

```json
{
  "id": 1,
  "shop_id": 1,
  "user_name": "小满",
  "reason": "出餐很快，味道也不错。",
  "created_at": "2026-12-01T08:00:00+00:00"
}
```

### `DELETE /api/shops/{shop_id}/recommendations`

需要登录。取消当前用户对该店铺的推荐，店铺不存在时返回 404。

```json
{
  "shop_id": 1,
  "is_recommended": false
}
```

### `GET /api/my-recommendations`

需要登录，返回当前用户全部推荐记录，包含店铺编号和店铺名称。

```json
{
  "items": [
    {
      "id": 1,
      "reason": "木桶饭分量足。",
      "created_at": "2026-12-01T08:00:00+00:00",
      "shop_id": 1,
      "shop_name": "一碗·拌饭（慎园18号楼）"
    }
  ],
  "total": 1
}
```

## 收藏

### `GET /api/favorites`

需要登录，返回当前用户收藏的店铺列表，按收藏时间倒序。

### `POST /api/favorites/{shop_id}`

需要登录。收藏操作幂等，重复收藏仍返回：

```json
{
  "shop_id": 2,
  "is_favorite": true
}
```

### `DELETE /api/favorites/{shop_id}`

需要登录。取消收藏同样幂等，店铺不存在时返回 404。

## 店铺投稿

### `POST /api/submissions`

需要登录。提交一家新店铺的信息，默认进入待审核状态（`pending`）。请求：

```json
{
  "name": "示例店铺",
  "category": "小吃快餐",
  "address": "仓前校区周边示例位置",
  "tags": ["小吃", "现做"],
  "description": "同学分享的一家周边小店，待核实信息。",
  "distance": 600
}
```

规则：

- `name` 为 2 到 30 个字符。
- `category` 只能是 `校内食堂`、`校外正餐`、`小吃快餐`、`东二门夜市`。
- `address` 为 2 到 80 个字符，`description` 为 2 到 120 个字符。
- `tags` 去重去空白后最多 5 个。
- `distance` 为 0 到 5000 米，默认 800。

成功返回 201：

```json
{
  "id": 1,
  "status": "pending",
  "name": "示例店铺"
}
```

### `GET /api/my-submissions`

需要登录，返回当前用户提交的店铺列表，包含分类、地址、标签、介绍、距离与审核状态。

```json
{
  "items": [
    {
      "id": 1,
      "name": "示例店铺",
      "category": "小吃快餐",
      "address": "仓前校区周边示例位置",
      "tags": ["小吃", "现做"],
      "description": "同学分享的一家周边小店。",
      "distance": 600,
      "status": "pending",
      "created_at": "2026-12-01T08:00:00+00:00"
    }
  ],
  "total": 1
}
```

## 规则推荐

### `GET /api/recommend`

按预算和口味从店铺库中给出前三名规则推荐，不调用大模型或第三方接口。

查询参数：

| 参数 | 类型 | 默认值 | 范围 |
| --- | --- | --- | --- |
| `budget` | integer | 30 | 10 到 100 |
| `taste` | string | 不限 | `不限`、`清淡`、`微辣`、`重辣`、`甜口` |

响应示例：

```json
{
  "mode": "rule",
  "budget": 20,
  "taste": "清淡",
  "items": [
    {
      "id": 6,
      "name": "轻食·芝士饭专窗（恕园4号餐厅）",
      "recommend_score": 62.7,
      "reason": "人均 ¥15，在预算内；口味匹配「清淡」；距校区 350 米"
    }
  ]
}
```

推荐综合考虑推荐人数、价格与预算的接近程度、口味标签匹配和步行距离，结果附带可解释的中文理由；同条件下结果稳定。
