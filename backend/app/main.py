from __future__ import annotations

import json
import os
import sqlite3
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Annotated

import jwt
from fastapi import Depends, FastAPI, Header, HTTPException, Query, status
from fastapi.middleware.cors import CORSMiddleware

from .schemas import LoginRequest, RecommendCreate, RegisterRequest, SubmissionCreate
from .security import create_access_token, decode_access_token, hash_password, verify_password
from .seed import seed_database


DEFAULT_DB_PATH = Path(__file__).resolve().parent.parent / "data" / "campus_food.db"

CATEGORIES = ["校内食堂", "校外正餐", "小吃快餐", "东二门夜市"]


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def parse_tags(value: str) -> list[str]:
    try:
        parsed = json.loads(value)
        return parsed if isinstance(parsed, list) else []
    except (TypeError, json.JSONDecodeError):
        return []


def create_app(db_path: str | Path | None = None) -> FastAPI:
    database_path = Path(db_path or os.getenv("CAMPUS_DB_PATH", DEFAULT_DB_PATH))
    database_path.parent.mkdir(parents=True, exist_ok=True)

    def connect() -> sqlite3.Connection:
        conn = sqlite3.connect(database_path, timeout=10)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON")
        return conn

    def init_database() -> None:
        with connect() as conn:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS users (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    student_id TEXT NOT NULL UNIQUE,
                    nickname TEXT NOT NULL,
                    password_hash TEXT NOT NULL,
                    created_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS shops (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    name TEXT NOT NULL,
                    category TEXT NOT NULL,
                    price_avg REAL,
                    address TEXT NOT NULL,
                    tags TEXT NOT NULL DEFAULT '[]',
                    distance INTEGER NOT NULL,
                    longitude REAL NOT NULL,
                    latitude REAL NOT NULL,
                    description TEXT NOT NULL,
                    cover_tone TEXT NOT NULL DEFAULT 'clay',
                    featured INTEGER NOT NULL DEFAULT 0
                );

                CREATE TABLE IF NOT EXISTS recommendations (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    shop_id INTEGER NOT NULL,
                    user_id INTEGER NOT NULL,
                    reason TEXT NOT NULL CHECK (length(reason) BETWEEN 2 AND 120),
                    created_at TEXT NOT NULL,
                    UNIQUE (user_id, shop_id),
                    FOREIGN KEY (shop_id) REFERENCES shops(id) ON DELETE CASCADE,
                    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
                );

                CREATE TABLE IF NOT EXISTS favorites (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    user_id INTEGER NOT NULL,
                    shop_id INTEGER NOT NULL,
                    created_at TEXT NOT NULL,
                    UNIQUE (user_id, shop_id),
                    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
                    FOREIGN KEY (shop_id) REFERENCES shops(id) ON DELETE CASCADE
                );

                CREATE TABLE IF NOT EXISTS submissions (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    user_id INTEGER NOT NULL,
                    name TEXT NOT NULL,
                    category TEXT NOT NULL,
                    address TEXT NOT NULL,
                    tags TEXT NOT NULL DEFAULT '[]',
                    description TEXT NOT NULL,
                    distance INTEGER NOT NULL DEFAULT 800,
                    status TEXT NOT NULL DEFAULT 'pending',
                    created_at TEXT NOT NULL,
                    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
                );

                CREATE INDEX IF NOT EXISTS idx_shops_category ON shops(category);
                CREATE INDEX IF NOT EXISTS idx_shops_distance ON shops(distance);
                CREATE INDEX IF NOT EXISTS idx_recommend_shop ON recommendations(shop_id);
                CREATE INDEX IF NOT EXISTS idx_favorites_user ON favorites(user_id);
                CREATE INDEX IF NOT EXISTS idx_submissions_user ON submissions(user_id);
                """
            )
            seed_database(conn)

    def fetch_user_by_id(conn: sqlite3.Connection, user_id: int) -> sqlite3.Row | None:
        return conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()

    def optional_user(authorization: str | None) -> sqlite3.Row | None:
        if not authorization:
            return None
        scheme, _, token = authorization.partition(" ")
        if scheme.lower() != "bearer" or not token:
            return None
        try:
            payload = decode_access_token(token)
            user_id = int(payload["sub"])
        except (jwt.PyJWTError, KeyError, TypeError, ValueError):
            return None
        with connect() as conn:
            return fetch_user_by_id(conn, user_id)

    def require_user(authorization: str | None) -> sqlite3.Row:
        user = optional_user(authorization)
        if user is None:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="登录状态已失效，请重新登录",
                headers={"WWW-Authenticate": "Bearer"},
            )
        return user

    def shop_query(
        *,
        user_id: int | None = None,
        category: str | None = None,
        price_min: float | None = None,
        price_max: float | None = None,
        distance_max: int | None = None,
        tag: str | None = None,
        keyword: str | None = None,
        featured: bool | None = None,
        sort: str = "recommended",
    ) -> tuple[str, list]:
        favorite_select = "0 AS is_favorite"
        recommend_select = "0 AS is_recommended"
        params: list = []
        if user_id is not None:
            favorite_select = """
                EXISTS(
                    SELECT 1 FROM favorites uf
                    WHERE uf.shop_id = s.id AND uf.user_id = ?
                ) AS is_favorite
            """
            recommend_select = """
                EXISTS(
                    SELECT 1 FROM recommendations ur
                    WHERE ur.shop_id = s.id AND ur.user_id = ?
                ) AS is_recommended
            """
            params.append(user_id)
            params.append(user_id)

        where: list[str] = []
        if category and category != "全部":
            where.append("s.category = ?")
            params.append(category)
        if price_min is not None:
            where.append("(s.price_avg IS NULL OR s.price_avg >= ?)")
            params.append(price_min)
        if price_max is not None:
            where.append("(s.price_avg IS NULL OR s.price_avg <= ?)")
            params.append(price_max)
        if distance_max is not None:
            where.append("s.distance <= ?")
            params.append(distance_max)
        if tag and tag != "全部":
            where.append("s.tags LIKE ?")
            params.append(f'%"{tag}"%')
        if keyword:
            where.append("(s.name LIKE ? OR s.description LIKE ? OR s.tags LIKE ?)")
            params.extend([f"%{keyword}%", f"%{keyword}%", f"%{keyword}%"])
        if featured is not None:
            where.append("s.featured = ?")
            params.append(1 if featured else 0)

        where_sql = f"WHERE {' AND '.join(where)}" if where else ""
        order_map = {
            "recommended": "featured DESC, recommend_count DESC, distance ASC",
            "popular": "recommend_count DESC, distance ASC",
            "distance": "distance ASC, recommend_count DESC",
            "price_asc": "price_avg ASC, distance ASC",
        }
        order_sql = order_map.get(sort, order_map["recommended"])
        sql = f"""
            SELECT
                s.*,
                COUNT(ur.id) AS recommend_count,
                {favorite_select},
                {recommend_select}
            FROM shops s
            LEFT JOIN recommendations ur ON ur.shop_id = s.id
            {where_sql}
            GROUP BY s.id
            ORDER BY {order_sql}
        """
        return sql, params

    def row_to_shop(row: sqlite3.Row) -> dict:
        item = dict(row)
        item["tags"] = parse_tags(item.get("tags", "[]"))
        item["featured"] = bool(item.get("featured"))
        item["is_favorite"] = bool(item.get("is_favorite", 0))
        item["is_recommended"] = bool(item.get("is_recommended", 0))
        return item

    def ensure_shop(conn: sqlite3.Connection, shop_id: int) -> sqlite3.Row:
        row = conn.execute("SELECT * FROM shops WHERE id = ?", (shop_id,)).fetchone()
        if row is None:
            raise HTTPException(status_code=404, detail="店铺不存在")
        return row

    @asynccontextmanager
    async def lifespan(_: FastAPI):
        init_database()
        yield

    app = FastAPI(
        title="校园觅食 API",
        version="2.0.0",
        description="《移动项目开发》期末作品后端。店铺信息来自公开渠道与用户分享整理。",
        lifespan=lifespan,
    )
    app.add_middleware(
        CORSMiddleware,
        allow_origins=["*"],
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.get("/api/health")
    def health() -> dict:
        return {"status": "ok", "demo_data": True}

    @app.get("/api/home")
    def home(
        authorization: Annotated[str | None, Header()] = None,
    ) -> dict:
        user = optional_user(authorization)
        user_id = user["id"] if user else None
        sql, params = shop_query(user_id=user_id, sort="recommended")
        with connect() as conn:
            rows = conn.execute(sql, params).fetchall()
            category_rows = conn.execute(
                """
                SELECT category, COUNT(*) AS count
                FROM shops
                GROUP BY category
                ORDER BY count DESC, category ASC
                """
            ).fetchall()
        shops = [row_to_shop(row) for row in rows]
        hot = sorted(
            shops,
            key=lambda item: (item["recommend_count"], -item["distance"]),
            reverse=True,
        )[:5]
        recommendations = []
        for item in shops[:3]:
            reasons = []
            if item["price_avg"] is not None:
                reasons.append(f"人均 ¥{item['price_avg']:.0f}")
            reasons.append(f"距校区 {item['distance']} 米")
            if item["tags"]:
                reasons.append(item["tags"][0])
            recommendations.append(
                {**item, "reason": " · ".join(reasons)}
            )
        return {
            "demo_data": True,
            "recommendations": recommendations,
            "hot_shops": hot,
            "categories": [dict(row) for row in category_rows],
        }

    @app.get("/api/shops")
    def list_shops(
        authorization: Annotated[str | None, Header()] = None,
        category: str | None = None,
        price_min: float | None = Query(default=None, ge=0),
        price_max: float | None = Query(default=None, ge=0),
        distance_max: int | None = Query(default=None, ge=0),
        tag: str | None = None,
        keyword: str | None = Query(default=None, max_length=40),
        featured: bool | None = None,
        sort: str = Query(default="recommended", pattern="^(recommended|popular|distance|price_asc)$"),
        page: int = Query(default=1, ge=1),
        page_size: int = Query(default=10, ge=1, le=30),
    ) -> dict:
        if price_min is not None and price_max is not None and price_min > price_max:
            raise HTTPException(status_code=422, detail="最低人均不能高于最高人均")
        user = optional_user(authorization)
        sql, params = shop_query(
            user_id=user["id"] if user else None,
            category=category,
            price_min=price_min,
            price_max=price_max,
            distance_max=distance_max,
            tag=tag,
            keyword=keyword.strip() if keyword else None,
            featured=featured,
            sort=sort,
        )
        with connect() as conn:
            all_rows = conn.execute(sql, params).fetchall()
        total = len(all_rows)
        start = (page - 1) * page_size
        rows = all_rows[start : start + page_size]
        return {
            "items": [row_to_shop(row) for row in rows],
            "total": total,
            "page": page,
            "page_size": page_size,
            "has_more": start + page_size < total,
        }

    @app.get("/api/shops/{shop_id}")
    def shop_detail(
        shop_id: int,
        authorization: Annotated[str | None, Header()] = None,
    ) -> dict:
        user = optional_user(authorization)
        with connect() as conn:
            shop = ensure_shop(conn, shop_id)
            recommend_count = conn.execute(
                "SELECT COUNT(*) AS count FROM recommendations WHERE shop_id = ?",
                (shop_id,),
            ).fetchone()["count"]
            recommends = conn.execute(
                """
                SELECT r.id, r.reason, r.created_at,
                       u.nickname AS user_name
                FROM recommendations r
                JOIN users u ON u.id = r.user_id
                WHERE r.shop_id = ?
                ORDER BY r.created_at DESC
                """,
                (shop_id,),
            ).fetchall()
            is_favorite = False
            is_recommended = False
            if user:
                is_favorite = (
                    conn.execute(
                        "SELECT 1 FROM favorites WHERE user_id = ? AND shop_id = ?",
                        (user["id"], shop_id),
                    ).fetchone()
                    is not None
                )
                is_recommended = (
                    conn.execute(
                        "SELECT 1 FROM recommendations WHERE user_id = ? AND shop_id = ?",
                        (user["id"], shop_id),
                    ).fetchone()
                    is not None
                )
        result = row_to_shop(
            {
                **dict(shop),
                "recommend_count": recommend_count,
                "is_favorite": is_favorite,
                "is_recommended": is_recommended,
            }
        )
        result["recommends"] = [dict(row) for row in recommends]
        return result

    @app.post("/api/auth/register", status_code=201)
    def register(payload: RegisterRequest) -> dict:
        with connect() as conn:
            try:
                cursor = conn.execute(
                    """
                    INSERT INTO users (student_id, nickname, password_hash, created_at)
                    VALUES (?, ?, ?, ?)
                    """,
                    (
                        payload.student_id,
                        payload.nickname,
                        hash_password(payload.password),
                        utc_now(),
                    ),
                )
            except sqlite3.IntegrityError as exc:
                raise HTTPException(status_code=409, detail="该学号已经注册") from exc
            user_id = cursor.lastrowid
        token = create_access_token(user_id, payload.student_id)
        return {
            "access_token": token,
            "token_type": "bearer",
            "user": {
                "id": user_id,
                "student_id": payload.student_id,
                "nickname": payload.nickname,
            },
        }

    @app.post("/api/auth/login")
    def login(payload: LoginRequest) -> dict:
        with connect() as conn:
            user = conn.execute(
                "SELECT * FROM users WHERE student_id = ?",
                (payload.student_id,),
            ).fetchone()
        if user is None or not verify_password(payload.password, user["password_hash"]):
            raise HTTPException(status_code=401, detail="学号或密码错误")
        token = create_access_token(user["id"], user["student_id"])
        return {
            "access_token": token,
            "token_type": "bearer",
            "user": {
                "id": user["id"],
                "student_id": user["student_id"],
                "nickname": user["nickname"],
            },
        }

    @app.get("/api/auth/me")
    def me(authorization: Annotated[str | None, Header()] = None) -> dict:
        user = require_user(authorization)
        return {
            "id": user["id"],
            "student_id": user["student_id"],
            "nickname": user["nickname"],
        }

    @app.get("/api/profile")
    def profile(authorization: Annotated[str | None, Header()] = None) -> dict:
        user = require_user(authorization)
        with connect() as conn:
            favorite_count = conn.execute(
                "SELECT COUNT(*) AS count FROM favorites WHERE user_id = ?",
                (user["id"],),
            ).fetchone()["count"]
            recommend_count = conn.execute(
                "SELECT COUNT(*) AS count FROM recommendations WHERE user_id = ?",
                (user["id"],),
            ).fetchone()["count"]
            latest_recommends = conn.execute(
                """
                SELECT r.id, r.reason, r.created_at,
                       s.id AS shop_id, s.name AS shop_name
                FROM recommendations r
                JOIN shops s ON s.id = r.shop_id
                WHERE r.user_id = ?
                ORDER BY r.created_at DESC
                LIMIT 3
                """,
                (user["id"],),
            ).fetchall()
        return {
            "user": {
                "id": user["id"],
                "student_id": user["student_id"],
                "nickname": user["nickname"],
            },
            "stats": {"favorite_count": favorite_count, "recommend_count": recommend_count},
            "latest_recommends": [dict(row) for row in latest_recommends],
        }

    @app.post("/api/shops/{shop_id}/recommendations", status_code=201)
    def add_recommendation(
        shop_id: int,
        payload: RecommendCreate,
        authorization: Annotated[str | None, Header()] = None,
    ) -> dict:
        user = require_user(authorization)
        with connect() as conn:
            ensure_shop(conn, shop_id)
            try:
                cursor = conn.execute(
                    """
                    INSERT INTO recommendations (shop_id, user_id, reason, created_at)
                    VALUES (?, ?, ?, ?)
                    """,
                    (shop_id, user["id"], payload.reason, utc_now()),
                )
            except sqlite3.IntegrityError as exc:
                raise HTTPException(status_code=409, detail="你已经推荐过这家店") from exc
            recommend_id = cursor.lastrowid
        return {
            "id": recommend_id,
            "shop_id": shop_id,
            "user_name": user["nickname"],
            "reason": payload.reason,
            "created_at": utc_now(),
        }

    @app.delete("/api/shops/{shop_id}/recommendations")
    def remove_recommendation(
        shop_id: int,
        authorization: Annotated[str | None, Header()] = None,
    ) -> dict:
        user = require_user(authorization)
        with connect() as conn:
            ensure_shop(conn, shop_id)
            conn.execute(
                "DELETE FROM recommendations WHERE user_id = ? AND shop_id = ?",
                (user["id"], shop_id),
            )
        return {"shop_id": shop_id, "is_recommended": False}

    @app.get("/api/my-recommendations")
    def my_recommendations(authorization: Annotated[str | None, Header()] = None) -> dict:
        user = require_user(authorization)
        with connect() as conn:
            rows = conn.execute(
                """
                SELECT r.id, r.reason, r.created_at,
                       s.id AS shop_id, s.name AS shop_name
                FROM recommendations r
                JOIN shops s ON s.id = r.shop_id
                WHERE r.user_id = ?
                ORDER BY r.created_at DESC
                """,
                (user["id"],),
            ).fetchall()
        return {"items": [dict(row) for row in rows], "total": len(rows)}

    @app.get("/api/favorites")
    def favorites(authorization: Annotated[str | None, Header()] = None) -> dict:
        user = require_user(authorization)
        with connect() as conn:
            rows = conn.execute(
                """
                SELECT s.*,
                       COUNT(ur.id) AS recommend_count,
                       1 AS is_favorite
                FROM favorites f
                JOIN shops s ON s.id = f.shop_id
                LEFT JOIN recommendations ur ON ur.shop_id = s.id
                WHERE f.user_id = ?
                GROUP BY s.id
                ORDER BY f.created_at DESC
                """,
                (user["id"],),
            ).fetchall()
        return {"items": [row_to_shop(row) for row in rows], "total": len(rows)}

    @app.post("/api/favorites/{shop_id}")
    def add_favorite(
        shop_id: int,
        authorization: Annotated[str | None, Header()] = None,
    ) -> dict:
        user = require_user(authorization)
        with connect() as conn:
            ensure_shop(conn, shop_id)
            conn.execute(
                """
                INSERT OR IGNORE INTO favorites (user_id, shop_id, created_at)
                VALUES (?, ?, ?)
                """,
                (user["id"], shop_id, utc_now()),
            )
        return {"shop_id": shop_id, "is_favorite": True}

    @app.delete("/api/favorites/{shop_id}")
    def remove_favorite(
        shop_id: int,
        authorization: Annotated[str | None, Header()] = None,
    ) -> dict:
        user = require_user(authorization)
        with connect() as conn:
            ensure_shop(conn, shop_id)
            conn.execute(
                "DELETE FROM favorites WHERE user_id = ? AND shop_id = ?",
                (user["id"], shop_id),
            )
        return {"shop_id": shop_id, "is_favorite": False}

    @app.post("/api/submissions", status_code=201)
    def create_submission(
        payload: SubmissionCreate,
        authorization: Annotated[str | None, Header()] = None,
    ) -> dict:
        user = require_user(authorization)
        with connect() as conn:
            cursor = conn.execute(
                """
                INSERT INTO submissions (
                    user_id, name, category, address, tags, description, distance, status, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?)
                """,
                (
                    user["id"],
                    payload.name,
                    payload.category,
                    payload.address,
                    json.dumps(payload.tags, ensure_ascii=False),
                    payload.description,
                    payload.distance,
                    utc_now(),
                ),
            )
            submission_id = cursor.lastrowid
        return {"id": submission_id, "status": "pending", "name": payload.name}

    @app.get("/api/my-submissions")
    def my_submissions(authorization: Annotated[str | None, Header()] = None) -> dict:
        user = require_user(authorization)
        with connect() as conn:
            rows = conn.execute(
                """
                SELECT id, name, category, address, tags, description, distance,
                       status, created_at
                FROM submissions
                WHERE user_id = ?
                ORDER BY created_at DESC
                """,
                (user["id"],),
            ).fetchall()
        items = []
        for row in rows:
            item = dict(row)
            item["tags"] = parse_tags(item["tags"])
            items.append(item)
        return {"items": items, "total": len(items)}

    @app.get("/api/recommend")
    def recommend(
        budget: int = Query(default=30, ge=10, le=100),
        taste: str = Query(default="不限", pattern="^(不限|清淡|微辣|重辣|甜口)$"),
        authorization: Annotated[str | None, Header()] = None,
    ) -> dict:
        user = optional_user(authorization)
        sql, params = shop_query(user_id=user["id"] if user else None, sort="popular")
        with connect() as conn:
            rows = conn.execute(sql, params).fetchall()
        shops = [row_to_shop(row) for row in rows]

        taste_map = {
            "清淡": {"清淡", "不辣", "热汤"},
            "微辣": {"微辣", "酸辣"},
            "重辣": {"重辣", "麻辣", "香辣"},
            "甜口": {"甜", "奶茶", "茶香"},
        }
        keywords = taste_map.get(taste, set())
        scored = []
        for shop in shops:
            price_avg = shop["price_avg"]
            if price_avg is not None:
                price_gap = price_avg - budget
                price_score = max(0, 30 - abs(price_gap) * 2)
            else:
                price_score = 15
            haystack = list(shop["tags"]) + [shop["description"]]
            taste_hit = any(any(k in part for k in keywords) for part in haystack)
            taste_score = 18 if taste_hit else 0
            if taste == "不限":
                taste_score = 8
            score = shop["recommend_count"] * 3 + price_score + taste_score
            score += max(0, (1000 - shop["distance"]) / 100)
            reasons = []
            if price_avg is not None and price_avg <= budget:
                reasons.append(f"人均 ¥{price_avg:.0f}，在预算内")
            if taste_score:
                reasons.append(f"口味匹配「{taste}」")
            if shop["recommend_count"]:
                reasons.append(f"{shop['recommend_count']} 人推荐")
            if shop["distance"] <= 500:
                reasons.append(f"距校区 {shop['distance']} 米")
            scored.append(
                {
                    **shop,
                    "recommend_score": round(score, 1),
                    "reason": "；".join(reasons[:3]) or "按距离与预算推荐",
                }
            )
        scored.sort(key=lambda item: item["recommend_score"], reverse=True)
        return {
            "mode": "rule",
            "budget": budget,
            "taste": taste,
            "items": scored[:3],
        }

    return app


app = create_app()
