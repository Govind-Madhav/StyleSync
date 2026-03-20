# StyleSync Inference Service (Local)

This is the local Python inference service used by the Node API.

## Setup

```bash
cd code/backend/inference-python
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
```

## Run

```bash
python -m uvicorn app:app --host 0.0.0.0 --port 8000 --reload
```

## Endpoints

- `GET /health`
- `POST /infer`
