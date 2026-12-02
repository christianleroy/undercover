import runpy


def test_seed_builds_a_fresh_database(tmp_path, monkeypatch, capsys):
    path = tmp_path / "seeded.db"
    path.write_text("stale")
    monkeypatch.setenv("UNDERCOVER_DB", str(path))
    runpy.run_module("backend.seed", run_name="__main__")
    assert capsys.readouterr().out == (
        "Built seeded.db: 25 claims, 50 policies, 49 customers, 3 handlers\n"
    )
