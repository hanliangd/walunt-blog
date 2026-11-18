from models import Post, User


def test_get_posts_returns_only_published(client, test_session_factory):
    with test_session_factory() as session:
        user = User(
            username="test-user",
            password_hash="not-used-in-this-test",
        )
        session.add(user)
        session.flush()
        published_post = Post(
            users_id=user.id,
            title="测试的公开文章",
            content="测试的公开内容",
            status="published",
        )
        draft_post = Post(
            users_id=user.id,
            title="测试的草稿文章",
            content="测试的草稿内容",
            status="draft",
        )
        session.add_all([published_post, draft_post])
        session.commit()
    response = client.get("/api/post")
    assert response.status_code == 200

    result = response.json()
    assert len(result) == 1
    assert result[0]["title"] == "测试的公开文章"
