import pytest

from models import Post, User


@pytest.fixture
def published_and_draft_posts(test_session_factory):
    with test_session_factory() as session:
        user = User(
            username="test-user",
            # 这些接口不需要认证，因此不需要真实密码哈希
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
        session.flush()

        published_id = published_post.id
        draft_id = draft_post.id
        session.commit()

    yield published_id, draft_id


def test_list_returns_only_published(
    client,
    published_and_draft_posts,
):
    published_id, draft_id = published_and_draft_posts

    response = client.get("/api/post")

    assert response.status_code == 200

    posts = response.json()
    post_ids = [post["id"] for post in posts]

    assert published_id in post_ids
    assert draft_id not in post_ids

    published_post = next(post for post in posts if post["id"] == published_id)
    assert published_post["title"] == "测试的公开文章"


def test_draft_detail_returns_404(
    client,
    published_and_draft_posts,
):
    published_id, draft_id = published_and_draft_posts

    published_response = client.get(f"/api/post/{published_id}")

    assert published_response.status_code == 200
    assert published_response.json()["id"] == published_id
    assert published_response.json()["title"] == "测试的公开文章"

    draft_response = client.get(f"/api/post/{draft_id}")

    assert draft_response.status_code == 404
    assert draft_response.json() == {"detail": "文章不存在"}
