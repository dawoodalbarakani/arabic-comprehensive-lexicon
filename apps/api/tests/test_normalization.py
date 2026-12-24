from app.routers.entries import normalize_arabic


def test_normalize_arabic_removes_diacritics_and_tatweel():
    assert normalize_arabic("بَصِيرَة") == "بصيرة"
    assert normalize_arabic("مـعْجَم") == "معجم"
