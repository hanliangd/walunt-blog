import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from models import Base, Post, User
import main
import dependencies


@pytest.fixture
def test_session_factory(tmp_path, monkeypatch):
    db_file = tmp_path / "test.db"
    test_engine = create_engine(f"sqlite:///{db_file.as_posix()}")
    Base.metadata.create_all(test_engine)
    TestingSession = sessionmaker(bind=test_engine)

    monkeypatch.setattr(main, "SessionLocal", TestingSession)
    monkeypatch.setattr(dependencies, "SessionLocal", TestingSession)

    try:
        yield TestingSession
    finally:
        test_engine.dispose()


@pytest.fixture
def client(test_session_factory):
    with TestClient(main.app) as c:
        yield c
