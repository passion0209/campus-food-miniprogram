from __future__ import annotations

import sqlite3

import pytest
from fastapi.testclient import TestClient

from app.main import create_app


@pytest.fixture()
def client(tmp_path):
    app = create_app(tmp_path / "test.db")
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture()
def auth_headers(client):
    response = client.post(
        "/api/auth/login",
        json={"student_id": "20240001", "password": "123456"},
    )
    assert response.status_code == 200
    token = response.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_health_and_home(client):
    assert client.get("/api/health").json()["status"] == "ok"
    response = client.get("/api/home")
    assert response.status_code == 200
    body = response.json()
    assert body["demo_data"] is True
    assert len(body["hot_shops"]) == 5
    assert len(body["recommendations"]) == 3
    assert body["categories"]
    assert any(cat["category"] == "东二门夜市" for cat in body["categories"])


def test_shop_filter_search_and_sort(client):
    response = client.get("/api/shops", params={"category": "校内食堂", "sort": "price_asc"})
    assert response.status_code == 200
    body = response.json()
    assert body["total"] >= 1
    assert all(item["category"] == "校内食堂" for item in body["items"])

    search = client.get("/api/shops", params={"keyword": "抓饭"}).json()
    assert search["total"] >= 1
    assert any("抓饭" in item["name"] for item in search["items"])

    filtered = client.get(
        "/api/shops",
        params={"price_min": 14, "price_max": 16, "distance_max": 500},
    ).json()
    assert all(item["price_avg"] is None or 14 <= item["price_avg"] <= 16 for item in filtered["items"])
    assert all(item["distance"] <= 500 for item in filtered["items"])


def test_shop_detail_has_stats_and_recommends(client):
    response = client.get("/api/shops/1")
    assert response.status_code == 200
    body = response.json()
    assert body["name"]
    assert "recommend_count" in body
    assert body["recommend_count"] == 0
    assert body["recommends"] == []
    assert client.get("/api/shops/9999").status_code == 404


def test_login_validation_and_register(client):
    failed = client.post(
        "/api/auth/login",
        json={"student_id": "20240001", "password": "wrong123"},
    )
    assert failed.status_code == 401

    created = client.post(
        "/api/auth/register",
        json={"student_id": "20249999", "nickname": "测试同学", "password": "abc12345"},
    )
    assert created.status_code == 201
    token = created.json()["access_token"]
    me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200
    assert me.json()["nickname"] == "测试同学"

    duplicate = client.post(
        "/api/auth/register",
        json={"student_id": "20249999", "nickname": "测试同学", "password": "abc12345"},
    )
    assert duplicate.status_code == 409


def test_protected_routes_require_login(client):
    assert client.get("/api/favorites").status_code == 401
    assert client.get("/api/my-recommendations").status_code == 401
    invalid = client.get("/api/favorites", headers={"Authorization": "Bearer invalid"})
    assert invalid.status_code == 401


def test_favorite_flow_is_idempotent(client, auth_headers):
    first = client.post("/api/favorites/2", headers=auth_headers)
    second = client.post("/api/favorites/2", headers=auth_headers)
    assert first.status_code == 200
    assert second.status_code == 200

    favorites = client.get("/api/favorites", headers=auth_headers).json()
    assert sum(item["id"] == 2 for item in favorites["items"]) == 1

    removed = client.delete("/api/favorites/2", headers=auth_headers)
    removed_again = client.delete("/api/favorites/2", headers=auth_headers)
    assert removed.json()["is_favorite"] is False
    assert removed_again.status_code == 200


def test_recommendation_validation_duplicate_and_delete(client):
    registered = client.post(
        "/api/auth/register",
        json={"student_id": "20249998", "nickname": "推荐测试", "password": "abc12345"},
    )
    assert registered.status_code == 201
    auth_headers = {
        "Authorization": f"Bearer {registered.json()['access_token']}"
    }

    empty = client.post(
        "/api/shops/3/recommendations",
        json={"reason": " "},
        headers=auth_headers,
    )
    assert empty.status_code == 422

    payload = {"reason": "自选菜很实惠，番茄炒蛋好吃。"}
    created = client.post("/api/shops/3/recommendations", json=payload, headers=auth_headers)
    assert created.status_code == 201
    recommend_id = created.json()["id"]

    duplicate = client.post("/api/shops/3/recommendations", json=payload, headers=auth_headers)
    assert duplicate.status_code == 409

    mine = client.get("/api/my-recommendations", headers=auth_headers).json()
    assert any(item["id"] == recommend_id for item in mine["items"])

    deleted = client.delete("/api/shops/3/recommendations", headers=auth_headers)
    assert deleted.status_code == 200
    mine_after = client.get("/api/my-recommendations", headers=auth_headers).json()
    assert all(item["id"] != recommend_id for item in mine_after["items"])


def test_submission_is_pending_and_listed(client, auth_headers):
    created = client.post(
        "/api/submissions",
        json={
            "name": "校门口新开的卤味摊",
            "category": "小吃快餐",
            "address": "东二门沿街",
            "tags": ["卤味"],
            "description": "卤味入味，适合宵夜。",
            "distance": 600,
        },
        headers=auth_headers,
    )
    assert created.status_code == 201
    assert created.json()["status"] == "pending"

    mine = client.get("/api/my-submissions", headers=auth_headers).json()
    assert mine["total"] == 1
    assert mine["items"][0]["name"] == "校门口新开的卤味摊"


def test_recommendation_fallback_rules(client):
    response = client.get("/api/recommend", params={"budget": 20, "taste": "清淡"})
    assert response.status_code == 200
    body = response.json()
    assert body["mode"] == "rule"
    assert len(body["items"]) == 3
    assert all("reason" in item for item in body["items"])


def test_search_matches_tags(client):
    result = client.get("/api/shops", params={"keyword": "奶茶"}).json()
    names = [item["name"] for item in result["items"]]
    assert any("茶百道" in name for name in names)


def test_price_filter_keeps_unknown_price(client, tmp_path):
    conn = sqlite3.connect(tmp_path / "test.db")
    conn.execute(
        """
        INSERT INTO shops (name, category, price_avg, address, tags, distance,
                           longitude, latitude, description, cover_tone, featured)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        ("待定价小店", "小吃快餐", None, "测试地址", '["简餐"]', 600,
         120.016, 30.292, "人均暂未公示", "clay", 0),
    )
    conn.commit()
    conn.close()

    result = client.get(
        "/api/shops", params={"price_min": 20, "price_max": 30}
    ).json()
    names = [item["name"] for item in result["items"]]
    assert "待定价小店" in names
