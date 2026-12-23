from ingest.paginate import paginate


def test_single_short_paragraph_is_one_page():
    pages = paginate("Just one short paragraph.", target_chars=1500)
    assert pages == ["Just one short paragraph."]


def test_never_splits_a_paragraph_across_pages():
    para_a = "A" * 1000
    para_b = "B" * 1000
    text = f"{para_a}\n\n{para_b}"

    pages = paginate(text, target_chars=1500)

    assert len(pages) == 2
    assert para_a in pages[0] and para_b not in pages[0]
    assert para_b in pages[1] and para_a not in pages[1]


def test_packs_paragraphs_up_to_the_target():
    paras = ["word" * 50 for _ in range(10)]  # 200 chars each
    text = "\n\n".join(paras)

    pages = paginate(text, target_chars=1500)

    # ~7 paragraphs per page at 200 chars each before crossing 1500
    assert all(len(p) <= 1500 + 200 for p in pages)  # one paragraph of slack
    assert sum(p.count("word" * 50) for p in pages) == 10


def test_blank_lines_and_whitespace_are_ignored():
    text = "Para one.\n\n\n\n   \n\nPara two."
    pages = paginate(text, target_chars=1500)
    assert pages == ["Para one.\n\nPara two."]


def test_empty_text_yields_no_pages():
    assert paginate("", target_chars=1500) == []
