from my_app.__main__ import main


def test_runs_with_no_arguments():
    assert main([]) == 0


def test_an_unknown_argument_is_a_usage_error():
    assert main(["--nope"]) == 2
