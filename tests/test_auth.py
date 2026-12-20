import pytest
from models import User, SessionToken
from security import hash_password
from sqlalchemy import select
from datetime import datetime, timedelta
from fastapi.testclient import TestClient
import main

PLAIN_PASSWORD = "hl123qwe"


@pytest.mark.parametrize(
    ("method", "path", "request_kwargs"),
    [
        pytest.param(
            "POST",
            "/api/post",
            {"json": {"title": "测试标题", "content": "测试内容"}},
            id="create-post",
        ),
        pytest.param("DELETE", "/api/post/1", {}, id="delete-post"),
        pytest.param("GET", "/api/me", {}, id="get-me"),
        pytest.param("POST", "/api/conversations", {}, id="create-conversations"),
        pytest.param("GET", "/api/conversations", {}, id="get-conversations"),
        pytest.param(
            "GET", "/api/conversations/1/messages", {}, id="get-conversation-message"
        ),
        pytest.param(
            "POST",
            "/api/chat/stream",
            {
                "json": {
                    "conversation_id": 1,
                    "message": "hello",
                }
            },
            id="chat-stream",
        ),
    ],
)
def test_protected_endpoints_without_token_return_401(
    client, method, path, request_kwargs
):
    response = client.request(method, path, **request_kwargs)
    assert response.status_code == 401
    assert response.json() == {"detail": "未登录"}


def test_login_creates_session_and_sets_cookie(client, test_session_factory):
    with test_session_factory() as session:
        user = User(username="hanliang", password_hash=hash_password(PLAIN_PASSWORD))
        session.add(user)
        session.commit()
        expected_user_id = user.id

    response = client.post(
        "/api/login",
        json={
            "username": "hanliang",
            "password": PLAIN_PASSWORD,
        },
    )
    assert response.status_code == 200
    assert response.json() == {"message": "登录成功", "username": "hanliang"}
    token = client.cookies.get("session_token")
    assert token is not None
    with test_session_factory() as session:
        stored_session = session.get(SessionToken, token)
        assert stored_session is not None
        assert stored_session.user_id == expected_user_id
    cookie_header = response.headers["set-cookie"].lower()
    assert "httponly" in cookie_header
    assert "samesite=lax" in cookie_header


@pytest.mark.parametrize(
    ("attempt_username", "attempt_password"),
    [
        pytest.param("hanliang", "wrong-password", id="wrong-password"),
        pytest.param("missing-user", PLAIN_PASSWORD, id="unknown-user"),
    ],
)
def test_login_rejects_invalid_credentials(
    client, test_session_factory, attempt_username, attempt_password
):
    with test_session_factory() as session:
        user = User(
            username="hanliang",
            password_hash=hash_password(PLAIN_PASSWORD),
        )
        session.add(user)
        session.commit()
        expected_user_id = user.id
    response = client.post(
        "/api/login",
        json={
            "username": attempt_username,
            "password": attempt_password,
        },
    )
    assert response.status_code == 401
    assert response.json() == {"detail": "用户名或密码错误"}
    assert client.cookies.get("session_token") is None

    with test_session_factory() as session:
        sessions = session.scalars(
            select(SessionToken).where(SessionToken.user_id == expected_user_id)
        ).all()

    assert sessions == []


def test_me_returns_current_user_after_login(client, test_session_factory):
    with test_session_factory() as session:
        user = User(username="hanliang", password_hash=hash_password(PLAIN_PASSWORD))
        session.add(user)
        session.commit()
        expected_user_id = user.id
    login_response = client.post(
        "/api/login",
        json={"username": "hanliang", "password": PLAIN_PASSWORD},
    )
    assert login_response.status_code == 200
    assert login_response.json() == {"message": "登录成功", "username": "hanliang"}

    me_response = client.get("/api/me")
    assert me_response.status_code == 200

    data = me_response.json()
    assert data["id"] == expected_user_id
    assert data["username"] == "hanliang"
    assert "password_hash" not in data


def test_logout_deletes_session_and_clears_cookie(client, test_session_factory):
    with test_session_factory() as session:
        user = User(username="hanliang", password_hash=hash_password(PLAIN_PASSWORD))
        session.add(user)
        session.commit()
    login_response = client.post(
        "/api/login",
        json={"username": "hanliang", "password": PLAIN_PASSWORD},
    )
    assert login_response.status_code == 200
    token = client.cookies.get("session_token")
    assert token is not None
    logout_response = client.post("/api/logout")
    assert logout_response.status_code == 200
    assert logout_response.json() == {"message": "已退出登录"}
    set_cookie = logout_response.headers.get("set-cookie", "").lower()
    assert "session_token=" in set_cookie
    assert "max-age=0" in set_cookie
    assert client.cookies.get("session_token") is None
    with test_session_factory() as session:
        assert session.get(SessionToken, token) is None
    me_response = client.get("/api/me")
    assert me_response.status_code == 401


