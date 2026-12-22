from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

import config
from db import init_db
from routes import ask, books, history, reply


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db(config.DATABASE_PATH).close()  # ensure schema exists; no shared connection
    yield


app = FastAPI(title="read-more-books api", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[config.WEB_ORIGIN],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],  # must include Authorization — the Bearer token on every call
)

app.include_router(books.router)
app.include_router(ask.router)
app.include_router(reply.router)
app.include_router(history.router)


@app.get("/health")
def health():
    return {"ok": True}
