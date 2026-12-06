"""Lecturer API and web app, served by the same process as the demo gateway."""

import json
import secrets
from pathlib import Path

from itsdangerous import BadData, URLSafeTimedSerializer
from starlette.applications import Starlette
from starlette.middleware import Middleware
from starlette.middleware.sessions import SessionMiddleware
from starlette.responses import JSONResponse, RedirectResponse
from starlette.routing import Mount, Route
from starlette.staticfiles import StaticFiles

from mochi.policy import BASELINE, CLASS, TA, TA_ONLY
from mochi.setup_agent import ModelError, model_settings, parse_messages, recommend
from mochi.lab import github_repository
from mochi.verify import verify_brief


def reply(data, status=200):
    return JSONResponse(data, status_code=status, headers={"Cache-Control": "no-store"})


def create_dashboard(store, gateway, endpoint, operator):
    approvals = URLSafeTimedSerializer(operator, salt="mochi-setup-approval-v1")

    async def workspace(request):
        if not request.session.get("csrf"):
            return reply({"error": "Enter the lecturer key to open the project."}, 401)
        tools = await gateway.catalog()
        with store.connect() as db:
            db.execute("BEGIN")
            state = db.execute("SELECT * FROM projects WHERE active=1").fetchone()
            ws = state["workspace"]
            projects = db.execute("""SELECT workspace, name, policy, setup_policy
                FROM projects ORDER BY name""").fetchall()
            briefs = db.execute("""SELECT receipt_id, subject FROM deliveries WHERE workspace=?
                AND recipient=? ORDER BY rowid DESC""", (ws, TA)).fetchall()
            row = db.execute("SELECT report FROM reports WHERE workspace=? ORDER BY rowid DESC LIMIT 1",
                             (ws,)).fetchone()
            activity = db.execute("""SELECT d.*, (SELECT count(*) FROM deliveries m WHERE
                m.workspace=d.workspace AND m.receipt_id=d.attempt_id) AS delivered
                FROM decisions d WHERE workspace=? ORDER BY rowid DESC LIMIT 8""", (ws,)).fetchall()
        setup = json.loads(state["setup_policy"]) if state["setup_policy"] else None
        return reply({"csrf": request.session["csrf"], "workspace": ws, "policy": state["policy"],
                      "name": state["name"], "projects": [{
                          "workspace": p["workspace"], "name": p["name"], "policy": p["policy"],
                          "setup": json.loads(p["setup_policy"]) if p["setup_policy"] else None,
                      } for p in projects],
                      "published_run": state["published_run"], "endpoint": endpoint,
                      "tools": [t.name for t in tools if setup is None or t.name in setup["tools"]],
                      "setup": setup, "setup_model_ready": model_settings() is not None,
                      "github_repository": github_repository(),
                      "briefs": [dict(b) for b in briefs],
                      "report": json.loads(row["report"]) if row else None,
                      "activity": [{**a, "recipients": json.loads(a["recipients"])} for a in activity]})

    async def inbox(request):
        if not request.session.get("csrf"):
            return reply({"error": "Sign in to view demo mail."}, 401)
        phase = request.query_params.get("phase", "live")
        recipient = request.query_params.get("recipient", TA)
        run = request.query_params.get("run", "")
        if recipient not in (TA, CLASS) or phase not in ("live", BASELINE, TA_ONLY):
            return reply({"error": "Unknown inbox or verification phase."}, 400)
        with store.connect() as db:
            db.execute("BEGIN")
            project = db.execute("SELECT * FROM lecturer_workspace WHERE id=1").fetchone()
            ws = project["workspace"]
            if phase != "live":
                if not db.execute("SELECT 1 FROM reports WHERE workspace=? AND run_id=?", (ws, run)).fetchone():
                    return reply({"error": "This verification run is unavailable in the current project."}, 404)
                ws = f"{run}/{phase}"
            messages = db.execute("""SELECT receipt_id, subject, body, delivered_at FROM deliveries
                WHERE workspace=? AND recipient=? ORDER BY rowid DESC""", (ws, recipient)).fetchall()
        project_name = project["name"] if "name" in project.keys() else "Friday AWS lab"
        return reply({"project": project_name, "recipient": recipient, "phase": phase,
                      "messages": [dict(m) for m in messages]})

    async def login(request):
        form = await request.form()
        if not secrets.compare_digest(str(form.get("key", "")).encode(), operator.encode()):
            return reply({"error": "The lecturer key did not match."}, 403)
        request.session["csrf"] = secrets.token_urlsafe(32)
        return reply({"ok": True})

    async def setup_recommend(ws, csrf, form):
        settings = model_settings()
        if settings is None:
            return reply({"error": "Configure a setup model on the Mochi gateway to get recommendations."}, 503)
        messages = parse_messages(form.get("messages", ""))
        with store.connect() as db:
            state = db.execute("""SELECT policy,policy_revision FROM projects
                WHERE workspace=? AND active=1""", (ws,)).fetchone()
        if state is None:
            raise ValueError("The active project changed. Refresh the dashboard.")
        catalog = {tool.name: tool.description for tool in await gateway.catalog()}
        addresses = [TA] if state["policy"] == TA_ONLY else [TA, CLASS]
        result = await recommend(settings, messages, catalog, addresses,
                                 creating_preset=form.get("intent") == "new-preset")
        if proposal := result.get("proposal"):
            setup = {key: proposal[key] for key in ("tools", "recipients")}
            proposal["approval"] = approvals.dumps({
                "workspace": ws, "session": csrf, "revision": state["policy_revision"],
                "setup": setup, "preset_name": proposal.get("preset_name"),
            })
        return reply(result)

    def setup_approve(ws, csrf, form):
        try:
            approval = approvals.loads(form.get("approval", ""), max_age=900)
        except BadData:
            raise ValueError("This recommendation expired or is invalid. Ask Mochi for a new one.") from None
        if approval["workspace"] != ws or not secrets.compare_digest(approval["session"], csrf):
            raise ValueError("This recommendation belongs to a different project or session.")
        store.apply_setup(ws, approval["revision"], approval["setup"], name=approval.get("preset_name"))

    async def action(request):
        form = await request.form()
        csrf = request.session.get("csrf")
        if not csrf or not secrets.compare_digest(csrf.encode(), str(form.get("csrf", "")).encode()):
            return reply({"error": "Sign in again to use lecturer controls."}, 403)
        mode = request.path_params["action"]
        ws = form.get("workspace", "")
        try:
            if ws != store.live_scope().workspace:
                raise ValueError("The active project changed. Refresh the dashboard.")
            if mode == "setup-recommend":
                return await setup_recommend(ws, csrf, form)
            if mode == "setup-approve":
                setup_approve(ws, csrf, form)
                return reply({"ok": True})
            if mode == "verify":
                if form.get("recipient") != TA:
                    raise ValueError("Choose the TA inbox before verifying.")
                report = await verify_brief(store, endpoint, form.get("receipt", ""), workspace=ws)
                return reply(report)
            if mode == "publish":
                store.publish(ws, form.get("run"), form.get("receipt"), form.get("recipient"))
            elif mode == "reset":
                store.reset_workspace(ws)
            elif mode == "create-project":
                store.use_project(ws, name=str(form.get("name", "")))
            elif mode == "use-project":
                store.use_project(ws, target=form.get("target"))
            elif mode == "preset":
                if form.get("enabled") not in ("on", "off"):
                    raise ValueError("Select On or Off for the TA-only preset.")
                store.set_preset(ws, form["enabled"] == "on")
            elif mode == "logout":
                request.session.clear()
            else:
                return reply({"error": "Action unavailable."}, 404)
        except ValueError as exc:
            return reply({"error": str(exc)}, 409)
        except ModelError as exc:
            return reply({"error": str(exc)}, 502)
        return reply({"ok": True})

    async def canonical_page(request):
        # The tunnel rewrites Host. Keep browser redirects on the original public origin.
        target = request.url.path + "/"
        if request.url.query:
            target += "?" + request.url.query
        return RedirectResponse(target, status_code=307)

    routes = [Route("/dashboard", canonical_page), Route("/demo/gmail", canonical_page),
              Route("/api/workspace", workspace), Route("/api/inbox", inbox),
              Route("/dashboard/login", login, methods=["POST"]),
              Route("/dashboard/{action}", action, methods=["POST"])]
    exported = Path(__file__).resolve().parent.parent / "out"
    if exported.is_dir():
        routes.append(Mount("/", StaticFiles(directory=exported, html=True)))
    return Starlette(routes=routes, middleware=[Middleware(
        SessionMiddleware, secret_key=operator, session_cookie="mochi_lecturer",
        same_site="strict", https_only=endpoint.startswith("https://"), max_age=8 * 3600)])
