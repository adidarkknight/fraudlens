from __future__ import annotations

from fastapi import APIRouter, Depends

from app.core.security import enforce_rate_limit
from app.schemas.scans import AssistantAskIn, AssistantAskOut
from app.services.ai_service import ask_fraudlens_chat
from app.services.masking import mask_sensitive_data

router = APIRouter(prefix="/assistant", tags=["Ask FraudLens"], dependencies=[Depends(enforce_rate_limit)])


@router.post("/ask", response_model=AssistantAskOut, summary="Ask FraudLens safety assistant (EN/HI, never asks for OTP/PIN/password)")
async def ask_assistant(payload: AssistantAskIn) -> AssistantAskOut:
    # Mask user question & optional context before calling AI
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
