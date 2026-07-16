"""Tests for ML forecast endpoint."""
import pytest
from fastapi.testclient import TestClient

from main import app

client = TestClient(app)


def test_health() -> None:
    """Health check returns ok."""
    r = client.get("/health")
    assert r.status_code == 200
    assert r.json() == {"status": "ok"}


def test_forecast_empty_history_400() -> None:
    """Forecast with no history returns 400."""
    r = client.post(
        "/forecast",
        json={"skuId": "s1", "history": [], "horizons": [7, 30]},
    )
    assert r.status_code == 400


def test_forecast_basic() -> None:
    """Forecast returns predictions for horizons."""
    history = [
        {"date": "2024-01-01", "salesQuantity": 10},
        {"date": "2024-01-02", "salesQuantity": 12},
        {"date": "2024-01-03", "salesQuantity": 8},
        {"date": "2024-01-04", "salesQuantity": 14},
        {"date": "2024-01-05", "salesQuantity": 11},
        {"date": "2024-01-06", "salesQuantity": 9},
        {"date": "2024-01-07", "salesQuantity": 13},
    ]
    r = client.post(
        "/forecast",
        json={
            "skuId": "s1",
            "warehouseId": None,
            "history": history,
            "horizons": [7, 30],
        },
    )
    assert r.status_code == 200
    data = r.json()
    assert data["skuId"] == "s1"
    assert data["modelType"] == "moving_average"
    assert len(data["forecasts"]) == 2
    for f in data["forecasts"]:
        assert "horizon" in f
        assert "forecastDate" in f
        assert "predictedDemand" in f
        assert "lowerBound" in f
        assert "upperBound" in f
        assert "confidence" in f
        assert f["predictedDemand"] >= 0
        assert f["lowerBound"] <= f["predictedDemand"] <= f["upperBound"]
