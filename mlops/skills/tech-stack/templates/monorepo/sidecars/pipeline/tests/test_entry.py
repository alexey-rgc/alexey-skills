from pipeline.__main__ import main


def test_no_stage_is_a_usage_error():
    assert main([]) == 2


def test_a_stage_runs():
    assert main(["load"]) == 0
