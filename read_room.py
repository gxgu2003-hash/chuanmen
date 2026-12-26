"""Room photo -> room plan with Claude, for trial mode on this computer (serve.py calls it).

Online, the same job is done by supabase/functions/read-room. Both read the prompt from
supabase/functions/_shared/read-room.json, and both must check the request the same way.
The API key never goes to the browser: it comes from `ant auth login` or ANTHROPIC_API_KEY.
Needs:  pip install anthropic
"""
import copy
import json
import os
import re

SPEC = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "supabase", "functions", "_shared", "read-room.json"), encoding="utf-8"))
B64 = re.compile(r"^[A-Za-z0-9+/]+={0,2}$")
TYPE = re.compile(r"^[a-z0-9_]{1,24}$")


def check(body):
    """-> (image, catalog) or an error code."""
    if not isinstance(body, dict):
        return "bad_request"
    image, kinds = body.get("image"), body.get("catalog")
    if not isinstance(image, str) or not 1000 < len(image) < 2_000_000 or not B64.match(image):
        return "bad_image"
    if not isinstance(kinds, list) or not 1 <= len(kinds) <= 80:
        return "bad_catalog"
    for k in kinds:
        ok = (isinstance(k, dict) and isinstance(k.get("type"), str) and TYPE.match(k["type"])
              and isinstance(k.get("name"), str) and 0 < len(k["name"]) <= 16 and "\n" not in k["name"]
              and isinstance(k.get("size"), list) and len(k["size"]) == 3
              and all(isinstance(v, (int, float)) and 0 <= v <= 10 for v in k["size"]))
        if not ok:
            return "bad_catalog"
    return image, kinds


def build(image, kinds):
    """The request to Claude (keyword arguments for client.beta.messages.create)."""
    lines = "\n".join(
        f"- {k['type']}: {k['name']}, {k['size'][0]} x {k['size'][1]} x {k['size'][2]}"
        + (", hangs on a wall" if k.get("wall") else "") + (", can stand on furniture" if k.get("top") else "")
        for k in kinds)
    system = "\n".join(SPEC["system"]).replace("{{CATALOG}}", lines).replace("{{MAX}}", str(SPEC["max_items"]))
    schema = copy.deepcopy(SPEC["schema"])
    schema["properties"]["items"]["items"]["properties"]["type"]["enum"] = [k["type"] for k in kinds]
    r = SPEC["request"]
    return dict(
        model=r["model"], max_tokens=r["max_tokens"], betas=r["betas"], fallbacks=r["fallbacks"],
        output_config={"effort": r["effort"], "format": {"type": "json_schema", "schema": schema}},
        system=system,
        messages=[{"role": "user", "content": [
            {"type": "image", "source": {"type": "base64", "media_type": "image/jpeg", "data": image}},
            {"type": "text", "text": SPEC["ask"]},
        ]}],
    )


def handle(body, client=None):
    """-> (http status, json body)"""
    got = check(body)
    if isinstance(got, str):
        return 400, {"error": got}
    try:
        import anthropic
    except ImportError:
        return 501, {"error": "no_sdk"}
    try:
        client = client or anthropic.Anthropic()
        msg = client.beta.messages.create(**build(*got))
    except anthropic.AuthenticationError:
        return 502, {"error": "bad_key"}
    except anthropic.RateLimitError:
        return 502, {"error": "busy"}
    except anthropic.APIStatusError as e:
        print("read-room:", e.status_code, e.message)
        return 502, {"error": "limit" if "usage limit" in str(e.message).lower() else "api"}
    except anthropic.APIConnectionError:
        return 502, {"error": "offline"}
    except Exception as e:  # e.g. no key and no `ant auth login` profile
        print("read-room:", e)
        return 501, {"error": "no_key"}
    print(f"read-room: {msg.stop_reason}, {msg.usage.input_tokens} in / {msg.usage.output_tokens} out tokens")
    if msg.stop_reason != "end_turn":  # refusal, max_tokens, schema_enforcement_failed
        return 502, {"error": msg.stop_reason}
    text = next((b.text for b in reversed(msg.content) if b.type == "text"), "")
    try:
        return 200, {"plan": json.loads(text)}
    except ValueError:
        return 502, {"error": "schema_enforcement_failed"}
