from textutil import truncate_at_sentence


def test_short_text_is_untouched():
    assert truncate_at_sentence("Short answer.", 250) == "Short answer."


def test_truncates_at_the_last_sentence_boundary_within_budget():
    text = "First sentence here. Second sentence is also here. Third one runs on past the limit and keeps going and going."
    result = truncate_at_sentence(text, max_chars=55)
    assert result == "First sentence here. Second sentence is also here."
    assert len(result) <= 55


def test_falls_back_to_hard_cut_with_ellipsis_when_no_sentence_boundary():
    text = "A" * 300
    result = truncate_at_sentence(text, max_chars=250)
    assert result.endswith("…")
    assert len(result) <= 251


def test_handles_question_and_exclamation_marks():
    text = "Is this it? Yes it is! But what about this much longer continuation that keeps running on."
    result = truncate_at_sentence(text, max_chars=40)
    assert result == "Is this it? Yes it is!"
