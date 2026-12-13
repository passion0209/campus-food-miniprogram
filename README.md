# 校园觅食微信小程序

《移动项目开发》期末作品。项目采用“微信原生小程序 + FastAPI + SQLite”实现，包含店铺浏览、搜索筛选、详情查看、地图查看、登录注册、收藏、推荐理由与店铺投稿。前端不包含任何地图密钥、模型密钥或第三方服务密钥，页面数据均由自建后端返回。

> 店铺名称、坐标、价格和介绍均为课程演示数据，不代表真实商户；推荐与投稿由用户在小程序内提交后产生。

## 功能清单

- 首页：今日推荐、分类入口、热门店铺、搜索与“帮你挑一餐”规则推荐。
- 找店：关键词搜索、分类、价格区间、距离、排序、分页和空状态。
- 详情：店铺信息、推荐理由列表、收藏、写推荐、复制地址和打开地图。
- 地图：演示坐标标记、附近店铺列表、选中店铺、查看详情和导航入口。
- 账号：学号注册、密码登录、JWT 身份校验和本地登录态。
- 个人中心：收藏数与推荐数统计、最近推荐、收藏与投稿入口、退出登录。
- 收藏：收藏列表、取消收藏和详情跳转。
- 投稿：登录后提交新店铺，进入待审核状态，并在“我的投稿”查看进度。
- 规则推荐：按预算、口味、推荐人数和距离计算前三名，不调用大模型。

## 技术栈

| 层级 | 技术 |
| --- | --- |
| 小程序 | 微信原生 WXML / WXSS / JavaScript |
| 后端 | Python 3.12、FastAPI、Uvicorn |
| 数据库 | SQLite |
| 鉴权 | PBKDF2-SHA256 密码哈希、JWT Bearer Token |
| 测试 | pytest、FastAPI TestClient |
| 部署 | Docker 或直接运行 Uvicorn |

## 目录结构

```text
campus-food-miniprogram/
├─ backend/
│  ├─ app/
│  │  ├─ main.py          # FastAPI 应用、路由和数据库访问
│  │  ├─ schemas.py       # Pydantic 输入校验
│  │  ├─ security.py      # 密码哈希与 JWT
│  │  └─ seed.py          # 课程演示数据和演示账号
│  ├─ tests/test_api.py   # 后端接口测试
│  ├─ Dockerfile
│  └─ requirements*.txt
├─ miniprogram/
│  ├─ pages/              # 9 个业务页面
│  ├─ components/         # 统一店铺卡片
│  ├─ utils/              # 请求、登录态、格式化
│  └─ assets/             # tabBar 图标和地图标记
├─ docs/
│  ├─ 开发文档.md
│  ├─ 测试记录.md
│  ├─ API.md
│  ├─ 答辩速记.md
│  └─ AI协作记录.md
├─ .env.example
└─ README.md
```

## 本地启动后端

在 `backend` 目录执行：

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements-dev.txt
$env:CAMPUS_JWT_SECRET = "请替换为至少32字节的随机字符串"
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

启动后可访问：

- 健康检查：<http://127.0.0.1:8000/api/health>
- Swagger 接口文档：<http://127.0.0.1:8000/docs>

首次启动会自动创建 `backend/data/campus_food.db`，并写入 32 条课程演示店铺、4 个演示用户；初始不预置推荐、收藏或投稿，这些数据由用户在小程序内提交后产生。

演示账号：

```text
学号：20240001
密码：123456
```

## 导入小程序

1. 打开微信开发者工具，导入 `miniprogram` 目录。
2. 项目已配置真实小程序 AppID（见 `project.config.json`）；本地调试可保持 `urlCheck: false`，预览、真机或上传前确认工具登录账号与小程序主体一致。
3. `miniprogram/utils/config.js` 默认请求 `http://127.0.0.1:8000`。
4. 微信开发者工具本地联调时，在“详情 -> 本地设置”勾选“不校验合法域名、web-view（业务域名）、TLS 版本以及 HTTPS 证书”。该选项只用于开发。
5. 真机调试时，将 `BASE_URL` 改为电脑局域网地址，例如 `http://192.168.1.20:8000`，并确认手机与电脑在同一网络。
6. 正式部署必须使用 HTTPS，并在微信公众平台配置 request 合法域名。前端只保存 API 地址，不保存任何服务端密钥。

如需通过命令行执行预览，还需在“设置 -> 安全设置”中开启服务端口。当前开发会话因工具限制未完成该步骤。

## 运行测试

```powershell
cd backend
python -m pytest -q
```

如果 Windows 用户临时目录受限，可把测试临时目录放到工作区：

```powershell
python -m pytest -q --basetemp=..\work\pytest-temp
```

当前已完成的结果：

- 后端自动测试：`11 passed`。
- 小程序静态校验：15 个 JS 文件语法检查通过，9 个页面四件套、组件事件、依赖引用、样式括号和图片资源核对一致。
- 真实 HTTP 联调：健康检查、首页、列表、详情、登录、收藏、推荐、投稿均通过。
- 微信开发者工具：首页已在模拟器编译渲染确认；其余页面建议在开发者工具中逐页预览截图，真机预览需配置真实 AppID 与局域网地址。

测试详情见 [docs/测试记录.md](docs/测试记录.md)。

## Docker 部署

在 `backend` 目录执行：

```powershell
docker build -t campus-food-api .
docker run --rm -p 8000:8000 `
  -e CAMPUS_JWT_SECRET="请替换为至少32字节的随机字符串" `
  -v "${PWD}/data:/data" `
  campus-food-api
```

容器内数据库默认写入 `/data/campus_food.db`。挂载数据目录可以避免容器重建后丢失用户、推荐、收藏和投稿数据。

## 提交前事项

1. 在微信开发者工具中完成 9 个页面的预览和至少一轮真机操作。
2. 根据实际环境修改 `BASE_URL`，不要在正式环境中继续使用 `127.0.0.1`。
3. 设置独立且足够长的 `CAMPUS_JWT_SECRET`，不要使用示例值。
4. 将开发文档导出为学校要求的 PDF 或 Word 格式。
5. 按课程要求将压缩包命名为“班级-学号-姓名.zip”，提交前替换文档封面中的待填写信息。

更完整的部署、数据库、接口和设计说明见 [docs/开发文档.md](docs/开发文档.md)。
