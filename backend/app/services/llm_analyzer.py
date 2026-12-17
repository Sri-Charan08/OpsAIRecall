"""Groq LLM-powered Incident Analysis Engine for OpsRecall.

Produces structured JSON diagnostics grounded in sanitized log evidence and
optional Hindsight historical memory context. Never fabricates confirmed root causes.
"""

import json
import logging
from typing import Any, Dict, List, Optional

from groq import Groq

from app.config import settings

logger = logging.getLogger("opsrecall.llm")


SYSTEM_PROMPT = """You are OpsRecall, a senior site reliability and DevOps incident analysis copilot.
Your job is to analyze technical incidents using ONLY:
1. The current incident metadata and sanitized log evidence provided by the user.
2. Any historical Hindsight memories explicitly supplied in the prompt.

STRICT TRUTHFULNESS RULES:
- Never fabricate log lines, metrics, or historical incidents that were not provided.
- Distinguish clearly between current log evidence, AI-generated hypotheses ("possible_root_causes"), and previously confirmed resolutions from Hindsight.
- Never claim a hypothesis is a confirmed root cause; use phrasing indicating it is a likely or potential cause pending verification.
- If no Hindsight historical memories are provided (either baseline mode or empty memory), explicitly state in `memory_comparison` that no historical incident memory was used or matched.
- Output ONLY a single valid JSON object matching the exact schema requested."""


def _build_user_prompt(
    incident_id: str,
    title: str,
    description: str,
    service: str,
    environment: str,
    severity: str,
    sanitized_log: str,
    parsed_summary: Dict[str, Any],
    recalled_memories: List[Dict[str, Any]],
    use_memory: bool,
) -> str:
    memory_section = "HISTORICAL HINDSIGHT MEMORIES: Disabled (Baseline No-Memory Mode)."
    if use_memory:
        if recalled_memories:
            formatted = []
            for idx, mem in enumerate(recalled_memories[:6], start=1):
                score = mem.get("score")
                score_str = f"{score:.2f}" if isinstance(score, (int, float)) else "n/a"
                formatted.append(
                    f"[Memory #{idx} | type={mem.get('type', 'unknown')} | doc={mem.get('document_id', 'n/a')} | score={score_str}]\n"
                    f"{mem.get('text', '')}"
                )
            memory_section = "HISTORICAL HINDSIGHT MEMORIES RECALLED:\n" + "\n\n".join(formatted)
        else:
            memory_section = "HISTORICAL HINDSIGHT MEMORIES: Query executed, but no relevant historical memories were found."

    log_excerpt = sanitized_log[:8000] if sanitized_log else "(No raw log supplied)"

    return f"""Analyze the following incident and return a strict JSON object with these exact keys:
- "category": string (e.g., "Database Connection", "Memory / JVM", "Cache / Redis", "HTTP Gateway", "Authentication", "Container Runtime", "Deployment", "Configuration", "External API")
- "error_signature": string (concise snake_case identifier)
- "affected_component": string
- "severity": "Critical" | "High" | "Medium" | "Low"
- "possible_root_causes": list of 2-5 concise strings (hypotheses, never claimed as confirmed)
- "evidence": list of 2-6 exact log snippets or parsed indicators observed
- "possible_impact": string describing blast radius / user impact
- "investigation_steps": list of 3-5 concrete verification commands/checks (read-only)
- "recommended_actions": list of 3-6 actionable troubleshooting recommendations (prioritized; incorporate historical verified resolutions if applicable)
- "memory_comparison": string comparing current incident evidence with recalled Hindsight memories (or stating clearly that no memory was used/found)
- "confidence": float between 0.0 and 1.0

CURRENT INCIDENT:
- Incident ID: {incident_id}
- Title: {title}
- Service: {service}
- Environment: {environment}
- Reported Severity: {severity}
- Description: {description or "(none)"}
- Log Parser Summary: {json.dumps(parsed_summary, ensure_ascii=False)}

SANITIZED LOG EXCERPT:
```
{log_excerpt}
```

{memory_section}
"""


class LLMAnalyzer:
    """Wrapper around Groq Chat Completions with structured JSON output."""

    def __init__(self, api_key: Optional[str] = None, model: Optional[str] = None) -> None:
        self.api_key = (api_key if api_key is not None else settings.GROQ_API_KEY).strip()
        self.model = (model if model is not None else settings.GROQ_MODEL).strip() or "llama-3.3-70b-versatile"

    @property
    def is_configured(self) -> bool:
        return bool(self.api_key) and self.api_key != "your_groq_api_key_here"

    def health_check(self) -> Dict[str, Any]:
        return {
            "configured": self.is_configured,
            "model": self.model,
            "provider": "Groq",
            "message": "Groq API key configured." if self.is_configured else "GROQ_API_KEY is not configured.",
        }

    def analyze(
        self,
        incident_id: str,
        title: str,
        description: str,
        service: str,
        environment: str,
        severity: str,
        sanitized_log: str,
        parsed_summary: Dict[str, Any],
        recalled_memories: List[Dict[str, Any]],
        use_memory: bool = True,
    ) -> Dict[str, Any]:
        """Run Groq LLM analysis and return validated structured fields."""
        if not self.is_configured:
            raise RuntimeError(
                "GROQ_API_KEY is not configured. Add a valid Groq API key in .env to run LLM incident analysis."
            )

        client = Groq(api_key=self.api_key)
        prompt = _build_user_prompt(
            incident_id=incident_id,
            title=title,
            description=description,
            service=service,
            environment=environment,
            severity=severity,
            sanitized_log=sanitized_log,
            parsed_summary=parsed_summary,
            recalled_memories=recalled_memories,
            use_memory=use_memory,
        )

        response = client.chat.completions.create(
            model=self.model,
            temperature=0.15,
            max_tokens=1600,
            response_format={"type": "json_object"},
            messages=[
                {"role": "system", "content": SYSTEM_PROMPT},
                {"role": "user", "content": prompt},
            ],
        )

        raw_content = response.choices[0].message.content or "{}"
        data = json.loads(raw_content)

        return {
            "category": str(data.get("category") or "Application Error"),
            "error_signature": str(data.get("error_signature") or parsed_summary.get("error_signature") or "unknown_error"),
            "affected_component": str(data.get("affected_component") or service),
            "severity": str(data.get("severity") or severity),
            "possible_root_causes": [str(x) for x in (data.get("possible_root_causes") or [])][:6],
            "evidence": [str(x) for x in (data.get("evidence") or parsed_summary.get("key_error_lines", [])[:4])][:8],
            "possible_impact": str(data.get("possible_impact") or "Potential service degradation for affected endpoints."),
            "investigation_steps": [str(x) for x in (data.get("investigation_steps") or [])][:6],
            "recommendations": [str(x) for x in (data.get("recommendations") or [])][:8],
            "memory_comparison": str(
                data.get("memory_comparison")
                or (
                    "Compared against Hindsight historical incident memories."
                    if (use_memory and recalled_memories)
                    else "No historical incident memory was available or matched for this analysis."
                )
            ),
            "confidence": float(max(0.0, min(1.0, float(data.get("confidence", 0.7))))),
            "llm_model": self.model,
        }


llm_analyzer = LLMAnalyzer()
