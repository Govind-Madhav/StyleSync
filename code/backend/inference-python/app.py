from pathlib import Path
import os

from fastapi import FastAPI, HTTPException, Header
from pydantic import BaseModel
from PIL import Image


class InferRequest(BaseModel):
    jobId: str
    personPath: str
    clothPath: str
    outputPath: str


app = FastAPI(title="StyleSync Inference Service", version="0.1.0")

BACKEND_ROOT = Path(__file__).resolve().parent.parent
UPLOADS_ROOT = (BACKEND_ROOT / "uploads").resolve()
OUTPUT_ROOT = (BACKEND_ROOT / "output").resolve()
INFERENCE_SHARED_SECRET = os.getenv("INFERENCE_SHARED_SECRET", "")


def _must_be_within(base: Path, target: Path) -> Path:
    resolved = target.resolve()
    if not str(resolved).startswith(str(base)):
        raise HTTPException(status_code=400, detail="Path is outside allowed directory")
    return resolved


@app.get("/health")
def health() -> dict:
    return {"status": "ok", "service": "stylesync-inference"}


@app.post("/infer")
def infer(payload: InferRequest, x_inference_secret: str | None = Header(default=None)) -> dict:
    if not INFERENCE_SHARED_SECRET:
        raise HTTPException(status_code=500, detail="INFERENCE_SHARED_SECRET is not configured")

    if x_inference_secret != INFERENCE_SHARED_SECRET:
        raise HTTPException(status_code=401, detail="Unauthorized")

    person_path = _must_be_within(UPLOADS_ROOT, Path(payload.personPath))
    cloth_path = _must_be_within(UPLOADS_ROOT, Path(payload.clothPath))
    output_path = _must_be_within(OUTPUT_ROOT, Path(payload.outputPath))

    if not person_path.exists():
        raise HTTPException(status_code=400, detail=f"personPath not found: {person_path}")
    if not cloth_path.exists():
        raise HTTPException(status_code=400, detail=f"clothPath not found: {cloth_path}")

    output_path.parent.mkdir(parents=True, exist_ok=True)

    try:
        with Image.open(person_path).convert("RGBA") as person:
            with Image.open(cloth_path).convert("RGBA") as cloth:
                person_w, person_h = person.size
                target_w = max(1, int(person_w * 0.7))
                scale_ratio = target_w / max(cloth.width, 1)
                target_h = max(1, int(cloth.height * scale_ratio))

                cloth_resized = cloth.resize((target_w, target_h), Image.Resampling.LANCZOS)

                alpha = cloth_resized.split()[3].point(lambda a: int(a * 0.72))
                cloth_resized.putalpha(alpha)

                offset_x = (person_w - target_w) // 2
                offset_y = max(0, int(person_h * 0.25))

                composed = person.copy()
                composed.alpha_composite(cloth_resized, (offset_x, offset_y))
                composed.convert("RGB").save(output_path, format="PNG")

        return {
            "jobId": payload.jobId,
            "resultPath": str(output_path),
        }
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=500, detail=f"Inference failed: {exc}") from exc
