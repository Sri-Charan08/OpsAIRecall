"""Centralized Hindsight Memory Engine integration for OpsRecall.

Uses the official hindsight-client SDK against the configured Hindsight instance
and dedicated memory bank (`opsrecall-engineering` by default).
"""

import logging
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from hindsight_client import Hindsight

from app.config import settings

logger = logging.getLogger("opsrecall.hindsight")


class HindsightService:
    """Wrapper around the official Hindsight Python SDK."""

    def __init__(
        self,
        base_url: Optional[str] = None,
        api_key: Optional[str] = None,
        bank_id: Optional[str] = None,
    ) -> None:
        self.base_url = (base_url if base_url is not None else settings.HINDSIGHT_BASE_URL).strip()
        self.api_key = (api_key if api_key is not None else settings.HINDSIGHT_API_KEY).strip()
        self.bank_id = (bank_id if bank_id is not None else settings.HINDSIGHT_BANK_ID).strip() or "opsrecall-engineering"
        self._client: Optional[Hindsight] = None
        self._bank_initialized: bool = False

    @property
    def is_configured(self) -> bool:
        if not self.base_url:
            return False
        if "vectorize.io" in self.base_url:
            return bool(self.api_key) and self.api_key != "your_hindsight_api_key_here"
        return True

    def get_client(self) -> Hindsight:
        if not self.is_configured:
            raise RuntimeError(
                "Hindsight is not configured. Set HINDSIGHT_BASE_URL and HINDSIGHT_API_KEY in .env."
            )
        if self._client is None:
            api_key = self.api_key if self.api_key and self.api_key != "your_hindsight_api_key_here" else None
            self._client = Hindsight(
                base_url=self.base_url,
                api_key=api_key,
                timeout=60.0,
                max_attempts=3,
            )
        return self._client

    def reset_client(self) -> None:
        self._client = None
        self._bank_initialized = False

    def ensure_bank(self) -> Dict[str, Any]:
        """Ensure the dedicated engineering memory bank exists with proper mission and disposition."""
        if not self.is_configured:
            return {"success": False, "configured": False, "bank_id": self.bank_id, "error": "Hindsight credentials not configured."}
        try:
            client = self.get_client()
            if not self._bank_initialized:
                try:
                    config = client.get_bank_config(bank_id=self.bank_id)
                    self._bank_initialized = True
                    return {"success": True, "configured": True, "bank_id": self.bank_id, "config": config}
                except Exception:
                    profile = client.create_bank(
                        bank_id=self.bank_id,
                        name="OpsRecall Engineering Incident Memory",
                        mission=(
                            "Retain production incident signatures, error patterns, verified root causes, "
                            "confirmed resolution steps, and failed remediation outcomes so engineering teams "
                            "can recall historical solutions accurately without inventing unverified claims."
                        ),
                        disposition_skepticism=4,
                        disposition_literalism=4,
                        disposition_empathy=3,
                        enable_observations=True,
                        observations_mission=(
                            "Synthesize recurring cross-service failure patterns, configuration drift lessons, "
                            "and proven resolution playbooks from verified incident outcomes."
                        ),
                    )
                    self._bank_initialized = True
                    return {
                        "success": True,
                        "configured": True,
                        "bank_id": self.bank_id,
                        "created": True,
                        "name": getattr(profile, "name", self.bank_id),
                    }
            return {"success": True, "configured": True, "bank_id": self.bank_id}
        except Exception as exc:
            logger.warning("Failed to verify/create Hindsight bank %s: %s", self.bank_id, exc)
            return {"success": False, "configured": True, "bank_id": self.bank_id, "error": str(exc)}

    def health_check(self) -> Dict[str, Any]:
        """Validate connectivity to the configured Hindsight instance."""
        if not self.is_configured:
            return {
                "connected": False,
                "configured": False,
                "bank_id": self.bank_id,
                "base_url": self.base_url,
                "message": "Hindsight API key or base URL is not configured.",
            }
        try:
            client = self.get_client()
            version_info = client.get_version()
            bank_res = self.ensure_bank()
            return {
                "connected": bank_res.get("success", False),
                "configured": True,
                "bank_id": self.bank_id,
                "base_url": self.base_url,
                "version": getattr(version_info, "api_version", str(version_info)),
                "message": "Connected to Hindsight Memory Engine." if bank_res.get("success") else bank_res.get("error", "Bank check failed"),
            }
        except Exception as exc:
            logger.error("Hindsight health check error: %s", exc)
            return {
                "connected": False,
                "configured": True,
                "bank_id": self.bank_id,
                "base_url": self.base_url,
                "message": f"Hindsight connection failed: {exc}",
            }

    @staticmethod
    def build_incident_memory_content(
        incident_id: str,
        title: str,
        description: str,
        service: str,
        environment: str,
        error_signature: str,
        error_category: str,
        status: str,
        confirmed_root_cause: str = "",
        resolution_steps: str = "",
        resolution_outcome: str = "pending",
        developer_feedback: str = "",
        timestamp: Optional[str] = None,
    ) -> str:
        """Format structured incident knowledge for Hindsight retention."""
        ts = timestamp or datetime.now(timezone.utc).isoformat()
        outcome_label = resolution_outcome.upper()
        lines = [
            f"INCIDENT_ID: {incident_id}",
            f"TIMESTAMP: {ts}",
            f"STATUS: {status} | RESOLUTION_OUTCOME: {outcome_label}",
            f"SERVICE: {service} | ENVIRONMENT: {environment}",
            f"ERROR_CATEGORY: {error_category} | ERROR_SIGNATURE: {error_signature}",
            f"TITLE: {title}",
            f"DESCRIPTION: {description}",
        ]
        if confirmed_root_cause:
            lines.append(f"CONFIRMED_ROOT_CAUSE: {confirmed_root_cause}")
        else:
            lines.append("CONFIRMED_ROOT_CAUSE: Not yet confirmed (pending investigation).")

        if resolution_steps:
            lines.append(f"RESOLUTION_STEPS ({outcome_label}): {resolution_steps}")
        if developer_feedback:
            lines.append(f"DEVELOPER_FEEDBACK: {developer_feedback}")
        return "\n".join(lines)

    def retain(
        self,
        content: str,
        context: str = "incident_resolution",
        document_id: Optional[str] = None,
        tags: Optional[List[str]] = None,
        metadata: Optional[Dict[str, str]] = None,
        timestamp: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Retain an incident record or engineering lesson in Hindsight."""
        if not self.is_configured:
            return {
                "success": False,
                "configured": False,
                "bank_id": self.bank_id,
                "error": "Hindsight is not configured. Add HINDSIGHT_API_KEY in .env to enable persistent memory.",
            }
        try:
            self.ensure_bank()
            client = self.get_client()
            clean_metadata = {str(k): str(v) for k, v in (metadata or {}).items() if v is not None}
            clean_tags = [str(t) for t in (tags or []) if t]
            res = client.retain(
                bank_id=self.bank_id,
                content=content,
                timestamp=timestamp or datetime.now(timezone.utc).isoformat(),
                context=context,
                document_id=document_id,
                metadata=clean_metadata or None,
                tags=clean_tags or None,
            )
            return {
                "success": bool(getattr(res, "success", True)),
                "configured": True,
                "bank_id": getattr(res, "bank_id", self.bank_id),
                "items_count": getattr(res, "items_count", 1),
                "operation_id": getattr(res, "operation_id", None),
                "document_id": document_id,
            }
        except Exception as exc:
            logger.error("Hindsight retain failed: %s", exc)
            return {
                "success": False,
                "configured": True,
                "bank_id": self.bank_id,
                "error": str(exc),
            }

    def recall(
        self,
        query: str,
        max_tokens: int = 4096,
        budget: str = "mid",
        tags: Optional[List[str]] = None,
    ) -> Dict[str, Any]:
        """Recall relevant historical incident memories from Hindsight."""
        if not self.is_configured:
            return {
                "success": False,
                "configured": False,
                "bank_id": self.bank_id,
                "results": [],
                "error": "Hindsight is not configured. No historical memories retrieved.",
            }
        try:
            self.ensure_bank()
            client = self.get_client()
            res = client.recall(
                bank_id=self.bank_id,
                query=query,
                max_tokens=max_tokens,
                budget=budget,
                include_entities=True,
                tags=tags or None,
            )
            serialized: List[Dict[str, Any]] = []
            for item in getattr(res, "results", []) or []:
                scores_obj = getattr(item, "scores", None)
                final_score = getattr(scores_obj, "final", None) if scores_obj else None
                serialized.append(
                    {
                        "id": getattr(item, "id", ""),
                        "text": getattr(item, "text", ""),
                        "type": getattr(item, "type", None),
                        "context": getattr(item, "context", None),
                        "document_id": getattr(item, "document_id", None),
                        "mentioned_at": getattr(item, "mentioned_at", None),
                        "occurred_start": getattr(item, "occurred_start", None),
                        "tags": list(getattr(item, "tags", None) or []),
                        "entities": list(getattr(item, "entities", None) or []),
                        "metadata": dict(getattr(item, "metadata", None) or {}),
                        "score": final_score,
                    }
                )
            return {
                "success": True,
                "configured": True,
                "bank_id": self.bank_id,
                "results": serialized,
                "count": len(serialized),
            }
        except Exception as exc:
            logger.error("Hindsight recall failed: %s", exc)
            return {
                "success": False,
                "configured": True,
                "bank_id": self.bank_id,
                "results": [],
                "error": str(exc),
            }

    def reflect(
        self,
        query: str,
        context: Optional[str] = None,
        budget: str = "mid",
    ) -> Dict[str, Any]:
        """Synthesize patterns and engineering lessons across stored Hindsight memories."""
        if not self.is_configured:
            return {
                "success": False,
                "configured": False,
                "bank_id": self.bank_id,
                "text": "",
                "based_on": [],
                "error": "Hindsight is not configured. Unable to generate memory reflection.",
            }
        try:
            self.ensure_bank()
            client = self.get_client()
            res = client.reflect(
                bank_id=self.bank_id,
                query=query,
                context=context,
                budget=budget,
                include_facts=True,
            )
            based_on_raw = getattr(res, "based_on", None)
            based_on_facts: List[Dict[str, Any]] = []
            if based_on_raw and getattr(based_on_raw, "memories", None):
                for fact in based_on_raw.memories:
                    based_on_facts.append(
                        {
                            "id": getattr(fact, "id", ""),
                            "text": getattr(fact, "text", ""),
                            "type": getattr(fact, "type", None),
                            "context": getattr(fact, "context", None),
                        }
                    )
            return {
                "success": True,
                "configured": True,
                "bank_id": self.bank_id,
                "text": getattr(res, "text", ""),
                "based_on": based_on_facts,
                "structured_output": getattr(res, "structured_output", None),
            }
        except Exception as exc:
            logger.error("Hindsight reflect failed: %s", exc)
            return {
                "success": False,
                "configured": True,
                "bank_id": self.bank_id,
                "text": "",
                "based_on": [],
                "error": str(exc),
            }

    def list_memories(
        self,
        limit: int = 50,
        offset: int = 0,
        q: Optional[str] = None,
        memory_type: Optional[str] = None,
        tags: Optional[List[str]] = None,
    ) -> Dict[str, Any]:
        """List stored memory units from the Hindsight bank."""
        if not self.is_configured:
            return {
                "success": False,
                "configured": False,
                "bank_id": self.bank_id,
                "items": [],
                "total": 0,
                "error": "Hindsight is not configured.",
            }
        try:
            self.ensure_bank()
            client = self.get_client()
            res = client.list_memories(
                bank_id=self.bank_id,
                type=memory_type,
                q=q,
                limit=limit,
                offset=offset,
                tags=tags,
            )
            items: List[Dict[str, Any]] = []
            for m in getattr(res, "items", []) or []:
                items.append(
                    {
                        "id": getattr(m, "id", ""),
                        "text": getattr(m, "text", ""),
                        "context": getattr(m, "context", None),
                        "fact_type": getattr(m, "fact_type", None),
                        "document_id": getattr(m, "document_id", None),
                        "mentioned_at": getattr(m, "mentioned_at", None),
                        "entities": list(getattr(m, "entities", None) or []),
                        "tags": list(getattr(m, "tags", None) or []),
                        "metadata": dict(getattr(m, "metadata", None) or {}),
                        "state": getattr(m, "state", None),
                    }
                )
            return {
                "success": True,
                "configured": True,
                "bank_id": self.bank_id,
                "items": items,
                "total": getattr(res, "total", len(items)),
                "limit": getattr(res, "limit", limit),
                "offset": getattr(res, "offset", offset),
            }
        except Exception as exc:
            logger.error("Hindsight list_memories failed: %s", exc)
            return {
                "success": False,
                "configured": True,
                "bank_id": self.bank_id,
                "items": [],
                "total": 0,
                "error": str(exc),
            }


hindsight_service = HindsightService()
