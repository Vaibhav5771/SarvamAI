import threading
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

import config
from db import init_db
from routes import ask, audio, books, hall, history, kept, listen, narration, notes, reply, talk
from seed import seed_if_empty, seed_library


@asynccontextmanager
async def lifespan(app: FastAPI):
    conn = init_db(config.DATABASE_PATH)
    if config.SEED_ON_BOOT:
        seed_if_empty(conn)
        # Beside the server: a deployment waits only a minute and a half for it to answer.
        threading.Thread(target=seed_library, args=(config.DATABASE_PATH,), daemon=True).start()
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
app.include_router(talk.router)
app.include_router(listen.router)
app.include_router(hall.router)
app.include_router(history.router)
app.include_router(kept.router)
app.include_router(notes.router)
app.include_router(narration.router)
app.include_router(audio.router)


@app.get("/health")
def health():
    return {"ok": True}
