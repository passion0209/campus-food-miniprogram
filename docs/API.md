# 校园觅食 API 说明

## 基本约定

- 本地地址：`http://127.0.0.1:8000`
- 数据格式：`application/json`
- 默认公开接口可以直接访问。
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
| 404 | 店铺或评价不存在 |
| 409 | 重复注册、重复评价 |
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

返回分类、今日推荐和本周热门店铺。携带有效 Token 时，店铺对象中的 `is_favorite` 会反映当前用户收藏状态。

响应示例：

```json
{
  "demo_data": true,
  "categories": [
    {"category": "正餐", "count": 1}
  ],
  "recommendations": [
    {
      "id": 1,
      "name": "桂香小馆",
      "rating": 4.7,
      "review_count": 3,
      "reason": "4.7 分 · 距校区 420 米 · 家常"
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
| `keyword` | string | 否 | 搜索店铺名称或描述，最长 40 字符 |
| `category` | string | 否 | 分类，`全部` 表示不筛选 |
| `price_min` | number | 否 | 最低人均，不能小于 0 |
| `price_max` | number | 否 | 最高人均，不能小于 0 |
| `distance_max` | integer | 否 | 最大距离，单位为米 |
| `tag` | string | 否 | 标签筛选 |
| `featured` | boolean | 否 | 是否只看精选 |
| `sort` | string | 否 | `recommended`、`rating`、`distance`、`price_asc`、`popular` |
| `page` | integer | 否 | 页码，从 1 开始 |
| `page_size` | integer | 否 | 每页 1 到 30 条，默认 10 |

响应示例：

```json
{
  "items": [
    {
      "id": 2,
      "name": "西街面馆",
      "category": "面食",
      "price_avg": 18,
      "rating": 4.5,
      "review_count": 2,
      "distance": 260,
      "tags": ["现拉", "汤浓", "出餐快"],
      "is_favorite": false
    }
  ],
  "total": 2,
  "page": 1,
  "page_size": 10,
  "has_more": false
}
```

## 店铺详情

### `GET /api/shops/{shop_id}`

返回店铺完整信息、评分分布和评价列表。

响应中新增：

- `rating_distribution`：从 5 星到 1 星的评价数量。
- `reviews`：按时间倒序排列的评价。
- `is_favorite`：当前登录用户是否已收藏。

店铺不存在时返回 404。

### `GET /api/shops/{shop_id}/reviews`

返回指定店铺的评价列表：

```json
{
  "items": [],
  "total": 0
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

需要登录，返回用户信息、收藏数量、评价数量和最近三条评价。

## 收藏

### `GET /api/favorites`

需要登录，返回当前用户收藏的店铺列表。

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

## 评价

### `POST /api/shops/{shop_id}/reviews`

需要登录。请求：

```json
{
  "rating": 5,
  "content": "出餐很快，味道也不错。"
}
```

规则：

- `rating` 只能为 1 到 5。
- `content` 去除首尾空格后为 2 到 120 个字符。
- 同一用户对同一店铺只能发布一条评价，重复发布返回 409。
- 发布成功后返回 201。

### `GET /api/my-reviews`

需要登录，返回当前用户全部评价，包含店铺编号和店铺名称。

### `DELETE /api/reviews/{review_id}`

需要登录。用户只能删除自己的评价，删除他人评价返回 403。

## 规则推荐

### `GET /api/recommend`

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
      "name": "云吞铺",
      "recommend_score": 62.7,
      "reason": "人均 ¥15，在预算内；口味匹配「清淡」；距校区 530 米"
    }
  ]
}
```

推荐过程不访问大模型或外部接口，只使用数据库中的价格、标签、评分、评价数和距离。
