def test_filesystem_roots(client_auth):
    res = client_auth.get("/api/fs/roots")
    assert res.status_code == 200
    data = res.json()
    assert "roots" in data
    assert len(data["roots"]) >= 1


def test_filesystem_browse(client_auth):
    roots = client_auth.get("/api/fs/roots").json()["roots"]
    res = client_auth.get("/api/fs/browse", params={"path": roots[0]["path"]})
    assert res.status_code == 200
    data = res.json()
    assert "path" in data
    assert "directories" in data
    assert "files" in data
