import pytest
import rag


# 假collection
class FakeCollection:
    def query(self, **kwargs):
        return {
            "documents": [["高分文档", "低分文档"]],
            "metadatas": [
                [
                    {"source": "notes/high"},
                    {"source": "notes/low"},
                ]
            ],
            "distances": [[0.5, 1.5]],
        }


# 假client
class FakeChromaClient:
    def get_or_create_collection(self, *args, **kwargs):
        return FakeCollection()


def test_rag_search_filters_below_threshold(monkeypatch):
    monkeypatch.setattr(rag, "client", FakeChromaClient())
    hits = rag.rag_search(
        "测试问题",
        k=2,
        min_cos=0.45,
    )
    assert len(hits) == 1
    assert hits[0]["doc"] == "高分文档"
    assert hits[0]["meta"]["source"] == "notes/high"
    assert hits[0]["cos"] == pytest.approx(0.875)

    assert rag.rag_search("另一个问题", min_cos=0.9) == []
