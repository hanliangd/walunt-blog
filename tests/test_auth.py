import pytest
from models import User, SessionToken
from security import hash_password
from sqlalchemy import select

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
