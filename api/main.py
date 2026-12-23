from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

import config
from db import init_db
from routes import ask, books, history, reply
from seed import seed_if_empty


@asynccontextmanager
async def lifespan(app: FastAPI):
    conn = init_db(config.DATABASE_PATH)
    if config.SEED_ON_BOOT:
        seed_if_empty(conn)
    conn.close()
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
