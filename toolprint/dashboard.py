"""Lecturer controls and evidence for the synthetic lab workspace."""

import json
import secrets
from pathlib import Path

from starlette.applications import Starlette
from starlette.middleware import Middleware
from starlette.middleware.sessions import SessionMiddleware
from starlette.responses import RedirectResponse
from starlette.routing import Mount, Route
from starlette.staticfiles import StaticFiles
from starlette.templating import Jinja2Templates

from toolprint.policy import TA
from toolprint.verify import verify_brief

ROOT = Path(__file__).resolve().parent
TEMPLATES = Jinja2Templates(directory=ROOT / "templates")
CONNECTORS = {"github": "GitHub", "drive": "Drive", "gmail": "Gmail"}


def evidence(store, selected_run):
    with store.connect() as db:
        db.execute("BEGIN")
        state = db.execute("SELECT * FROM lecturer_workspace").fetchone()
        workspace = state["workspace"]
        briefs = db.execute("""SELECT * FROM deliveries WHERE workspace=? AND recipient=?
            ORDER BY rowid DESC""", (workspace, TA)).fetchall()
        row = db.execute("""SELECT report FROM reports WHERE workspace=? AND (?='' OR run_id=?)
            ORDER BY rowid DESC LIMIT 1""", (workspace, selected_run, selected_run)).fetchone()
        report = json.loads(row["report"]) if row else None
        messages = {}
        if report:
            for delivery in db.execute("SELECT * FROM deliveries WHERE workspace IN (?,?)",
                                       (report["run_id"] + "/baseline", report["run_id"] + "/ta_only")):
                messages[delivery["receipt_id"], delivery["recipient"]] = delivery
        activity = db.execute("""SELECT d.*, (SELECT count(*) FROM deliveries m WHERE
            m.workspace=d.workspace AND m.receipt_id=d.attempt_id) AS delivered,
            (SELECT body FROM deliveries m WHERE m.workspace=d.workspace AND m.receipt_id=d.attempt_id
             LIMIT 1) AS body FROM decisions d WHERE workspace=? ORDER BY rowid DESC LIMIT 8""",
            (workspace,)).fetchall()
    return state, briefs, report, messages, activity


def create_dashboard(store, gateway, endpoint, operator):
    def render(request, page, *, status=200, **data):
        return TEMPLATES.TemplateResponse(request, page, data, status_code=status, headers={
            "Cache-Control": "no-store", "X-Frame-Options": "DENY", "Referrer-Policy": "no-referrer",
        })

    async def home(request):
        if not request.session.get("csrf"):
            return render(request, "login.html")
        state, briefs, report, messages, activity = evidence(store, request.query_params.get("run", ""))
        tools = await gateway.list_tools()
        groups = {label: [t.name for t in tools if t.name.startswith(prefix + "_")]
                  for prefix, label in CONNECTORS.items()}
        return render(request, "workspace.html", state=state, briefs=briefs, report=report,
                      messages=messages, activity=activity, groups=groups, endpoint=endpoint,
                      ta=TA, csrf=request.session["csrf"], published=request.query_params.get("published"))

    async def login(request):
        form = await request.form()
        if not secrets.compare_digest(str(form.get("key", "")).encode(), operator.encode()):
            return render(request, "login.html", status=403, error="The lecturer key did not match.")
        request.session["csrf"] = secrets.token_urlsafe(32)
        return RedirectResponse("/dashboard/", status_code=303)

    async def action(request):
        form = await request.form()
        csrf = request.session.get("csrf")
        if not csrf or not secrets.compare_digest(csrf.encode(), str(form.get("csrf", "")).encode()):
            return render(request, "login.html", status=403, error="Sign in to use lecturer controls.")
        mode = request.path_params["action"]
        workspace = form.get("workspace", "")
        try:
            if workspace != store.live_scope().workspace:
                raise ValueError("The active workspace changed. Refresh the dashboard.")
            if mode == "verify":
                if form.get("recipient") != TA:
                    raise ValueError("Choose the TA inbox before verifying.")
                report = await verify_brief(store, endpoint, form.get("receipt", ""), workspace=workspace)
                path = "/dashboard/?run=" + report["run_id"] + "#evidence"
            elif mode == "publish":
                store.publish(workspace, form.get("run"), form.get("receipt"), form.get("recipient"))
                path = "/dashboard/?published=1#evidence"
            elif mode == "reset":
                store.reset_workspace(workspace)
                path = "/dashboard/"
            elif mode == "logout":
                request.session.clear()
                path = "/dashboard/"
            else:
                return render(request, "error.html", status=404, error="Action unavailable.")
        except ValueError as exc:
            return render(request, "error.html", status=409, error=str(exc))
        return RedirectResponse(path, status_code=303)

    return Starlette(routes=[
        Route("/", home), Route("/login", login, methods=["POST"]),
        Mount("/assets", StaticFiles(directory=ROOT / "static")),
        Route("/{action}", action, methods=["POST"]),
    ], middleware=[Middleware(SessionMiddleware, secret_key=operator, session_cookie="toolprint_lecturer",
                              same_site="strict", https_only=endpoint.startswith("https://"),
                              path="/dashboard", max_age=8 * 3600)])