def test_logout_without_cookie_returns_200(client):
    response = client.post("/api/logout")

    assert response.status_code == 200
    assert response.json() == {"message": "已退出登录"}

    set_cookie = response.headers.get("set-cookie", "").lower()

    assert "session_token=" in set_cookie
    assert "max-age=0" in set_cookie
    assert client.cookies.get("session_token") is None


def test_logout_with_invalid_session_clears_cookie(client, test_session_factory):
    with test_session_factory() as session:
        user = User(username="hanliang", password_hash=hash_password(PLAIN_PASSWORD))
        session.add(user)
        session.commit()

    login_response = client.post(
        "/api/login",
        json={"username": "hanliang", "password": PLAIN_PASSWORD},
    )
    assert login_response.status_code == 200
    token = client.cookies.get("session_token")
    assert token is not None

    # 服务端把 session 删掉，但客户端 Cookie 暂时还在：token 此时已无效
    with test_session_factory() as session:
        row = session.get(SessionToken, token)
        assert row is not None
        session.delete(row)
        session.commit()

    response = client.post("/api/logout")
    assert response.status_code == 200
    assert response.json() == {"message": "已退出登录"}

    set_cookie = response.headers.get("set-cookie", "").lower()
    assert "session_token=" in set_cookie
    assert "max-age=0" in set_cookie
    assert client.cookies.get("session_token") is None


def test_logout_with_expired_session_clears_cookie(client, test_session_factory):
    with test_session_factory() as session:
        user = User(username="hanliang", password_hash=hash_password(PLAIN_PASSWORD))
        session.add(user)
        session.commit()
    login_response = client.post(
        "/api/login",
        json={"username": "hanliang", "password": PLAIN_PASSWORD},
    )

    assert login_response.status_code == 200
    token = client.cookies.get("session_token")
    assert token is not None

    # 把 session 改成已过期，但浏览器 Cookie 还在
    with test_session_factory() as session:
        row = session.get(SessionToken, token)
        assert row is not None
        row.expires_at = datetime.now() - timedelta(days=1)
        session.commit()

    response = client.post("/api/logout")
    assert response.status_code == 200
    assert response.json() == {"message": "已退出登录"}

    set_cookie = response.headers.get("set-cookie", "").lower()
    assert "session_token=" in set_cookie
    assert "max-age=0" in set_cookie
    assert client.cookies.get("session_token") is None

    with test_session_factory() as session:
        assert session.get(SessionToken, token) is None


def test_logout_only_deletes_current_session(client, test_session_factory):
    with test_session_factory() as session:
        user = User(username="hanliang", password_hash=hash_password(PLAIN_PASSWORD))
        session.add(user)
        session.commit()
    # 第一次登录，拿到 token1
    first_login = client.post(
        "/api/login",
        json={"username": "hanliang", "password": PLAIN_PASSWORD},
    )
    assert first_login.status_code == 200
    first_token = client.cookies.get("session_token")
    assert first_token is not None

    # 同一用户再登录一次，服务端多一条 session，浏览器 Cookie 被 token2 覆盖
    second_login = client.post(
        "/api/login",
        json={"username": "hanliang", "password": PLAIN_PASSWORD},
    )
    assert second_login.status_code == 200
    second_token = client.cookies.get("session_token")
    assert second_token is not None
    assert second_token != first_token

    logout_response = client.post("/api/logout")
    assert logout_response.status_code == 200
    assert client.cookies.get("session_token") is None

    with test_session_factory() as session:
        # 当前 token 被删
        assert session.get(SessionToken, second_token) is None
        # 另一个会话还在
        assert session.get(SessionToken, first_token) is not None


def test_login_cookie_secure_only_over_https(client, test_session_factory):
    with test_session_factory() as session:
        user = User(username="hanliang", password_hash=hash_password(PLAIN_PASSWORD))
        session.add(user)
        session.commit()

    # HTTP：默认的 client，base_url 是 http://testserver
    http_response = client.post(
        "/api/login",
        json={"username": "hanliang", "password": PLAIN_PASSWORD},
    )
    assert http_response.status_code == 200
    http_cookie = http_response.headers["set-cookie"].lower()
    http_attrs = [p.strip() for p in http_cookie.split(";")]
    assert "httponly" in http_attrs
    assert "secure" not in http_attrs
    assert "samesite=lax" in http_attrs

    # HTTPS：单独建一个 base_url 为 https 的 TestClient，共用同一个临时库
    with TestClient(main.app, base_url="https://testserver") as https_client:
        https_response = https_client.post(
            "/api/login",
            json={"username": "hanliang", "password": PLAIN_PASSWORD},
        )
    assert https_response.status_code == 200
    https_cookie = https_response.headers["set-cookie"].lower()
    https_attrs = [p.strip() for p in https_cookie.split(";")]
    assert "httponly" in https_attrs
    assert "secure" in https_attrs
    assert "samesite=lax" in https_attrs
