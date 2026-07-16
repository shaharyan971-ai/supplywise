"""SupplyWise ML Service - FastAPI forecast endpoint."""
from __future__ import annotations

from datetime import datetime, timedelta
from typing import Optional

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel

app = FastAPI(title="SupplyWise ML Service", version="0.1.0")


@app.get("/health")
def health() -> dict[str, str]:
    """Health check endpoint."""
    return {"status": "ok"}


# --- Forecast models ---


class DemandPoint(BaseModel):
    """Single demand point from history."""

    date: str
    salesQuantity: int


class ForecastRequest(BaseModel):
    """Request body for forecast endpoint."""

    skuId: str
    warehouseId: Optional[str] = None
    history: list[DemandPoint]
    horizons: list[int] = [7, 30, 60, 90]
    baseDate: Optional[str] = None


class ForecastItem(BaseModel):
    """Single forecast result."""

    horizon: int
    forecastDate: str
    predictedDemand: float
    lowerBound: float
    upperBound: float
    confidence: float


class ForecastResponse(BaseModel):
    """Response from forecast endpoint."""

    skuId: str
    warehouseId: Optional[str]
    modelType: str
    modelVersion: str
    forecasts: list[ForecastItem]


def _moving_average(values: list[float], window: int = 7) -> float:
    """Simple moving average of last N values."""
    if not values:
        return 0.0
    window = min(window, len(values))
    return sum(values[-window:]) / window


def _forecast_simple(history: list[DemandPoint], horizons: list[int]) -> list[ForecastItem]:
    """
    Simple moving average forecast (7-day window).
    Returns predicted demand for each horizon with approximate bounds.
    """
    if not history:
        return [
            ForecastItem(
                horizon=h,
                forecastDate="",
                predictedDemand=0.0,
                lowerBound=0.0,
                upperBound=0.0,
                confidence=0.0,
            )
            for h in horizons
        ]

    sales = [d.salesQuantity for d in history]
    demand = _moving_average(sales, 7)

    if demand == 0:
        demand = 1.0

    last_date = datetime.fromisoformat(history[-1].date.replace("Z", "+00:00"))
    if last_date.tzinfo is None:
        last_date = last_date.replace(tzinfo=None)

    results: list[ForecastItem] = []
    for h in horizons:
        forecast_date = last_date + timedelta(days=h)
        forecast_date_str = forecast_date.strftime("%Y-%m-%d")
        scale = h / 7.0
        pred = demand * scale
        margin = pred * 0.2
        results.append(
            ForecastItem(
                horizon=h,
                forecastDate=forecast_date_str,
                predictedDemand=round(pred, 2),
                lowerBound=max(0, round(pred - margin, 2)),
                upperBound=round(pred + margin, 2),
                confidence=0.85,
            )
        )
    return results


@app.post("/forecast", response_model=ForecastResponse)
def forecast(request: ForecastRequest) -> ForecastResponse:
    """
    Generate demand forecasts from demand history.
    Uses simple 7-day moving average model.
    """
    if not request.history:
        raise HTTPException(status_code=400, detail="No demand history provided")

    base = request.baseDate or request.history[-1].date
    horizons = request.horizons or [7, 30, 60, 90]

    forecasts = _forecast_simple(request.history, horizons)

    return ForecastResponse(
        skuId=request.skuId,
        warehouseId=request.warehouseId,
        modelType="moving_average",
        modelVersion="1.0",
        forecasts=forecasts,
    )
