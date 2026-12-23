"""Serves cached TTS audio by hash. Behind auth like every other route (only
/health is public) -- an <audio src=...> tag can't attach the Clerk Bearer
token itself, so the frontend fetches this through apiFetch and plays it
from a blob URL instead of pointing <audio> straight at the URL."""

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import FileResponse

from auth import get_current_user_id
from speech import AUDIO_DIR

router = APIRouter(prefix="/audio", tags=["audio"], dependencies=[Depends(get_current_user_id)])


@router.get("/{hash_}")
def get_audio(hash_: str):
    path = AUDIO_DIR / f"{hash_}.wav"
    if not path.exists():
        raise HTTPException(status_code=404, detail="audio not found")
    return FileResponse(path, media_type="audio/wav")
