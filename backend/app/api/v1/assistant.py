from __future__ import annotations

import base64
import uuid
from datetime import datetime
from typing import Annotated, Literal, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Response, UploadFile, status
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.crypto import decrypt_field, encrypt_field
from app.core.database import get_db
from app.core.security import enforce_rate_limit, get_current_user
from app.models.entities import User, VoiceMessage
from app.schemas.scans import AssistantAskIn, AssistantAskOut
from app.services.ai_service import (
    ask_fraudlens_chat,
    synthesize_speech_with_gemini,
    transcribe_audio_with_gemini,
)
from app.services.masking import mask_sensitive_data

router = APIRouter(prefix="/assistant", tags=["Ask FraudLens"], dependencies=[Depends(enforce_rate_limit)])

MAX_AUDIO_BYTES = 4 * 1024 * 1024  # 4 MB cap
ALLOWED_AUDIO_PREFIXES = ("audio/webm", "audio/mp4", "audio/x-m4a", "audio/mpeg", "audio/mp3", "audio/wav", "audio/ogg")


class VoiceMessageOut(BaseModel):
    id: str
    lang: str
    transcript_masked: str
    reply_text: str
    has_user_audio: bool
    has_reply_audio: bool
    audio_reply_error: Optional[str] = None
    ai_used: bool
    created_at: datetime


@router.post("/ask", response_model=AssistantAskOut, summary="Ask FraudLens safety assistant (EN/HI, never asks for OTP/PIN/password)")
async def ask_assistant(payload: AssistantAskIn) -> AssistantAskOut:
    masked_q = mask_sensitive_data(payload.question).masked_text
    masked_ctx = mask_sensitive_data(payload.context_summary).masked_text if payload.context_summary else None

    reply, ai_used, fallback_reason = await ask_fraudlens_chat(
        question=masked_q,
        lang=payload.lang,
        context_summary=masked_ctx,
    )
    note = (
        "FraudLens कभी भी OTP, PIN, CVV या पासवर्ड नहीं माँगता।"
        if payload.lang == "hi"
        else "FraudLens will never ask for your OTP, PIN, CVV, or password."
    )
    return AssistantAskOut(
        reply=reply,
        lang=payload.lang,
        ai_used=ai_used,
        ai_fallback_reason=fallback_reason,
        safety_note=note,
    )


@router.post(
    "/voice-message",
    response_model=VoiceMessageOut,
    status_code=status.HTTP_201_CREATED,
    summary="Upload recorded voice message, transcribe on server via Gemini, reply with text & audio, store encrypted",
)
async def create_voice_message(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
    audio: UploadFile = File(...),
    lang: Literal["en", "hi"] = Form("en"),
) -> VoiceMessageOut:
    raw_mime = (audio.content_type or "audio/webm").split(";")[0].strip().lower()
    if not any(raw_mime.startswith(p) for p in ALLOWED_AUDIO_PREFIXES):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported audio format ({raw_mime}). Record using webm, mp4, wav, ogg, or mp3.",
        )

    audio_bytes = await audio.read()
    if not audio_bytes:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Audio clip is empty.")
    if len(audio_bytes) > MAX_AUDIO_BYTES:
        raise HTTPException(status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, detail="Audio clip exceeds 4 MB limit.")

    # 1. Server-side transcription via Gemini 3.5 Transcribe
    transcript, stt_err = await transcribe_audio_with_gemini(audio_bytes, raw_mime)
    if stt_err or not transcript:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Audio transcription failed ({stt_err or 'unknown_error'}). Please try again or type your question.",
        )

    # 2. Mask sensitive values before saving or sending to chat AI
    masked_transcript = mask_sensitive_data(transcript).masked_text

    # 3. Generate safe reply in matching language (never asks for OTP/PIN/passwords)
    reply_text, ai_used, _reply_err = await ask_fraudlens_chat(
        question=masked_transcript,
        lang=lang,
    )

    # 4. Generate server-side audio reply via Gemini TTS (honestly report error if TTS unavailable)
    reply_audio_bytes, reply_audio_mime, tts_err = await synthesize_speech_with_gemini(reply_text, lang)

    user_audio_b64 = base64.b64encode(audio_bytes).decode("ascii")
    user_audio_enc = encrypt_field(user_audio_b64) or ""
    reply_audio_enc = None
    if reply_audio_bytes:
        reply_audio_enc = encrypt_field(base64.b64encode(reply_audio_bytes).decode("ascii"))

    rec = VoiceMessage(
        id=str(uuid.uuid4()),
        user_id=current_user.id,
        lang=lang,
        user_audio_mime=raw_mime,
        user_audio_encrypted=user_audio_enc,
        transcript_masked=masked_transcript,
        reply_text=reply_text,
        reply_audio_mime=reply_audio_mime if reply_audio_bytes else None,
        reply_audio_encrypted=reply_audio_enc,
        ai_used=ai_used,
    )
    db.add(rec)
    db.commit()
    db.refresh(rec)

    return VoiceMessageOut(
        id=rec.id,
        lang=rec.lang,
        transcript_masked=rec.transcript_masked,
        reply_text=rec.reply_text,
        has_user_audio=True,
        has_reply_audio=bool(rec.reply_audio_encrypted),
        audio_reply_error=tts_err,
        ai_used=rec.ai_used,
        created_at=rec.created_at,
    )


@router.get("/voice-messages", response_model=list[VoiceMessageOut], summary="List current user's encrypted voice messages")
def list_voice_messages(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> list[VoiceMessageOut]:
    rows = (
        db.query(VoiceMessage)
        .filter(VoiceMessage.user_id == current_user.id)
        .order_by(VoiceMessage.created_at.desc())
        .limit(30)
        .all()
    )
    return [
        VoiceMessageOut(
            id=r.id,
            lang=r.lang,
            transcript_masked=r.transcript_masked,
            reply_text=r.reply_text,
            has_user_audio=bool(r.user_audio_encrypted),
            has_reply_audio=bool(r.reply_audio_encrypted),
            ai_used=r.ai_used,
            created_at=r.created_at,
        )
        for r in rows
    ]


@router.get("/voice-messages/{msg_id}/audio/{kind}", summary="Stream decrypted voice message audio (owner only)")
def get_voice_message_audio(
    msg_id: str,
    kind: Literal["user", "reply"],
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> Response:
    rec = (
        db.query(VoiceMessage)
        .filter(VoiceMessage.id == msg_id, VoiceMessage.user_id == current_user.id)
        .first()
    )
    if not rec:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Voice message not found.")
    enc = rec.user_audio_encrypted if kind == "user" else rec.reply_audio_encrypted
    mime = rec.user_audio_mime if kind == "user" else (rec.reply_audio_mime or "audio/wav")
    if not enc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Audio clip unavailable.")
    b64 = decrypt_field(enc)
    raw = base64.b64decode(b64)
    return Response(content=raw, media_type=mime)


@router.delete("/voice-messages/{msg_id}", status_code=status.HTTP_204_NO_CONTENT, summary="Permanently delete a stored voice message (owner only)")
def delete_voice_message(
    msg_id: str,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> None:
    rec = (
        db.query(VoiceMessage)
        .filter(VoiceMessage.id == msg_id, VoiceMessage.user_id == current_user.id)
        .first()
    )
    if not rec:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Voice message not found.")
    db.delete(rec)
    db.commit()
