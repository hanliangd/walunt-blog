from rag_index import split_md
import pytest

PLAIN_TEXT = "这是一段完全没有标题的纯正文文本，长度已经超过二十字了。"
SHORT_TEXT = "太短了"
H1_TEXT = """# 这是一个H1大标题
这是一段足够长的前言内容，用来测试前言切分逻辑，字数必须超过二十个。

## 第一章
这是第一章的正文内容，如果不超过20个字就会被过滤掉。
"""
SECTIONS_TEXT = """## 第二章
这是第二章的正文内容，如果不超过20个字就会被过滤掉。
## 第三章
这是第三章的正文内容，如果不超过20个字就会被过滤掉。
"""
SECTION_BELOW_MIN_TEXT = """## 第一章
一二三四五六七八九十一二三四五六七八九"""
SECTION_AT_MIN_TEXT = """## 第一章
一二三四五六七八九十一二三四五六七八九十"""


@pytest.mark.parametrize(
    ("text", "expect"),
    [
        pytest.param(
            PLAIN_TEXT,
            [("（全文）", "这是一段完全没有标题的纯正文文本，长度已经超过二十字了。")],
            id="plain-text",
        ),
        pytest.param(SHORT_TEXT, [], id="too-short"),
        pytest.param(
            H1_TEXT,
            [
                (
                    "（前言）",
                    "这是一段足够长的前言内容，用来测试前言切分逻辑，字数必须超过二十个。",
                ),
                (
                    "第一章",
                    "第一章\n\n这是第一章的正文内容，如果不超过20个字就会被过滤掉。",
                ),
            ],
            id="intro-and-section",
        ),
        pytest.param(
            SECTIONS_TEXT,
            [
                (
                    "第二章",
                    "第二章\n\n这是第二章的正文内容，如果不超过20个字就会被过滤掉。",
                ),
                (
                    "第三章",
                    "第三章\n\n这是第三章的正文内容，如果不超过20个字就会被过滤掉。",
                ),
            ],
            id="sections-only",
        ),
        pytest.param(
            SECTION_BELOW_MIN_TEXT,
            [],
            id="section-body-19",
        ),
        pytest.param(
            SECTION_AT_MIN_TEXT,
            [
                (
                    "第一章",
                    "第一章\n\n一二三四五六七八九十一二三四五六七八九十",
                )
            ],
            id="section-body-20",
        ),
    ],
)
def test_split_md(text, expect):
    assert split_md(text) == expect
