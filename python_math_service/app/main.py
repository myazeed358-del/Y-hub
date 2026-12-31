import asyncio
import os
from fastapi import FastAPI, HTTPException, Depends
from starlette.concurrency import run_in_threadpool
from python.api.authorization import require_ast_access
from fastapi.middleware.cors import CORSMiddleware
from app.core.schema import PythonMathRequest, PythonMathResponse, PROTOCOL_VERSION
from app.services.solver import MathSolverService
import uvicorn

app = FastAPI(title="Y HUB Python Math Backend", version=PROTOCOL_VERSION)

allowed_origins = [
    origin.strip()
    for origin in os.environ.get(
        "YHUB_BROWSER_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173",
    ).split(",")
    if origin.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type", "Authorization"],
)

solver_service = MathSolverService()

@app.post("/api/v1/math/compute", response_model=PythonMathResponse, dependencies=[Depends(require_ast_access)])
async def compute_math(request: PythonMathRequest):
    if request.protocol_version != PROTOCOL_VERSION:
        raise HTTPException(
            status_code=400, 
            detail=f"Protocol version mismatch. Server requires {PROTOCOL_VERSION}"
        )

    timeout_seconds = max(0.5, min((request.limits.timeout_ms or 5000) / 1000.0, 30.0))
    try:
        response = await asyncio.wait_for(
            run_in_threadpool(solver_service.process, request),
            timeout=timeout_seconds,
        )
    except asyncio.TimeoutError:
        raise HTTPException(
            status_code=504,
            detail="Math computation exceeded the configured timeout limit",
        ) from None

    return response

if __name__ == "__main__":
    uvicorn.run("app.main:app", host="0.0.0.0", port=8000, reload=True)
