from models import User, Post
from security import hash_password
from models import Conversation, Message
from sqlalchemy import select

ALICE_PASSWORD = "alice123"
BOB_PASSWORD = "bob123"


def test_user_cannot_delete_others_post(client, test_session_factory):
    bob_client = client
    with test_session_factory() as session:
        alice = User(username="alice", password_hash=hash_password(ALICE_PASSWORD))
        bob = User(username="bob", password_hash=hash_password(BOB_PASSWORD))

        session.add_all([alice, bob])
        session.flush()
        alice_id = alice.id

        alice_post = Post(
            users_id=alice_id,
            title="alice的公开文章",
            content="alice的公开内容",
            status="published",
        )
        session.add(alice_post)
        session.flush()
        alice_post_id = alice_post.id
        session.commit()
    login_response = bob_client.post(
        "/api/login", json={"username": "bob", "password": BOB_PASSWORD}
    )
    assert login_response.status_code == 200
    token = bob_client.cookies.get("session_token")
    assert token is not None
    response = bob_client.delete(f"/api/post/{alice_post_id}")
    assert response.status_code == 404
    assert response.json() == {"detail": "文章不存在"}
    with test_session_factory() as session:
        still_exists = session.get(Post, alice_post_id)
        assert still_exists is not None
        assert still_exists.users_id == alice_id
    foreign_response = bob_client.delete(f"/api/post/{alice_post_id}")
    assert foreign_response.status_code == 404
    missing_response = bob_client.delete("/api/post/999999999")
    assert missing_response.status_code == 404
    assert foreign_response.json() == missing_response.json()


def test_user_cannot_get_others_conversation(client, test_session_factory):
    with test_session_factory() as session:
        alice = User(username="alice", password_hash=hash_password(ALICE_PASSWORD))
        bob = User(username="bob", password_hash=hash_password(BOB_PASSWORD))

        session.add_all([alice, bob])
        session.flush()
        alice_id = alice.id
        alice_conv = Conversation(user_id=alice_id, title="alice 的会话")
        session.add(alice_conv)
        session.flush()
        session.add_all(
            [
                Message(conversation_id=alice_conv.id, role="user", content="hi"),
                Message(
                    conversation_id=alice_conv.id, role="assistant", content="hello"
                ),
            ]
        )
        alice_conversation_id = alice_conv.id
        session.commit()
    login_response = client.post(
        "/api/login", json={"username": "bob", "password": BOB_PASSWORD}
    )
    assert login_response.status_code == 200
    token = client.cookies.get("session_token")
    assert token is not None
    response = client.get(f"/api/conversations/{alice_conversation_id}/messages")
    assert response.status_code == 404
    assert response.json() == {"detail": "会话不存在"}
    with test_session_factory() as session:
        conversation_exists = session.get(
            Conversation,
            alice_conversation_id,
        )
        messages = session.scalars(
            select(Message).where(Message.conversation_id == alice_conversation_id)
        ).all()
    assert conversation_exists is not None
    assert len(messages) == 2
